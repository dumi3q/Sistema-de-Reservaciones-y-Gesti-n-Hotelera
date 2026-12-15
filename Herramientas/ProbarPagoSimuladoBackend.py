"""Prueba local de simulación, propiedad e idempotencia; revierte exclusivamente sus movimientos."""
import json
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from ProbarPedidosBackend import ok, PRIVATE, transport


def main():
    """Completa anticipo y total de una reserva ficticia sin enviar datos reales de tarjeta."""
    accounts = json.loads((PRIVATE / 'cuentas-prueba.json').read_text(encoding='utf-8-sig'))
    sessions = {}
    marker = 'PRUEBA-SIMULACION-' + secrets.token_hex(5)
    booking = None
    payments = []
    try:
        for role in ['admin', 'huesped', 'mesero']:
            sessions[role] = ok('POST', 'Auth/login', {'nombreUsuario': 'hotel.local.' + role, 'contrasena': accounts['hotel.local.' + role]})
        admin, guest, other = [sessions[role]['token'] for role in ['admin', 'huesped', 'mesero']]
        assert ok('GET', 'PagoSimulado/Configuracion')['habilitado']
        profile = ok('GET', 'Auth/perfil', token=guest)
        start = (datetime.now(timezone.utc) - timedelta(hours=6)).date() + timedelta(days=275)
        end = start + timedelta(days=2)
        rooms = ok('GET', f'Disponibilidad/Buscar?fechaInicio={start}&fechaFin={end}&adultos=1')
        booking = ok('POST', 'Reservacion/Crear', {'clienteId': profile['clienteId'], 'fechaInicio': str(start), 'fechaFin': str(end), 'observaciones': marker, 'habitaciones': [{'habitacionId': rooms[0]['habitacionId'], 'adultos': 1, 'ninos': 0}]}, guest)
        request = {'reservacionId': booking['id'], 'claveIdempotencia': str(uuid.uuid4()), 'tarjetaPrueba': 'visa-aprobada', 'alcance': 'anticipo'}
        assert transport.call('POST', 'PagoSimulado/Pagar', request)[0] == 401
        assert transport.call('POST', 'PagoSimulado/Pagar', request, other)[0] == 404
        assert transport.call('POST', 'PagoSimulado/Pagar', {**request, 'tarjetaPrueba': 'tarjeta-real'}, guest)[0] == 400
        assert transport.call('POST', 'PagoSimulado/Pagar', {**request, 'tarjetaPrueba': 'visa-rechazada'}, guest)[0] == 402
        aid = booking['cuentaId']
        assert not ok('GET', f'Cuenta/{aid}/Pagos', token=guest)['pagos']
        paid = ok('POST', 'PagoSimulado/Pagar', {**request, 'monto': 0.01}, guest)
        payments.append(paid)
        assert paid['monto'] == booking['anticipoRequerido'] and paid['estadoReserva'] == 2 and paid['simulado']
        duplicate = ok('POST', 'PagoSimulado/Pagar', request, guest)
        assert duplicate['pagoId'] == paid['pagoId'] and duplicate['reutilizado']
        assert transport.call('POST', 'PagoSimulado/Pagar', {**request, 'tarjetaPrueba': 'mastercard-aprobada'}, guest)[0] == 409
        assert transport.call('POST', 'PagoSimulado/Pagar', {**request, 'claveIdempotencia': str(uuid.uuid4())}, guest)[0] == 409
        final = ok('POST', 'PagoSimulado/Pagar', {**request, 'claveIdempotencia': str(uuid.uuid4()), 'tarjetaPrueba': 'mastercard-aprobada', 'alcance': 'total'}, guest)
        payments.append(final)
        assert round(final['monto'] + paid['monto'], 2) == booking['total']
        history = ok('GET', f'Cuenta/{aid}/Pagos', token=guest)['pagos']
        assert len(history) == 2
        assert all('SIMULACION:' in item['referencia'] for item in history)
        assert all(item['ultimosCuatro'] in ['4242', '4444'] for item in history)
        assert all(card not in json.dumps(history) for card in ['4242424242424242', '5555555555554444'])
        assert ok('GET', f"Reservacion/Obtener/{booking['id']}", token=guest)['estado'] == 2
        print('Pago simulado: rechazo, propiedad, importe del servidor, confirmación, idempotencia y pago total OK.')
    finally:
        if booking and 'admin' in sessions:
            # Recupera también pagos cuya respuesta se pudo perder antes de agregarlos a la lista.
            history = ok('GET', f"Cuenta/{booking['cuentaId']}/Pagos", token=sessions['admin']['token'])['pagos']
            for payment in history:
                if payment['estado'] == 1 and payment.get('referencia', '').startswith('SIMULACION:'):
                    amount = payment.get('montoNeto', payment['monto'] - payment.get('totalReversos', 0))
                    if amount > 0:
                        ok('POST', f"Cuenta/{booking['cuentaId']}/Pagos/{payment['id']}/Reversos", {'monto': amount, 'motivo': marker + ' Cierre del ensayo.'}, sessions['admin']['token'])
            current = ok('GET', f"Reservacion/Obtener/{booking['id']}", token=sessions['huesped']['token'])
            if current['estado'] in [1, 2]:
                ok('POST', f"Reservacion/Cancelar/{booking['id']}", {'motivo': marker + ' Cierre del ensayo.'}, sessions['huesped']['token'])
        for session in sessions.values(): ok('POST', 'Auth/logout', {'refreshToken': session['refreshToken']})
        print('Caso de simulación cerrado; pagos de ensayo revertidos y reserva cancelada.')


if __name__ == '__main__': main()
