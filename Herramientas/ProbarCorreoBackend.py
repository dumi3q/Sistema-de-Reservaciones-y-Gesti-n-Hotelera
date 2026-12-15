"""Verifica OTP y recuperación usando únicamente el buzón privado local."""
import json
import re
import secrets
import subprocess
import time
from ProbarPedidosBackend import ok, PRIVATE, transport
from PruebasCorreoSoporte import codigo_verificacion, mensaje_para


def main():
    """Crea una cuenta de ensayo, verifica códigos y desactiva usuario y cliente al terminar."""
    original = transport.call
    def paced(*args, **kwargs):
        result = original(*args, **kwargs)
        if result[0] == 429:
            print('Esperando el límite normal de credenciales.', flush=True)
            time.sleep(60)
            result = original(*args, **kwargs)
        return result
    transport.call = paced
    accounts = json.loads((PRIVATE / 'cuentas-prueba.json').read_text(encoding='utf-8-sig'))
    admin_session = ok('POST', 'Auth/login', {'nombreUsuario': 'hotel.local.admin', 'contrasena': accounts['hotel.local.admin']})
    admin = admin_session['token']
    marker = 'prueba.correo.' + secrets.token_hex(5)
    email = marker + '@example.invalid'
    password, new_password = secrets.token_urlsafe(20), secrets.token_urlsafe(20)
    user_id = None
    profile = None
    session = None
    try:
        user = ok('POST', 'Auth/registro', {'nombreUsuario': marker, 'email': email, 'nombres': 'Prueba correo', 'apellidos': marker, 'contrasena': password})
        user_id = user['id']
        code = codigo_verificacion(email)
        assert transport.call('POST', 'Auth/login', {'nombreUsuario': marker, 'contrasena': password})[0] == 403
        wrong = '000000' if code != '000000' else '111111'
        for _ in range(5): assert transport.call('POST', 'Auth/VerificarCorreo', {'email': email, 'codigo': wrong})[0] == 400
        assert transport.call('POST', 'Auth/VerificarCorreo', {'email': email, 'codigo': code})[0] == 400
        # Cambia solo el reloj del registro exclusivo de ensayo para probar el reenvío.
        query = f"UPDATE dbo.VerificacionesCorreo SET UltimoEnvioUtc=DATEADD(second,-61,SYSUTCDATETIME()) WHERE UsuarioId={int(user_id)} AND Email='{email}';"
        subprocess.run(['sqlcmd', '-S', r'localhost\SQLEXPRESS01', '-d', 'HotelDB', '-E', '-C', '-b', '-Q', query], check=True, capture_output=True)
        ok('POST', 'Auth/ReenviarVerificacion', {'email': email})
        code = codigo_verificacion(email)
        ok('POST', 'Auth/VerificarCorreo', {'email': email, 'codigo': code})
        session = ok('POST', 'Auth/login', {'nombreUsuario': marker, 'contrasena': password})
        profile = ok('GET', 'Auth/perfil', token=session['token'])
        ok('POST', 'Auth/RecuperarContrasena', {'email': email})
        message = mensaje_para(email, 'Recuperación')
        body = message.get_body(preferencelist=('plain',)).get_content()
        recovery = re.search(r'(?m)^([A-Za-z0-9_-]{100,})\s*$', body)
        assert recovery, 'No se encontró el código en el mensaje de recuperación.'
        reset = {'email': email, 'codigo': recovery.group(1), 'nuevaContrasena': new_password}
        assert transport.call('POST', 'Auth/RestablecerContrasena', {**reset, 'codigo': 'invalido'})[0] == 400
        ok('POST', 'Auth/RestablecerContrasena', reset)
        assert transport.call('POST', 'Auth/RestablecerContrasena', reset)[0] == 400
        assert transport.call('GET', 'Auth/perfil', token=session['token'])[0] == 401
        assert transport.call('POST', 'Auth/refresh', {'refreshToken': session['refreshToken']})[0] == 401
        assert transport.call('POST', 'Auth/login', {'nombreUsuario': marker, 'contrasena': password})[0] == 401
        session = ok('POST', 'Auth/login', {'nombreUsuario': marker, 'contrasena': new_password})
        print('OTP: cinco intentos, bloqueo, reenvío y verificación OK. Recuperación: correo, código, un solo uso y revocación de sesiones OK.')
    finally:
        if user_id: ok('PATCH', f'Usuarios/Estado/{user_id}', {'activo': False}, admin)
        if profile: ok('PATCH', f"Cliente/CambiarActivo/{profile['clienteId']}", {'activo': False}, admin)
        if session: transport.call('POST', 'Auth/logout', {'refreshToken': session['refreshToken']})
        transport.call('POST', 'Auth/logout', {'refreshToken': admin_session['refreshToken']})
        transport.call = original
        print('Cuenta de ensayo desactivada. Códigos y contraseñas no publicados.')


if __name__ == '__main__': main()
