"""Ensayo real autorizado de correos básicos en IIS; envía solo a la cuenta del propietario."""
import ProbarRecepcionBackend as suite


def main():
    """Completa una estadía ficticia, emite factura y conserva los avisos para revisar su entrega."""
    suite.BASE = 'https://localhost:8443/api/'
    original = suite.call
    sessions = []

    def controlled(method, path, data=None, token=None):
        if method == 'POST' and path == 'Cliente/Crear':
            data = {**data, 'emailContacto': 'virtualtienda764@gmail.com'}
        status, result = original(method, path, data, token)
        if path == 'Auth/login' and status == 200:
            sessions.append(result)
        return status, result

    suite.call = controlled
    try:
        suite.main()
    finally:
        for session in sessions:
            original('POST', 'Auth/logout', {'refreshToken': session['refreshToken']})
        suite.call = original


if __name__ == '__main__':
    main()
