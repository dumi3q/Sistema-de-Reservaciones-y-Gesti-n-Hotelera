# Bloque 2: administración del sistema

Implementado el 13 de diciembre de 2026. Usuarios/roles/permisos y configuración general dejaron de usar servicios de demostración.

## Usuarios

- Directorio con búsqueda y paginación en servidor, filtro de cuentas activas, nombre de persona y roles reales.
- Crear una cuenta vinculando una persona existente sin cuenta, mediante selector con búsqueda y páginas.
- Crear persona y cuenta juntas, con nombres, apellidos, teléfono opcional, correo de acceso, contraseña inicial y roles activos.
- La persona nueva y el usuario se guardan en una sola transacción; una restricción de unicidad no deja personas huérfanas.
- Editar nombre de usuario, correo y roles. El estado se cambia mediante una acción independiente y confirmada.
- Conservar roles inactivos previamente asignados, sin permitir nuevas asignaciones de roles inactivos.
- No desactivar la propia cuenta desde la interfaz. El backend conserva la protección del último administrador activo.
- Editar la propia cuenta cierra la sesión después del éxito para renovar la identidad y sus permisos.
- La contraseña inicial se limpia tras cada intento enviado. La edición no consulta ni envía contraseñas existentes.

## Roles y permisos

- Crear y editar nombre, descripción y estado de roles reales.
- Consultar permisos disponibles y asignados por identificador; filtrar por código o descripción.
- Guardar los permisos como acción explícita independiente de guardar los datos del rol. Nunca se presenta una operación parcialmente guardada como si fuera atómica.
- El rol Administrador queda protegido en la interfaz y sus permisos también se protegen en el backend.
- El catálogo de permisos corresponde a operaciones implementadas en el servidor. No se inventan códigos desde el formulario.
- Los listados de roles y ambas rutas administrativas requieren administrador; la API comprueba el rol activo en SQL.

## Configuración e impuestos

- Leer parámetros visibles reales. No se exponen cadenas de conexión, credenciales o secretos.
- Editar HoraCheckOut, RecargoLateCheckOutPorHora, PrefijoReserva, HorasExpiracionPendiente, AnticipoTipo y AnticipoValor, según la marca editable del servidor.
- HoraCheckIn, Moneda y ZonaHoraria se muestran de solo lectura. La hora de entrada se identifica como referencia; no se simula una nueva regla de check-in.
- Guardar únicamente diferencias mediante Configuracion/GuardarGrupo. La operación valida todas las claves y valores, compara los valores anteriores y guarda los cambios y su auditoría en una sola transacción.
- Un conflicto por edición simultánea exige actualizar antes de reintentar.
- Descartar cambios recupera los datos consultados, sin aplicar valores prefijados de demostración.
- Consultar impuestos con ámbito, porcentaje y vigencia. Cerrar una vigencia y crear la siguiente son operaciones independientes y confirmadas; el servidor rechaza superposiciones.
- Se usan vigencias reales, no porcentajes visuales independientes de la contabilidad.

## Organización

ContratosFrontend/administracion.models.ts contiene DTOs y validación pura de parámetros.
AdministracionApiService adapta los endpoints existentes. AdminOperationStateService se proporciona por pantalla y controla autorización,
cargas, escritura única, errores, incertidumbre y respuestas pertenecientes a una cuenta anterior.
Los componentes conservan HTML, TypeScript y CSS en sus carpetas; reutilizan los estilos administrativos y skeletons.
Los formularios no ejecutan consultas SQL ni guardan datos operativos en servicios de muestra.

Se ampliaron los controladores administrativos existentes para búsquedas, altas con persona nueva y guardado atómico de configuración.
No se modificaron tablas ni se requiere scaffold o migración.

## Verificación

- API compilada sin errores ni advertencias.
- Web compilada correctamente, con las advertencias CSS previas de otras pantallas.
- 96 pruebas web aprobadas: 10 nuevas para administración, resultado incierto, identidad, creación y configuración.
- Herramientas/ProbarAdministracionVisual.cjs verifica en Edge sin interfaz cuentas nuevas/existentes, edición, estados, protección de la cuenta propia,
  creación/edición de roles, asignación de permisos, rol protegido, configuración, conflicto de versión, descarte local, vigencias tributarias y rechazo de un usuario no administrador.
- El recorrido visual utiliza una API interceptada. No crea cuentas ni modifica parámetros o impuestos en SQL.

Desde la raíz del repositorio:

```powershell
npm.cmd --prefix SistemaHotelero.Web test -- --watch=false
npm.cmd --prefix SistemaHotelero.Web run build
node Herramientas/ProbarAdministracionVisual.cjs
```

El recorrido requiere la web en http://127.0.0.1:64861. Se inicia desde SistemaHotelero.Web con npm start -- --port 64861.
HOTEL_WEB_URL permite cambiar el puerto, limitado a localhost/127.0.0.1.

## Validación pendiente del entorno

Continúa pendiente el ensayo contra SQL con la API actualizada por el bloqueo previo de Windows Application Control.
No se modificó esa política ni se presenta la compilación o la API interceptada como una validación de consultas y transacciones SQL.
No se alteró SMTP, IIS, Firebase ni la publicación móvil en este bloque.
