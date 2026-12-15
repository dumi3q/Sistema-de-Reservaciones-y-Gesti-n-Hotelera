"""Ensayos locales de autorización, entradas inválidas, concurrencia e idempotencia con limpieza propia."""
import base64
import json
import secrets
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from ProbarPedidosBackend import ok, PRIVATE, transport


def main():
    """Ataca contratos con datos acotados y cancela únicamente las reservas creadas por este ensayo."""
    accounts = json.loads((PRIVATE / 'cuentas-prueba.json').read_text(encoding='utf-8-sig'))
    sessions = {}
    bookings = []
    payments = []
    marker = 'PRUEBA-SEGURIDAD-' + secrets.token_hex(6)
    artifact = {'marca': marker, 'reservas': bookings, 'pagos': payments, 'cerrada': False}
    path = PRIVATE / 'prueba-seguridad-actual.json'
    checks = 0

    def save():
        """Conserva solo identificadores de prueba; no escribe tokens, claves ni datos de tarjetas."""
        path.write_text(json.dumps(artifact, indent=2), encoding='utf-8')

    def status(method, route, expected, data=None, token=None):
        """Comprueba códigos HTTP sin incluir cuerpos privados en mensajes de diagnóstico."""
        nonlocal checks
        actual, body = transport.call(method, route, data, token)
        assert actual in expected, f'{method} {route}: {actual}, se esperaba {expected}'
        checks += 1
        return body.get('data', body) if isinstance(body, dict) else body

    try:
        for role in ('admin', 'huesped', 'mesero', 'camarista'):
            name = 'hotel.local.' + role
            sessions[role] = ok('POST', 'Auth/login', {'nombreUsuario': name, 'contrasena': accounts[name]})
        admin, guest = sessions['admin']['token'], sessions['huesped']['token']
        profile = ok('GET', 'Auth/perfil', token=guest)
        status('POST', 'Auth/login', (401,), {'nombreUsuario': "' OR 1=1 --", 'contrasena': 'credencial-invalida'})
        status('GET', 'Usuarios/Listar', (401,), token='no-es-un-token')
        parts = guest.split('.')
        claims = json.loads(base64.urlsafe_b64decode(parts[1] + '=' * (-len(parts[1]) % 4)))
        claims['role'] = 'Administrador'
        claims['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'] = 'Administrador'
        parts[1] = base64.urlsafe_b64encode(json.dumps(claims).encode()).decode().rstrip('=')
        status('GET', 'Usuarios/Listar', (401,), token='.'.join(parts))
        for role in ('huesped', 'mesero', 'camarista'):
            for route in ('Usuarios/Listar', 'Roles/Listar', 'Auditoria/Listar', 'Configuracion/Listar'):
                status('GET', route, (403,), token=sessions[role]['token'])
        for route in ('Solicitud/Listar', 'Estadia/Activas', 'Cliente/Listar'):
            status('GET', route, (401,))
            status('GET', route, (403,), token=guest)
        # Las respuestas de perfil no deben exponer la contraseña almacenada.
        assert 'passwordHash' not in json.dumps(profile)
        today = (datetime.now(timezone.utc) - timedelta(hours=6)).date()
        start, end = today + timedelta(days=90), today + timedelta(days=92)
        available = ok('GET', f'Disponibilidad/Buscar?fechaInicio={start}&fechaFin={end}&adultos=1')
        assert available, 'Se necesita disponibilidad futura para la prueba.'
        line = {'habitacionId': available[0]['habitacionId'], 'adultos': 1, 'ninos': 0}
        request = {'clienteId': profile['clienteId'], 'fechaInicio': str(start), 'fechaFin': str(end), 'observaciones': marker, 'habitaciones': [line]}
        for query in (f'fechaInicio={end}&fechaFin={start}', f'fechaInicio={today-timedelta(days=1)}&fechaFin={end}', f'fechaInicio={start}&fechaFin={start+timedelta(days=31)}', f'fechaInicio={start}&fechaFin={end}&adultos=0', f'fechaInicio={start}&fechaFin={end}&adultos=-1'):
            status('GET', 'Disponibilidad/Buscar?' + query, (400,))
        invalid_lines = [[], [None], [line, line], [{**line, 'adultos': 0}], [{**line, 'adultos': 255}], [{**line, 'huespedes': [None]}],
                         [{**line, 'huespedes': [{'nombres': 'Ensayo', 'apellidos': marker, 'tipoDocumentoId': 255, 'numeroDocumento': 'D-TEST'}]}],
                         [{**line, 'huespedes': [{'nombres': 'Ensayo', 'apellidos': marker, 'tipoDocumentoId': 1, 'numeroDocumento': 'X' * 31}]}]]
        for lines in invalid_lines:
            status('POST', 'Reservacion/Cotizar', (400,), {**request, 'habitaciones': lines}, guest)
        status('POST', 'Reservacion/Crear', (400,), {**request, 'observaciones': 'X' * 1001}, guest)
        clients = ok('GET', 'Cliente/Listar', token=admin)
        foreign = next(c['id'] for c in clients if c['id'] != profile['clienteId'])
        status('POST', 'Reservacion/Crear', (403,), {**request, 'clienteId': foreign}, guest)
        # Dos solicitudes simultáneas por la misma habitación/noches deben producir una sola reserva.
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(lambda _: transport.call('POST', 'Reservacion/Crear', request, guest), range(2)))
        for code, body in results:
            if code < 300 and body.get('success', True):
                booking = body.get('data', body)
                bookings.append({'id': booking['id'], 'cuentaId': booking['cuentaId']})
        save()
        assert len(bookings) == 1, 'La misma habitación se reservó más de una vez o no se pudo reservar.'
        assert sorted(code for code, _ in results) == [200, 409], 'El conflicto simultáneo debe responder 409.'
        booking = bookings[0]
        rid, aid = booking['id'], booking['cuentaId']
        quote = ok('POST', 'Reservacion/CotizarModificacion/' + str(rid), request, guest)
        assert quote['total'] > 0
        status('POST', 'Reservacion/Crear', (409,), request, guest)
        status('GET', f'Reservacion/Obtener/{rid}', (403,), token=sessions['mesero']['token'])
        status('GET', f'Cuenta/{aid}/Cargos', (404,), token=sessions['mesero']['token'])
        status('POST', f'Estadia/CheckIn/{rid}', (403,), token=guest)
        status('POST', f'Estadia/CheckIn/{rid}', (409,), token=admin)
        payment = {'monto': 1, 'metodoPago': 1, 'referencia': marker, 'claveIdempotencia': str(uuid.uuid4())}
        status('POST', f'Cuenta/{aid}/Pagos', (403,), payment, guest)
        for amount in (-1, 0, 0.001):
            status('POST', f'Cuenta/{aid}/Pagos', (400,), {**payment, 'monto': amount}, admin)
        status('POST', f'Cuenta/{aid}/Pagos', (400, 409), {**payment, 'monto': round(quote['total'] + 1, 2)}, admin)
        paid = status('POST', f'Cuenta/{aid}/Pagos', (201,), payment, admin)
        payments.append({'cuentaId': aid, 'pagoId': paid['pagoId'], 'monto': paid['monto']})
        save()
        repeated = status('POST', f'Cuenta/{aid}/Pagos', (200,), payment, admin)
        assert repeated['pagoId'] == paid['pagoId']
        status('POST', f'Cuenta/{aid}/Pagos', (409,), {**payment, 'monto': 2}, admin)
        status('POST', f'Factura/Cuenta/{aid}/Emitir', (409,), token=admin)
        print('Validaciones, JWT alterado, permisos, propiedad, doble reserva e idempotencia:', checks, 'comprobaciones OK.')
    finally:
        if 'admin' in sessions:
            admin = sessions['admin']['token']
            for payment in payments:
                ok('POST', f"Cuenta/{payment['cuentaId']}/Pagos/{payment['pagoId']}/Reversos", {'monto': payment['monto'], 'motivo': marker + ' Cierre del ensayo.'}, admin)
        if 'huesped' in sessions:
            guest = sessions['huesped']['token']
            # Incluye reservas confirmadas por el servidor aunque se haya perdido una respuesta.
            own = ok('GET', 'Reservacion/Listar', token=guest)
            for record in own:
                if record.get('observaciones') == marker and record['estado'] in (1, 2):
                    ok('POST', f"Reservacion/Cancelar/{record['id']}", {'motivo': marker + ' Cierre del ensayo.'}, guest)
        artifact['cerrada'] = True
        save()
        for session in sessions.values():
            ok('POST', 'Auth/logout', {'refreshToken': session['refreshToken']})
        print('Movimientos de ensayo revertidos, reservas canceladas y sesiones cerradas.')


if __name__ == '__main__':
    main()