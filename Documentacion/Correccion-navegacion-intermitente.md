# Corrección de navegación intermitente — 15/12/2026

Se confirmó que un módulo JavaScript de la publicación anterior devolvía HTTP 200 con Content-Type text/html después de un despliegue: la reescritura de Firebase sustituía un archivo ausente por index.html. Esto puede romper la carga de rutas en pestañas que mantienen una versión anterior.

La publicación 20261215-navegacion conserva los módulos y hojas de estilo del compilador presentes en paquetes anteriores. Solo copia main/chunk/styles/polyfills con nombres versionados; no copia configuración de servidor ni reemplaza el HTML nuevo. Preparar-Publicacion.ps1 ejecuta el mismo paso para futuras entregas.

App observa NavigationError, muestra un aviso accesible y permite volver a abrir la ruta completa. NavigationEnd retira el aviso. No se automatizan recargas en bucle ni se modifican guards, permisos o autenticación.

Validación: compilación correcta, 124 pruebas unitarias web aprobadas. ProbarNavegacionPublicada.cjs ejecutó tres ciclos de clics en habitaciones, reservaciones, login e inicio para escritorio actual, versión anterior y móvil. También interrumpió un módulo de ruta para comprobar el aviso y la recuperación mediante recarga completa. Todas las verificaciones pasaron. El módulo antiguo comprobado ahora devuelve text/javascript.

Publicada en Firebase Hosting. Una pestaña que ya había almacenado un error de importación puede necesitar Ctrl+F5 una vez para retirar ese error de su sesión.
