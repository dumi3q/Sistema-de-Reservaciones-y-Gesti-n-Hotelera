# Bloque 6: preparación de publicación

Fecha: 14 de diciembre de 2026.

## Estado de esta entrega

Se prepararon los archivos y comandos para publicar. No se desplegó nada en Firebase ni se creó o
modificó un sitio IIS. Todavía no hay proyecto Firebase ni dirección HTTPS final, según confirmó el usuario.
El paquete está marcado como no publicado y sin conexión final en publicacion.json.

Distribución propuesta: Angular web en Firebase Hosting; API ASP.NET Core en IIS; HotelDB en SQL Server;
Android se instala con APK. Ambos clientes llaman a la API por HTTPS y nunca acceden directamente a SQL.

El PDF proporcionado establece SQL Server y configuración por ambiente. Su texto no menciona Firebase
ni IIS. Esas herramientas se están preparando por lo indicado en la conversación como requisito de clase.
No se migró HotelDB a Firestore ni Realtime Database y no se implementó push de Firebase.

## Qué se agregó

- Configuración pública hotel-config.js, cargada antes de Angular en web y móvil. Solo admite una API
  HTTPS terminada en /api, sin usuario, contraseña, fragmentos ni parámetros. Los servicios siguen usando
  API_BASE_URL; no tienen direcciones de producción incrustadas en componentes.
- La configuración de desarrollo sigue usando el proxy y el emulador ya existentes. El preparador escribe
  la dirección final únicamente en los archivos compilados. Las claves JWT y contraseñas SQL o SMTP nunca
  pertenecen al frontend. Una URL pública del backend no es un secreto.
- Despliegue/firebase.json: carpeta web, fallback de rutas de Angular y cabeceras de contenido y privacidad.
  index.html y hotel-config.js no deben quedar guardados como configuración antigua.
- Herramientas/Preparar-Publicacion.ps1: publica la API en Release, compila web y móvil, copia la web y la
  configuración Firebase, y opcionalmente sincroniza y genera el APK. Retira appsettings.Development.json
  del paquete. No incluye user-secrets ni ejecuta firebase deploy. Los paquetes quedan ignorados por Git.
- Herramientas/Verificar-Publicacion.ps1: comprueba HTTPS con el certificado normal del sistema,
  configuración del frontend, fallback Angular, proceso API, perfil privado y preflight/CORS. No crea datos.
- Despliegue/servidor.env.example: nombres de variables de servidor, sin credenciales reales. Es una guía;
  IIS no carga automáticamente un archivo .env.
- Despliegue/PermisosIIS.sql: ejemplo de permisos de lectura, escritura y ejecución para el pool HotelHubApi
  en SQL local. No se ejecutó ni se concedió db_owner.
- La API admite una carpeta persistente de Data Protection mediante DataProtection:KeysPath y protección
  DPAPI de Windows. La carpeta debe quedar fuera del paquete para conservar los códigos de recuperación
  al reciclar IIS. Esta configuración es para un servidor Windows, no una granja entre equipos.
- En Production hay respuesta genérica para excepciones no controladas y HSTS. Swagger queda limitado
  a Development. /health/live comprueba el proceso sin mostrar información de SQL o secretos.

## Cómo preparar el paquete

Desde la raíz del repositorio, con PowerShell y las dependencias ya instaladas:

```powershell
# Compila y prepara sin datos de publicación. No desplegar este paquete todavía.
.\Herramientas\Preparar-Publicacion.ps1

# Cuando existan el servidor HTTPS y el proyecto Firebase, usar sus valores reales.
.\Herramientas\Preparar-Publicacion.ps1 `
    -ApiUrl 'https://api.su-dominio.com/api' `
    -FirebaseProjectId 'su-proyecto-firebase' `
    -GenerarApk
