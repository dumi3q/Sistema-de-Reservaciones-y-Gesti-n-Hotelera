"""Ejecuta los recorridos de negocio reutilizando las cuatro sesiones locales de ensayo."""
import json
import ProbarRecepcionBackend as transport
import ProbarPedidosBackend as pedidos
import ProbarSalonBackend as salon
import ProbarIntegracionBackend as servicios


def main():
    """Reduce logins repetidos sin modificar la política de seguridad del servidor."""
    original = transport.call
    sessions = {}

    def shared_call(method, path, data=None, token=None):
        """Reutiliza solo sesiones de cuentas hotel.local; las credenciales permanecen en memoria."""
        name = data.get('nombreUsuario', '') if isinstance(data, dict) else ''
        if method == 'POST' and path == 'Auth/login' and name.startswith('hotel.local.'):
            if name in sessions:
                return sessions[name]
            result = original(method, path, data, token)
            if result[0] == 200:
                sessions[name] = result
            return result
        result = original(method, path, data, token)
        if method == 'POST' and path == 'Auth/logout' and isinstance(data, dict):
            for key, (_, value) in list(sessions.items()):
                session = value.get('data', value)
                if session.get('refreshToken') == data.get('refreshToken'):
                    sessions.pop(key)
        return result

    transport.call = shared_call
    try:
        transport.main()
        # Cierra también la ficha que quedó creada al descubrir el bloqueo previo de WebDAV.
        artifact = transport.PRIVATE / 'prueba-recepcion-fallo-iis.json'
        if artifact.exists():
            record = json.loads(artifact.read_text(encoding='utf-8'))
            if not record.get('reservaId') and not record.get('cerrada'):
                admin = sessions['hotel.local.admin'][1]
                token = admin.get('data', admin)['token']
                pedidos.ok('PATCH', f"Cliente/CambiarActivo/{record['clienteId']}", {'activo': False}, token)
                record['cerrada'] = True
                artifact.write_text(json.dumps(record, indent=2), encoding='utf-8')
        pedidos.main()
        salon.main()
        servicios.main()
        print('Recorridos de recepción, caja, room service, restaurante y camarista completos: OK.')
    finally:
        transport.call = original
        for _, value in list(sessions.values()):
            session = value.get('data', value)
            original('POST', 'Auth/logout', {'refreshToken': session['refreshToken']})


if __name__ == '__main__':
    main()