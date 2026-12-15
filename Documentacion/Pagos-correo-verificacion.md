# Pagos de prueba, verificación de correo y recuperación

## Comportamiento implementado

- Al reservar, web y móvil abren la elección de pago. Se puede dejar pendiente y coordinar efectivo con recepción, respetando el vencimiento.
- El huésped puede simular el anticipo o el total pendiente. La reserva se confirma automáticamente si el anticipo queda cubierto.
- El formulario reconoce Visa, Mastercard y American Express. Solo acepta las tarjetas ficticias indicadas en pantalla; nunca envía PAN, CVV, nombre de tarjeta o vencimiento al servidor. Estos campos no se guardan.
- El servidor recibe alias de prueba, alcance e identificador de operación. Calcula el importe desde la reserva y los pagos netos, comprueba propiedad, estado y vencimiento, y registra pago y confirmación dentro de una transacción.
- Repetir la misma clave no duplica el pago. Un rechazo de prueba no registra movimientos. Historiales y comprobantes identifican los pagos simulados.
- No existe integración bancaria ni se hacen cobros reales. Los registros simulados sí participan en los saldos del ejercicio académico.

## Cuentas y códigos

Los registros públicos nuevos crean un desafío junto al usuario: no pueden iniciar sesión hasta verificar el correo. Las cuentas anteriores mantienen su acceso.

El OTP tiene seis dígitos, vence en diez minutos, admite cinco intentos y se consume una sola vez. Un reenvío reemplaza el desafío y requiere esperar sesenta segundos. SQL guarda una huella HMAC y una versión de fila; no guarda el código legible. El límite de solicitudes de credenciales continúa activo.

La recuperación usa un código protegido por el servidor que vence en veinte minutos. Después de cambiar la contraseña, ese código ya no sirve y se revocan las sesiones anteriores. La contraseña nueva requiere al menos diez caracteres.

## Base de datos y despliegue

1. En otra instalación, ejecutar `Base de Datos/VerificacionCorreo.sql` sobre HotelDB antes de actualizar la API. Es aditivo y no elimina datos. En esta computadora ya fue aplicado.
2. Generar el paquete con `Herramientas/Preparar-Publicacion.ps1` y actualizar IIS con `Herramientas/Actualizar-ApiIIS.ps1` como administrador. Este último conserva la configuración privada y habilita explícitamente `Pagos:SimulacionHabilitada` para el ejercicio.
3. Publicar la carpeta web del paquete en el Firebase Hosting existente e instalar el APK nuevo para disponer de los nuevos formularios en el teléfono.
4. Configurar Gmail como se describe a continuación. Hasta entonces, no se pueden entregar códigos reales ni crear registros nuevos que requieran verificarlos.

## Activar Gmail sin compartir claves

Remitente acordado: `virtualtienda764@gmail.com`.

1. Entrar a esa cuenta en Google y activar la verificación en dos pasos en la configuración de seguridad.
2. Abrir https://myaccount.google.com/apppasswords y crear una contraseña de aplicación con nombre HotelHub. Google requiere la verificación en dos pasos: https://support.google.com/accounts/answer/185833?hl=es .
3. Abrir PowerShell como administrador y ejecutar:

```powershell
& "C:\Users\evans\source\repos\SistemaHotelero\Herramientas\Configurar-CorreoGmail.ps1"
```

4. Escribir la contraseña de aplicación en el indicador oculto de esa terminal. No usar la contraseña normal, pegarla en el chat ni guardarla en el repositorio.
5. El asistente comprueba SMTP STARTTLS por el puerto 587 enviando un mensaje a la propia cuenta. Si falla, no modifica la configuración.
6. Si funciona, guarda la configuración únicamente en el archivo privado de IIS, conserva SQL/JWT y reinicia el pool. Establece una fecha de inicio para excluir avisos antiguos. En configuraciones posteriores conserva esa fecha para no omitir mensajes pendientes.
7. Crear una cuenta nueva desde la web, verificar el OTP recibido y entrar. Probar la recuperación desde otra sesión. Emitir una factura de una cuenta saldada y revisar el adjunto PDF.