```

El segundo comando genera un paquete nuevo bajo artifacts/publicacion/FECHA-HORA. Contiene:

```text
api/                 API publicada y web.config para IIS
web/                 Angular compilado y hotel-config.js con la dirección indicada
firebase.json        configuración de Hosting para web/
publicacion.json     dirección, proyecto y estado del paquete
app-debug.apk        solo cuando se pidió GenerarApk
```

Antes de repetir, instalar dependencias con npm.cmd ci en cada frontend si faltan node_modules y
restaurar la solución .NET si faltan sus paquetes. El preparador no descarga dependencias por su cuenta.
El APK se compila offline con las dependencias de Gradle ya existentes. En un equipo nuevo abrir Android
Studio y permitir primero la sincronización de dependencias. Se usa su JBR si está instalado en la ruta
habitual; en otro caso hay que configurar JAVA_HOME compatible con el proyecto.

El script rechaza generar un APK conectado si no se suministra ApiUrl. El APK debug es para pruebas e
instalación directa; una entrega por tienda requiere firma de release y su configuración correspondiente.
Nunca poner server.url de Capacitor apuntando al servidor de desarrollo en un APK de entrega.

## Preparación del servidor IIS

1. Elegir el equipo que servirá la API. Si es la laptop, tiene que estar encendida, con IIS y SQL activos.
   Publicar evita abrir Visual Studio, pero no mantiene funcionando una computadora apagada.
2. Tener IIS habilitado e instalar el Hosting Bundle de ASP.NET Core 10. Si IIS se habilitó después del
   bundle, reparar el instalador. En este equipo se encontró IIS, pero no AspNetCoreModuleV2 en la ruta
   habitual; la ejecución probada fue directamente con dotnet, todavía no mediante IIS.
3. Crear un pool HotelHubApi con .NET CLR en No administrado y una aplicación/sitio apuntando al contenido
   de api/ del paquete. Mantener habilitado el acceso anónimo de IIS: la API autentica con JWT, no con
   Windows Authentication del navegador. No ejecutar el pool con la cuenta personal del desarrollador.
4. Copiar el paquete a una carpeta estable, por ejemplo C:\inetpub\HotelHubApi. Dar al pool lectura y
   ejecución en esa carpeta. Conservar web.config generado. No colocar allí la carpeta web de Angular:
   la configuración propuesta publica esa parte en Firebase.
5. En el servidor configurar los nombres de Despliegue/servidor.env.example en el entorno de la aplicación
   IIS. Las variables se guardan en la configuración privada del servidor; no en archivos que se suben a
   Git. Otra opción de ASP.NET Core es un appsettings.Production.json privado administrado en el servidor.
   No copiar claves personales de desarrollo como claves finales ni imprimirlas en capturas.
6. Para la clave JWT usar un valor aleatorio Base64 de al menos 32 bytes. Mantener Issuer y Audience iguales
   entre la emisión y validación. La clave queda solo en la API. Los orígenes CORS deben ser los exactos
   de la web Firebase, cualquier dominio web propio y https://localhost para el WebView Android actual.
7. Crear C:\ProgramData\HotelHub\Keys y dar permiso de modificación al pool solamente en esa carpeta.
   Configurar DataProtection__KeysPath con esa ruta y conservarla al actualizar archivos. Las claves
   quedan protegidas por DPAPI del equipo Windows.
8. Con SQL Server en el mismo equipo y Windows Authentication, ejecutar Despliegue/PermisosIIS.sql desde
   SSMS después de crear el pool. La API bajo IIS usa la identidad del pool, no el usuario con que abrís
   SSMS. Si SQL está en otro servidor, configurar una identidad de servicio reconocida allí y sus permisos;
   el ejemplo de pool local no se aplica directamente a un equipo remoto.
9. Si se usa una base nueva, crear HotelDB con el script compatible con el SQL instalado y sus datos
   necesarios. Aplicar también Base de Datos/PermisosHospedaje_Mey.sql y LecturasNotificaciones.sql.
   No recrear ni sobrescribir una base existente para publicar. Respaldar antes de aplicar cambios.
10. Configurar un binding HTTPS con nombre de servidor y certificado confiable que coincida con ese nombre.
    La API debe ser alcanzable por los dispositivos que la usarán. localhost en el celular apunta al propio
    celular; 10.0.2.2 es una dirección del emulador, no la dirección final. Mantener la comunicación SQL
    detrás de la API. Ajustar acceso de red al sitio según la red elegida; no se cambió el firewall en esta tarea.
11. Reciclar el pool y comprobar https://HOST/health/live. Un 200 indica proceso activo, no garantiza que SQL
    esté accesible: completar después login y los recorridos autenticados.

Referencias: [Microsoft: publicar en IIS](https://learn.microsoft.com/en-us/aspnet/core/tutorials/publish-to-iis?view=aspnetcore-10.0)
y [alojamiento ASP.NET Core en IIS](https://learn.microsoft.com/en-us/aspnet/core/host-and-deploy/iis/?view=aspnetcore-10.0).

## Crear Firebase y publicar la web

1. Iniciar sesión en la consola Firebase y crear o seleccionar el proyecto del equipo. Anotar su ID real.
   Habilitar Hosting; este diseño no necesita crear una base Firebase para guardar HotelDB.
2. Completar antes la dirección HTTPS de la API. Añadir los orígenes exactos de Firebase a CORS en IIS:
   https://ID.web.app y https://ID.firebaseapp.com. Si se usa otro dominio, agregar su origen también.
3. Ejecutar nuevamente Preparar-Publicacion.ps1 con ApiUrl y FirebaseProjectId reales. Revisar
   publicacion.json. No publicar el paquete de preparación que tiene la dirección vacía.
4. En una terminal propia iniciar sesión en Firebase. Nunca pasar el token de Firebase al chat o a Git.
   La CLI ya está instalada en este equipo. No hace falta ejecutar firebase init sobre los frontends,
   porque el paquete ya incluye su configuración.
5. Desde la carpeta del paquete elegido, publicar solamente Hosting con el ID explícito:

```powershell
firebase.cmd login
Set-Location 'RUTA_AL_PAQUETE_FINAL'
firebase.cmd deploy --only hosting --project 'ID_REAL_DEL_PROYECTO' --config firebase.json
```

Ese último comando sí publica contenido externo y todavía no se ejecutó. La URL de la API no se coloca
como rewrite a IIS: el navegador la llama directamente, con HTTPS y CORS. La regla de Hosting únicamente
resuelve rutas como /login o /visitar/mis-reservaciones al index de Angular.

Referencia: [Firebase: configuración de Hosting](https://firebase.google.com/docs/hosting/full-config).

## Correo y Firebase push

Para enviar recuperación y notificaciones por correo, obtener los datos SMTP del proveedor, configurar
las variables Correo__... y activar Correo__Activo. El envío actual usa STARTTLS; hay que probarlo con un
buzón autorizado y comprobar entrega y recuperación completa. La configuración de ejemplo permanece
inactiva para no intentar envíos sin credenciales.

El módulo actual de avisos internos funciona con SQL y actualización desde las pantallas. Firebase
Hosting no lo convierte automáticamente en push. No se agregaron credenciales ni una integración FCM
sin un proyecto Firebase y sin confirmar ese requisito adicional con el docente.

La ejecución Production mostró un aviso de licencia de AutoMapper 16.3.0, dependencia ya existente.
Antes de un uso real en producción, revisar el registro/licencia que corresponda y su variable de servidor
AUTOMAPPER_LICENSE_KEY. No se ocultó el aviso ni se cambió la dependencia para evitarlo. El aviso no
impidió las pruebas. Referencia: [configuración de licencia AutoMapper](https://docs.automapper.io/en/latest/License-configuration.html).

## Verificaciones realizadas

- Preparación completa de API Release, Angular web y Angular/Ionic móvil: correcta.
- Paquete contiene web.config con AspNetCoreModuleV2 y no contiene appsettings.Development.json.
- 112 pruebas unitarias web aprobadas, incluidas nueve sobre selección y validación de la URL de publicación.
- 65 pruebas unitarias móviles aprobadas; lint, tipos y formato móvil correctos.
- Seis recorridos móviles posteriores al cambio aprobados: tres accesos reales por rol, dos bandejas
  con contrato controlado y un recorrido real completo de avisos/camarista.
- La web compilada, servida como archivos estáticos, pasó los 14 recorridos de consulta con HTTPS directo
  hacia la API local. No usó el proxy ng serve. La copia de prueba y sus direcciones locales quedaron fuera
  del paquete final y del código fuente.
- La API Release arrancó en Production desde el paquete con variables locales del proceso, sin grabar
  secretos en el paquete. Pasaron login SQL, perfil, logout/revocación y ausencia de Swagger público.
- Ese proceso Production pasó además ProbarIntegracionBackend.py: permisos, panel/reportes, tareas,
  versiones, avisos persistidos, inspección/liberación y cierre de sesiones.
- Se comprobó que las claves Data Protection se persistieron fuera del paquete con contenido cifrado;
  no se imprimieron ni se copiaron sus valores al repositorio.
- /health/live respondió 200. El origen permitido recibió su cabecera CORS y un origen ajeno no. También
  se verificaron las peticiones OPTIONS de Authorization para el origen permitido y el ajeno.
- Se generó el APK debug con Capacitor y Gradle offline: BUILD SUCCESSFUL. Es una compilación de
  verificación sin servidor final; no una prueba de conexión en teléfono físico.
- Se verificó la sintaxis de ambos scripts PowerShell y el rechazo de URLs inseguras o con credenciales,
  rutas incorrectas y generación de APK conectado sin indicar servidor.
- Verificar-Publicacion.ps1 todavía no se ejecutó contra un sitio externo: faltan sus URLs reales.

El paquete preparado inicialmente se encuentra bajo artifacts/publicacion/20261214-070924. Está listo
como material de preparación, pero publicacion.json indica publicado=false y conexionConfigurada=false.
No se debe presentar como una publicación terminada.

## Cierre pendiente

Crear/seleccionar el proyecto Firebase, definir un servidor y su dirección HTTPS, instalar el módulo IIS
necesario, asignar configuración e identidad de SQL, desplegar los paquetes con esos valores y probar
el APK conectado en un teléfono físico. Configurar SMTP si se necesita entrega real de correo.
Después de publicar, ejecutar:

```powershell
.\Herramientas\Verificar-Publicacion.ps1 `
    -WebUrl 'https://ID_REAL.web.app' `
    -ApiUrl 'https://API_REAL/api'
```

La prueba física debe cubrir acceso de huésped/mesero/camarista, reserva, pedido, tarea, avisos,
comprobante, reconexión tras cerrar la app y regreso desde segundo plano. El proceso debe ser accesible
sin abrir Visual Studio. Esta preparación no demuestra todavía esa ejecución externa ni sustituye la
revisión de los demás entregables académicos, documentación, diagramas y video del equipo.