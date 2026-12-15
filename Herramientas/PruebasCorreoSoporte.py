"""Lee solo el buzón privado de Development; no consulta correos reales ni imprime códigos."""
import os
import re
from email import policy
from email.parser import BytesParser
from pathlib import Path


def mensaje_para(email, asunto):
    """Encuentra un correo exclusivo de ensayo en el directorio configurado explícitamente."""
    folder = os.environ.get('HOTEL_TEST_MAILBOX')
    assert folder, 'Configurá HOTEL_TEST_MAILBOX con el buzón privado de Development.'
    messages = []
    for path in Path(folder).glob('*.eml'):
        message = BytesParser(policy=policy.default).parsebytes(path.read_bytes())
        if email in str(message['To']) and asunto in str(message['Subject']):
            messages.append((path.stat().st_mtime_ns, message))
    assert messages, 'No se entregó el mensaje al buzón privado de Development.'
    return max(messages, key=lambda item: item[0])[1]


def codigo_verificacion(email):
    """Extrae el OTP del correo local; nunca lo agrega a las salidas de prueba."""
    message = mensaje_para(email, 'Verificá')
    code = re.search(r'código de verificación es: (\d{6})', message.get_body(preferencelist=('plain',)).get_content())
    assert code, 'El correo no contiene el código esperado.'
    return code.group(1)