La cola procesa lotes cortos, reintenta hasta tres veces y registra un error genérico si falla. Una falla de red después de aceptar SMTP podría repetir un mensaje: no se promete entrega exactamente una vez. Los dominios `.invalid` de ensayo no se envían por SMTP real.

## Facturas

Los correos de factura incluyen un PDF paginado con los datos e importes históricos del documento emitido. No se recalculan precios al enviarlo. La descarga `GET /api/Factura/{id}/Pdf` exige ser administrador o propietario de la factura. El PDF es un documento interno del hotel.

## Verificaciones realizadas

- Compilación de API sin errores ni advertencias.
- 123 pruebas unitarias de web y 69 de móvil al incorporar el registro pendiente y el pago seguro.
- Registro real: OTP requerido, rechazo de código incorrecto, un solo uso, permisos del huésped y campos de escalamiento ignorados.
- OTP y recuperación reales con buzón privado Development: cinco intentos, bloqueo, reenvío, cambio de contraseña y revocación de JWT/refresh anteriores.
- Pago contra SQL real: propiedad, rechazo, importe decidido por el servidor, confirmación, duplicado idempotente, clave incompatible y pago del saldo.
- Recorrido de pago real en navegador web y tamaño celular Ionic, con inspección del cuerpo HTTP para comprobar que no contiene PAN ni CVV.
- PDF válido analizado y renderizado; descarga anónima y de otra persona rechazadas.
- Worker de correos probado con adjunto PDF en buzón privado, aviso nuevo entregado y aviso histórico sin modificar.

Los ensayos revierten sus pagos y cancelan sus reservas; las identidades de registro de prueba quedan desactivadas. El buzón de pruebas solo se permite en Development. El envío por Gmail real requiere la configuración privada del propietario y no se declara probado hasta completarla.

## Estado final de esta entrega

Paquete: `artifacts/publicacion/20261214-211738`. La web nueva fue publicada en el Firebase Hosting existente y el APK nuevo fue generado y verificado. Las pruebas unitarias finales volvieron a pasar: 123 web y 69 móvil. Los tres recorridos E2E de hospedaje/pagos también pasaron; lint, tipos E2E y formato del móvil quedaron correctos.

La publicación de la API nueva en IIS **no quedó aplicada**. Windows bloqueó `SistemaHotelero.API.dll` mediante Control de aplicaciones: error `0x800711C7`, evento CodeIntegrity 3077. IIS devolvió 500.30 y el actualizador restauró la versión anterior. El mismo bloqueo apareció al comprobar el ensamblado publicado fuera de IIS. No se desactivó ni se eludió la política. Antes de volver a actualizar, el administrador debe resolver la autorización o firma de esa compilación por la vía admitida por la política de Windows.

Por tanto, los nuevos pagos/OTP/correos están implementados y probados localmente, pero **todavía no están operativos en la API pública**. La API anterior sigue respondiendo correctamente. El túnel fijo fue levantado nuevamente porque estaba apagado; no iniciar otro simultáneo con el mismo dominio.

Gmail real permanece sin activar. Después de resolver la publicación de la API, ejecutar el asistente privado de Gmail indicado arriba. No ingresar contraseñas en el repositorio ni compartirlas por chat.

## Preparar Gmail mientras se resuelve Windows

Se confirmó que Smart App Control está activo (`VerifiedAndReputablePolicyState=1`). Microsoft no admite excepciones individuales en este control; no basta con aceptar el aviso de administrador de IIS. La firma debe cumplir los requisitos de confianza de la política. Referencias oficiales:

- https://support.microsoft.com/en-gb/windows/security/threat-malware-protection/smart-app-control-frequently-asked-questions?pubDate=20261001
- https://learn.microsoft.com/en-us/windows/apps/develop/smart-app-control/code-signing-for-smart-app-control

El asistente permite preparar Gmail de manera independiente, sin modificar IIS:

```powershell
& "C:\Users\evans\source\repos\SistemaHotelero\Herramientas\Configurar-CorreoGmail.ps1" -SoloPreparar
```

Pide la contraseña de aplicación de forma oculta, envía una prueba al propio remitente y guarda una credencial cifrada con DPAPI del usuario actual en `%LOCALAPPDATA%/HotelHub/gmail.credential.xml`. No se guarda esa clave en el repositorio. El archivo `gmail-estado.json` de la misma carpeta contiene únicamente el estado de la comprobación.

