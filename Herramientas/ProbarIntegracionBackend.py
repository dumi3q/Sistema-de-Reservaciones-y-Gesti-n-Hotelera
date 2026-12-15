"""Verifica SQL real, permisos, tareas y avisos usando solamente casos propios de ensayo."""
import json
import secrets
from datetime import datetime, timedelta, timezone
from urllib.parse import quote
from ProbarPedidosBackend import ok, PRIVATE, transport


def main():
    """Coordina los contratos reales y restaura la habitación aunque falle una comprobación."""
    accounts = json.loads((PRIVATE / 'cuentas-prueba.json').read_text(encoding='utf-8-sig'))
    tokens = {}
    sessions = {}
    for role in ('admin', 'huesped', 'mesero', 'camarista'):
        name = 'hotel.local.' + role
        sessions[role] = ok('POST', 'Auth/login', {'nombreUsuario': name, 'contrasena': accounts[name]})
        tokens[role] = sessions[role]['token']
    admin, worker = tokens['admin'], tokens['camarista']
    today = (datetime.now(timezone.utc) - timedelta(hours=6)).date()
    tomorrow = today + timedelta(days=1)
    restricted = ['Usuarios/Listar', 'Auditoria/Listar', 'Configuracion/Listar',
                  'Solicitud/Habitaciones', 'Panel/Resumen?desde=' + str(today) + '&hasta=' + str(tomorrow)]
    checks = 0

    def expect_status(method, path, expected, data=None, token=None):
        """Comprueba autorización sin imprimir cuerpos que puedan contener datos personales."""
        nonlocal checks
        status, _ = transport.call(method, path, data, token)
        assert status == expected, f'{method} {path}: {status}, se esperaba {expected}'
        checks += 1

    for path in restricted:
        expect_status('GET', path, 401)
        for role in ('huesped', 'mesero', 'camarista'):
            expect_status('GET', path, 403, token=tokens[role])
        ok('GET', path, token=admin)
    expect_status('GET', 'Notificacion/Listar?personal=true', 403, token=tokens['huesped'])
    for report in ('Financiero', 'Restaurante'):
        path = f'Reportes/{report}?desde={today}&hasta={today}'
        ok('GET', path, token=admin)
        expect_status('GET', path, 403, token=tokens['huesped'])
    panel = ok('GET', f'Panel/Resumen?desde={today}&hasta={tomorrow}', token=admin)
    assert sum(s['cantidad'] for s in panel['porEstado']) == panel['totalHabitaciones']
    print('Consultas SQL, conservación de inventario y permisos:', checks, 'comprobaciones OK.')

    rooms = ok('GET', 'Solicitud/Habitaciones', token=admin)
    tasks = ok('GET', 'Solicitud/Listar?soloAbiertas=true', token=admin)
    occupied = {task['habitacionId'] for task in tasks}
    room = next(r for r in rooms if r['estadoHabitacion'] == 1 and not r['ocupada'] and r['habitacionId'] not in occupied)
    rid = room['habitacionId']
    profile = ok('GET', 'Auth/perfil', token=worker)
    user_id = profile.get('usuarioId') or profile.get('id')
    assert user_id, 'El perfil debe identificar al trabajador.'
    types = ok('GET', 'Solicitud/Tipos', token=admin)
    kind = next(t for t in types if t['area'] == 1 and t['activo'])
    marker = 'PRUEBA-INTEGRAL-' + secrets.token_hex(5)
    artifact = {'marca': marker, 'habitacionId': rid, 'finalizada': False}
    artifact_path = PRIVATE / 'prueba-integral-actual.json'
    task_id = None
    changed = False

    def save():
        """Conserva identificadores para revisar el caso; nunca escribe contraseñas o tokens."""
        artifact_path.write_text(json.dumps(artifact, indent=2), encoding='utf-8')

    def notice():
        """Consulta de nuevo la bandeja para verificar persistencia y versiones desde SQL."""
        feed = ok('GET', 'Notificacion/Listar?personal=true', token=worker)
        return next(n for n in feed['notificaciones'] if n['categoria'] == 'tarea' and n['referenciaId'] == task_id)

    try:
        ok('PATCH', f'Habitacion/CambiarEstado/{rid}', {'estadoNuevo': 4, 'motivo': marker}, admin)
        changed = True
        save()
        task = ok('POST', 'Solicitud/Crear', {'habitacionId': rid, 'tipoSolicitudId': kind['id'], 'descripcion': marker}, admin)
        task_id = task['id']
        artifact['solicitudId'] = task_id
        save()
        assigned = ok('PATCH', f'Solicitud/Asignar/{task_id}', {'asignadoAUsuarioId': user_id, 'versionEsperada': task['version'], 'comentario': marker}, admin)
        task = ok('GET', f'Solicitud/Asignadas/{task_id}', token=worker)
        expect_status('GET', f'Solicitud/Propias/{task_id}', 404, token=tokens['huesped'])
        expect_status('PATCH', f'Solicitud/Completar/{task_id}', 403, {'comentario': marker}, tokens['mesero'])
        before = notice()
        assert not before['leida']
        payload = {'personal': True, 'claves': [before['clave']]}
        ok('PATCH', 'Notificacion/Leer', payload, worker)
        ok('PATCH', 'Notificacion/Leer', payload, worker)
        assert notice()['leida'], 'La lectura debe persistir y ser idempotente.'
        expect_status('PATCH', 'Notificacion/Leer', 409, {'personal': False, 'claves': [before['clave']]}, tokens['huesped'])
        old_version = task['version']
        ok('PATCH', f'Solicitud/Iniciar/{task_id}?versionEsperada=' + quote(old_version, safe=''), token=worker)
        expect_status('PATCH', f'Solicitud/Completar/{task_id}', 409, {'comentario': marker, 'versionEsperada': old_version}, worker)
        fresh = notice()
        assert fresh['clave'] != before['clave'] and not fresh['leida']
        task = ok('GET', f'Solicitud/Asignadas/{task_id}', token=worker)
        ok('PATCH', f'Solicitud/Completar/{task_id}', {'comentario': marker, 'versionEsperada': task['version']}, worker)
        assert next(r for r in ok('GET', 'Solicitud/Habitaciones', token=admin) if r['habitacionId'] == rid)['estadoHabitacion'] == 4
        released = ok('PATCH', f'Solicitud/LiberarHabitacion/{task_id}', {'comentario': marker + ' Inspección completada.'}, worker)
        assert released['estadoHabitacion'] == 1
        changed = False
        expect_status('PATCH', f'Solicitud/LiberarHabitacion/{task_id}', 409, {'comentario': marker}, worker)
        artifact['finalizada'] = True
        save()
        print('Asignación, aislamiento, versiones, lectura persistida y liberación explícita: OK.')
    finally:
        if task_id:
            task = ok('GET', f'Solicitud/Obtener/{task_id}', token=admin)
            if task['estado'] < 4:
                ok('PATCH', f'Solicitud/Cancelar/{task_id}', {'comentario': marker + ' Cierre del ensayo.', 'versionEsperada': task['version']}, admin)
        if changed:
            ok('PATCH', f'Habitacion/CambiarEstado/{rid}', {'estadoNuevo': 1, 'motivo': marker + ' Restauración del ensayo.'}, admin)
        artifact['restaurada'] = True
        save()


    for role, session in sessions.items():
        expect_status('POST', 'Auth/logout', 204, {'refreshToken': session['refreshToken']})
        expect_status('GET', 'Auth/perfil', 401, token=tokens[role])
    print('Cierre de las cuatro sesiones y rechazo posterior de sus tokens: OK.')


if __name__ == '__main__':
    main()