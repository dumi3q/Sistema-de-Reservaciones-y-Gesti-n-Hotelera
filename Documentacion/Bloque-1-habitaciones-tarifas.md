# Bloque 1: habitaciones y tarifas

Implementado el 13 de diciembre de 2026. Las vistas administrativas dejaron de usar HotelDemoService.

## Funciones disponibles

- Habitaciones: listado real con búsqueda, edificio y paginación; creación y edición de número, piso y tipo.
- El edificio se conserva al editar. Los pisos se validan contra el edificio real.
- Amenidades: catálogo global, creación, edición, activación/desactivación y asignación por cantidad a cada habitación.
- Fotos: enlaces HTTPS o rutas locales, descripción, orden, portada y eliminación confirmada. No se presenta un botón de subida de archivos inexistente en la API.
- Bloqueos: creación por fechas y motivo, consulta de activos/desactivados y desactivación confirmada. El fin es el primer día libre.
- Estado operativo: disponible, limpieza, mantenimiento, bloqueada y fuera de servicio, con motivo e historial. Reservada y ocupada corresponden a reservas/check-in.
- Tipos: creación, edición, capacidades, ocupación base, tarifa base y precio adicional, con activación/desactivación.
- Reglas: creación, edición y activación/desactivación de temporadas inclusivas o días semanales; porcentaje o monto fijo; ámbito global o por tipo y prioridad.

## Arquitectura

ContratosFrontend/inventario.models.ts contiene contratos compartidos y validaciones puras de importes y URLs.
InventarioApiService adapta los endpoints existentes. InventarioStateService se proporciona por pantalla:
autoriza con HABITACIONES.GESTIONAR, controla carga, escritura única, incertidumbre y cambios de identidad.
Los formularios no hacen HTTP directamente ni calculan cotizaciones del huésped.

Las rutas administrativas de habitaciones y tarifas exigen HABITACIONES.GESTIONAR y la API vuelve a autorizar.
Los listados y editores tienen skeletons, estados vacíos, mensajes visibles, paginación y regiones de desplazamiento.
Una lectura fallida impide escribir información desactualizada. Una creación confirmada conserva su identificador
si falla el refresco; no se repite automáticamente. Si el detalle no puede recuperarse se ofrece volver al inventario.

## Ajustes de backend

Se mantienen controladores, interfaces, entidades y unidad de trabajo existentes. No se cambió el esquema SQL.

- TipoHabitacionLN rechaza capacidades incompatibles con noches activas de reservas vigentes.
- Tipos y reglas rechazan fracciones de centavo o importes fuera de decimal(18,2).
- HabitacionLN permite conservar sin cambios una amenidad asignada que luego se desactivó; no permite nuevas asignaciones ni cantidades modificadas de una amenidad inactiva.
- Las fotos admiten HTTPS sin credenciales o rutas locales absolutas; rechazan esquemas ejecutables, rutas ambiguas y orden negativo.
- El cambio de estado revisa estadías activas además del estado almacenado.

## Verificación

- Compilación API sin errores ni advertencias.
- Compilación web correcta; permanecen advertencias previas de presupuesto CSS de otras pantallas.
- Pruebas web: 86 aprobadas, incluidas 11 nuevas de validación, contratos, incertidumbre y aislamiento de cuenta.
- Herramientas/ProbarInventarioVisual.cjs comprueba en Edge sin interfaz: alta/edición de habitación, asignación y catálogo de amenidades, fotos/portada/eliminación, bloqueo/desactivación, cambio de estado, edición/alta/activación de tipos, temporadas y ajustes semanales, y rechazo de una cuenta sin permiso.
- El ensayo visual intercepta la API. No crea habitaciones, tarifas ni reservas en SQL.

Comandos desde la raíz del repositorio:

```powershell
npm.cmd --prefix SistemaHotelero.Web test -- --watch=false
npm.cmd --prefix SistemaHotelero.Web run build
node Herramientas/ProbarInventarioVisual.cjs
```

El ensayo visual requiere la web en http://127.0.0.1:64861 (npm start -- --port 64861 desde SistemaHotelero.Web).
HOTEL_WEB_URL permite cambiar el puerto, limitado a localhost/127.0.0.1.

## Comprobación pendiente del entorno

La validación de extremo a extremo contra SQL con el backend actualizado sigue pendiente por el bloqueo
Windows Application Control descrito en Integracion-front-api.md. No se modificó esa política ni se presenta
la API controlada como una prueba SQL. La compilación no demuestra por sí sola el funcionamiento de las consultas nuevas.
No se requiere repetir scaffold ni ejecutar una migración por este bloque.