Cuando la API nueva esté autorizada y publicada, ejecutar en PowerShell como administrador, con el mismo usuario de Windows:

```powershell
& "C:\Users\evans\source\repos\SistemaHotelero\Herramientas\Configurar-CorreoGmail.ps1" -UsarPreparada
```

Esta segunda operación comprueba la API y SMTP antes de activar el correo. No ejecutar otro despliegue de la API bloqueada hasta resolver su autorización.

## Diagnóstico adicional de Windows y estado de Gmail

La comparación confirmó que el DLL publicado coincide por SHA256 con la salida Release del compilador y no tiene un flujo Zone.Identifier. Tanto la API anterior aceptada como la nueva rechazada están sin firmar. El evento 3077 identifica la política `VerifiedAndReputableDesktop` y el estado `0xc0e90002`. La comprobación oficial de actualizaciones de Defender no cambió las definiciones instaladas. No se alteró la política ni se agregó ninguna exclusión.

Gmail ya fue comprobado con éxito mediante `-SoloPreparar`: el mensaje se envió al propio remitente y la credencial quedó cifrada mediante DPAPI. La activación en IIS sigue pendiente de que la API nueva pueda publicarse.

Se preparó `artifacts/revision-microsoft/SistemaHotelero.API.zip`, que contiene únicamente el DLL bloqueado, y una descripción técnica de la incidencia. No se han enviado a Microsoft. Una revisión externa necesita autorización expresa para compartir ese archivo; no se puede garantizar su plazo ni resultado.

## Activación del correo básico en la API anterior

El propietario autorizó expresamente guardar la contraseña de aplicación sin cifrar en el archivo privado de IIS. Antes de escribirla se retiró la herencia de permisos: solo el usuario Evans, SYSTEM y administradores tienen control completo, y el pool HotelHubApi tiene lectura. Usuarios generales ya no pueden leer ese archivo. No se guardó la contraseña en el repositorio.

Se ejecutó `Herramientas/Activar-CorreoApiActual.ps1` sobre la versión anterior verificada por hash. Se respaldaron 41 avisos originales fuera del repositorio, con permisos privados, y se conservaron sus filas con estado 3 y un motivo explícito de archivo sin envío. No se eliminaron avisos ni se marcaron falsamente como enviados. El respaldo XML fue leído y se verificaron sus 41 registros originales. No restaurarlos a pendientes mientras SMTP esté activo, porque se enviarían.

El estado local `correo-api-actual.json` en `%LOCALAPPDATA%/HotelHub` indica la carpeta del respaldo, el motivo de archivo y el resultado. `gmail-estado.json` indica que SMTP básico quedó activo en la API anterior. No se modificó la DLL de IIS ni Smart App Control.

El ensayo `Herramientas/ProbarCorreoApiActual.py` adapta el recorrido de recepción para dirigir todos los avisos a la cuenta del propietario. Se completó el caso de reserva 53 y factura FAC-00000016: anticipo, check-in, saldo, check-out y emisión. La ficha de ensayo quedó desactivada, la habitación restaurada y las sesiones cerradas. Los movimientos ficticios permanecen identificados como prueba para conservar la auditoría.

Esta activación no incorpora OTP, PDF adjunto ni pago simulado del huésped de la actualización bloqueada. El trabajador anterior envía texto con la confirmación de reserva y el aviso de disponibilidad de la factura. La frase del PDF del proyecto sobre cancelación de factura requiere aclaración con el docente; no se afirma que este aviso sea una notificación de anulación de factura.

Resultado verificado de SMTP básico: los avisos 87 (confirmación de reserva 53) y 88 (factura 16) quedaron en estado 2, con un intento cada uno y sin error SMTP. El servicio registró envíos el 15/12/2026 a las 04:40:03 y 04:40:32 UTC. Ambos tenían como destinatario la cuenta autorizada del propietario. Esto confirma aceptación SMTP; la presencia en bandeja o spam debe revisarla el propietario. Los 41 avisos históricos siguen archivados sin fecha de envío. La API pública respondió HTTP 200 y el hash de la DLL instalada permanece igual al de la versión anterior.
