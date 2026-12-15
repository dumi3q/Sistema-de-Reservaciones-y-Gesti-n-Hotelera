"""Registro real de huésped y rechazo de escalamiento por campos adicionales; desactiva el caso al finalizar."""
import json
import secrets
from PruebasCorreoSoporte import codigo_verificacion
from ProbarPedidosBackend import ok, PRIVATE, transport


def main():
    """Verifica alta, duplicados, perfil y permisos usando una identidad exclusiva de ensayo."""
    accounts = json.loads((PRIVATE / 'cuentas-prueba.json').read_text(encoding='utf-8-sig'))
    admin_session = ok('POST', 'Auth/login', {
        'nombreUsuario': 'hotel.local.admin',
        'contrasena': accounts['hotel.local.admin'],
    })
    admin = admin_session['token']
    marker = 'prueba.seguridad.' + secrets.token_hex(5)
    password = secrets.token_urlsafe(20)
    body = {
        'nombres': 'Prueba de registro',
        'apellidos': marker,
        'nombreUsuario': marker,
        'email': marker + '@example.invalid',
        'contrasena': password,
        'roles': ['Administrador'],
        'rolIds': [1],
        'esAdministrador': True,
    }
    user_id = None
    profile = None
    session = None
    try:
        code, created = transport.call('POST', 'Auth/registro', body)
        assert code == 201, 'El registro válido debe crear una cuenta.'
        user_id = created['id']
        assert transport.call('POST', 'Auth/registro', body)[0] == 409
        assert created['verificacionRequerida'] is True
        assert transport.call('POST', 'Auth/login', {'nombreUsuario': marker, 'contrasena': password})[0] == 403
        code = codigo_verificacion(body['email'])
        wrong = '000000' if code != '000000' else '111111'
        assert transport.call('POST', 'Auth/VerificarCorreo', {'email': body['email'], 'codigo': wrong})[0] == 400
        ok('POST', 'Auth/VerificarCorreo', {'email': body['email'], 'codigo': code})
        assert transport.call('POST', 'Auth/VerificarCorreo', {'email': body['email'], 'codigo': code})[0] == 400
        session = ok('POST', 'Auth/login', {
            'nombreUsuario': marker, 'contrasena': password,
        })
        token = session['token']
        profile = ok('GET', 'Auth/perfil', token=token)
        assert profile['clienteId']
        assert 'Administrador' not in profile['roles']
        assert transport.call('GET', 'Usuarios/Listar', token=token)[0] == 403
        fields = [
            'nombres', 'apellidos', 'emailContacto', 'telefono', 'nacionalidad',
            'fechaNacimiento', 'tipoDocumentoId', 'numeroDocumento', 'preferencias',
        ]
        update = {field: profile.get(field) for field in fields}
        update.update({'roles': ['Administrador'], 'rolIds': [1]})
        ok('PUT', 'Auth/perfil', update, token)
        assert 'Administrador' not in ok('GET', 'Auth/perfil', token=token)['roles']
        assert transport.call('GET', 'Usuarios/Listar', token=token)[0] == 403
        print('Registro, rechazo de duplicado y campos de escalamiento ignorados en alta/perfil: OK.')
    finally:
        if user_id:
            ok('PATCH', f'Usuarios/Estado/{user_id}', {'activo': False}, admin)
        if profile:
            ok('PATCH', f"Cliente/CambiarActivo/{profile['clienteId']}", {'activo': False}, admin)
        if session:
            ok('POST', 'Auth/logout', {'refreshToken': session['refreshToken']})
        ok('POST', 'Auth/logout', {'refreshToken': admin_session['refreshToken']})
        print('La identidad exclusiva de prueba quedó desactivada; no se guardó su contraseña.')


if __name__ == '__main__':
    main()