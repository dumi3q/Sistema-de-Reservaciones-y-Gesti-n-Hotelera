"""Comprueba el PDF adjunto y el filtro de avisos históricos sin enviar correo externo."""
import io
import os
import secrets
import subprocess
import time
from pathlib import Path
from pypdf import PdfReader
from PruebasCorreoSoporte import mensaje_para


def sql(query):
    """Ejecuta solo SQL local de ensayo; devuelve metadatos sin credenciales."""
    result = subprocess.run(['sqlcmd', '-S', r'localhost\SQLEXPRESS01', '-d', 'HotelDB', '-E', '-C', '-I', '-b', '-h', '-1', '-W', '-Q', 'SET NOCOUNT ON; ' + query], capture_output=True, check=True)
    return result.stdout.decode('utf-8', errors='replace').strip()


def main():
    """Crea dos avisos propios sobre una factura de ensayo y elimina únicamente esos avisos."""
    assert os.environ.get('HOTEL_TEST_MAILBOX'), 'Solo ejecutar con buzón privado de Development.'
    email = 'prueba.factura.' + secrets.token_hex(6) + '@example.invalid'
    query = f"""
DECLARE @factura int, @cliente int;
SELECT TOP (1) @factura=f.Id, @cliente=c.ClienteId FROM Facturas f JOIN Cuentas c ON c.Id=f.CuentaId
JOIN Clientes cl ON cl.Id=c.ClienteId JOIN Usuarios u ON u.PersonaId=cl.PersonaId
WHERE u.NombreUsuario='hotel.local.huesped' AND f.Estado=1 ORDER BY f.Id DESC;
IF @factura IS NULL THROW 50000, 'Falta factura de ensayo.', 1;
INSERT NotificacionesCorreo(ClienteId,Tipo,FacturaId,Destinatario,Estado,Intentos,FechaCreacionUtc)
VALUES(@cliente,2,@factura,'{email}',1,0,DATEADD(day,-1,SYSUTCDATETIME())),(@cliente,2,@factura,'{email}',1,0,SYSUTCDATETIME());
"""
    sql(query)
    try:
        message = None
        deadline = time.monotonic() + 50
        while time.monotonic() < deadline:
            try: message = mensaje_para(email, 'Tu factura'); break
            except AssertionError: time.sleep(2)
        assert message, 'El worker no entregó la factura al buzón local.'
        attachments = list(message.iter_attachments())
        assert len(attachments) == 1 and attachments[0].get_content_type() == 'application/pdf'
        data = attachments[0].get_payload(decode=True)
        reader = PdfReader(io.BytesIO(data))
        text = '\n'.join(page.extract_text() for page in reader.pages)
        assert 'HOTELHUB' in text and 'TOTAL:' in text and 'FAC-' in text
        private = Path(os.environ['HOTEL_TEST_MAILBOX']).parent
        (private / 'factura-correo-prueba.pdf').write_bytes(data)
        state = sql(f"SELECT Estado,Intentos FROM NotificacionesCorreo WHERE Destinatario='{email}' ORDER BY FechaCreacionUtc;")
        normalized = [' '.join(line.split()) for line in state.splitlines() if line.strip()]
        assert normalized == ['1 0', '2 1'], 'El aviso histórico debe seguir intacto y el nuevo entregarse una vez.'
        print('Factura por correo: PDF adjunto válido, contenido y totales OK; aviso histórico excluido, aviso nuevo entregado al buzón privado.')
    finally:
        sql(f"DELETE FROM NotificacionesCorreo WHERE Destinatario='{email}' AND Tipo=2;")
        print('Solo los avisos creados por este ensayo fueron retirados.')


if __name__ == '__main__': main()
