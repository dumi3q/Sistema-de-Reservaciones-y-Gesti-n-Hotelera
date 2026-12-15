# Acceso fijo de HotelHub con ngrok

Fecha: 14 de diciembre de 2026.

## Dirección y publicación verificadas

API: https://hydrant-atonable-broiling.ngrok-free.dev/api
Web: https://sistemahotelero-d8699.web.app
Paquete: artifacts/publicacion/20261214-151703
APK: app-debug.apk dentro de ese paquete.

Se reemplazó la dirección temporal de Cloudflare en la web publicada y en el APK nuevo. El dominio
asignado a la cuenta ngrok conserva su nombre al reiniciar el agente, mientras la cuenta lo mantenga
asignado y el servicio esté disponible dentro de sus límites. La API y SQL siguen en la laptop.
No se cambió la identidad ni la configuración privada de la API IIS.

Los clientes agregan ngrok-skip-browser-warning únicamente al conectar con dominios HTTPS ngrok.
Se aplica a consultas públicas y privadas y al cliente de autenticación que evita el interceptor de
renovación. No se envía a otros servidores. La API ya acepta esa cabecera mediante su política CORS
con orígenes explícitos. Esta cabecera pide al proveedor el contrato JSON; no otorga permisos de usuario.

## Estado del servicio automático

El agente temporal de verificación se inició con la credencial local existente de Microsoft Store.
No se mostró el token, no se agregó al repositorio y no se pidió compartirlo por chat.
La configuración privada de prueba está en Documents/Codex/HotelHub-local/ngrok-fijo.yml.

La instalación administrativa se intentó con la confirmación normal de Windows. Windows informó
que la operación fue cancelada. Por tanto, todavía NO se verificó el servicio automático ni un reinicio
completo de la computadora. Mientras no se complete esa instalación, el agente temporal de esta sesión
sostiene la conexión y no se debe considerar resuelto el arranque automático.

Para completar la instalación, abrir PowerShell COMO ADMINISTRADOR y ejecutar:

```powershell
& 'C:\Users\evans\source\repos\SistemaHotelero\Herramientas\Instalar-NgrokHotelHub.ps1'
```

El script preparado y revisado:

- Copia la configuración a C:\ProgramData\HotelHub\ngrok, con permisos solo para SYSTEM y administradores.
- Copia el ejecutable instalado a una ruta estable para que el servicio no dependa del alias de Microsoft Store.
- Verifica el dominio y la dirección local del archivo privado antes de instalar.
- Se detiene si encuentra un servicio ngrok de otra configuración; no lo reemplaza.
- Detiene únicamente el agente temporal de ngrok-fijo.yml al transferir el dominio al servicio.
- Instala e inicia ngrok como servicio automático y configura reinicio ante fallos.
- Configura IIS y SQL Express con inicio automático, el sitio HotelHubApi con inicio automático y su pool
  en AlwaysRunning sin cierre por inactividad.
- No cambia las contraseñas, no recrea SQL y no deshabilita validación de Windows o UAC.

Registra el resultado sin credenciales en %LOCALAPPDATA%\HotelHub\instalacion-ngrok.json.
El resultado completado=true indica que el instalador terminó, pero hay que verificar la conexión:

```powershell
Get-Service ngrok, W3SVC, 'MSSQL$SQLEXPRESS01'

Invoke-RestMethod `
    -Uri 'https://hydrant-atonable-broiling.ngrok-free.dev/health/live' `
    -Headers @{ 'ngrok-skip-browser-warning' = '1' }
```

Después ejecutar Verificar-Publicacion.ps1 con la web y la API de arriba. Reiniciar la laptop en un
momento elegido por el usuario y comprobar acceso desde el teléfono SIN abrir terminales es la prueba
final de arranque. No se reinició la computadora automáticamente. El equipo necesita Internet y no
puede permanecer suspendido durante el uso del sistema.

## Validación de esta actualización

- 118 pruebas unitarias web aprobadas, incluidas seis del transporte ngrok.
- 65 pruebas móviles aprobadas, lint y formato correctos.
- API Release, Angular web, Ionic móvil y APK compilaron correctamente.
- El dominio fijo respondió /health/live con HTTP 200 y permitió el origen exacto de Firebase.
- Las 14 pantallas de la web compilada pasaron contra IIS a través del dominio fijo.
- Firebase Hosting se actualizó correctamente con el proyecto explícito sistemahotelero-d8699.
- Verificar-Publicacion.ps1 pasó HTTPS, configuración pública, rutas Angular, API, preflight, CORS y perfil privado.
- Las 14 pantallas de la web YA PUBLICADA también pasaron con cuentas de prueba y sin interceptar respuestas.
- Se inspeccionó el archivo de configuración dentro del APK y contiene el dominio ngrok correcto.
- Falta instalar este APK nuevo en el teléfono y confirmar su funcionamiento físico; el APK anterior apunta a Cloudflare.

Los recorridos web son de consulta y autorización; no representan cobertura completa de todos los
formularios. No se modificaron datos de negocio al comprobar esas pantallas.

## Mantenimiento

Después de completar el servicio, un reinicio normal no debería requerir nueva publicación ni otro APK:
la dirección es fija. Si se cambia el dominio asignado o la cuenta, sí hay que preparar otro paquete.
No ejecutar al mismo tiempo otro agente que reclame la misma dirección. Conservar en privado la
configuración y la credencial ngrok. No hace falta mantener Cloudflare para los clientes actualizados.

El plan gratuito tiene límites y una pantalla intermedia para navegadores; el transporte de nuestras
aplicaciones está adaptado a esa pantalla. No se afirma disponibilidad garantizada ni alojamiento
independiente de la laptop.

Referencias: [dominios ngrok](https://ngrok.com/docs/gateway/domains/index),
[servicio de Windows](https://ngrok.com/docs/gateway/agent/service),
[aviso del navegador](https://ngrok.com/docs/faq/browser-warning).