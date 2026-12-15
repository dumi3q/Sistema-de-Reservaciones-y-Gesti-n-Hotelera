# Bloque 3: dashboard, reportes y auditoría

Implementado el 13 de diciembre de 2026. Estas tres pantallas dejaron de usar DashboardDemoService, HotelDemoService, CajaDemoService y AuditoriaDemoService.

## Dashboard

- Panel/Resumen obtiene el inventario actual y una agenda acotada a 62 días, mediante PanelController -> IPanelLN/PanelLN -> IPanelRepositorio/PanelRepositorio -> HotelContext.
- El calendario consulta seis semanas. Seleccionar otro día cambia los movimientos, no inventa ocupación histórica.
- El resumen muestra habitaciones por estado, huéspedes de estadías activas y disponibilidad actual por edificio, sin cantidades fijas de habitaciones.
- Una estadía activa prevalece para clasificar una habitación ocupada. Una habitación disponible con bloqueo vigente o noche reservada hoy se clasifica respectivamente como bloqueada o reservada.
- El porcentaje del panel es habitaciones ocupadas sobre inventario total; no equivale al porcentaje de noches del reporte de ocupación.
- La agenda incluye reservas confirmadas, en curso y finalizadas, por habitación y fecha programada. Muestra el registro real si existe; no inventa una hora de llegada.
- La consulta usa transacción serializable. El panel con nombres de clientes requiere ESTADIAS.GESTIONAR.
- Para personal sin ese permiso, el inicio tras login sin destino específico lleva al perfil. Las rutas siguen protegidas por el permiso correspondiente.

## Reportes

La interfaz usa [desde incluido, hasta excluido), hasta 366 días. InformacionApiService conserva ese contrato para Reporte/Ocupacion y Reporte/Reservaciones,
y convierte hasta al último día incluido para Reportes/Financiero y Reportes/Restaurante. Las fechas se interpretan como fechas civiles de Costa Rica.

- Ocupación: noches vendibles/ocupadas/bloqueadas, detalle diario y agrupaciones por edificio/tipo. Usa las reservas efectivas y los bloqueos del reporte existente.
- El reporte existente toma inventario actual salvo fuera de servicio; no reconstruye inventario ni estados operativos históricos. La pantalla explica esta limitación.
- Reservaciones: entradas dentro del rango, estados, cancelaciones, ingresos de hospedaje, noches, promedio de tarifa y estancia, y agrupación por tipo.
- Ingresos de hospedaje no se presentan como dinero cobrado.
- Finanzas: cobros, devoluciones, neto y facturación; detalle por día y método de pago. Las devoluciones usan su propia fecha, aunque el pago original sea anterior al período.
- Restaurante: pedidos creados dentro del rango, cantidades/importes por estado e importe entregado; no se presenta el importe entregado como cobro recibido.
- Edificio y tipo filtran solo hospedaje. Finanzas y restaurante son totales del hotel, y lo indican expresamente.
- Reportes de hospedaje requieren REPORTES.VER; finanzas y restaurante mantienen la restricción de administrador de sus controladores.
- Exportación CSV del resultado aplicado y vista de impresión sin navegación. Los campos de texto se escapan y neutralizan contra fórmulas de hojas de cálculo.
- Los filtros aplicados se muestran aparte del formulario. Cambiar el formulario sin consultar no altera silenciosamente el contenido que se exporta.
- Una consulta fallida retira las cifras anteriores y deshabilita exportación e impresión.

## Auditoría

- Listado de solo lectura, reservado al administrador, con paginación de servidor.
- Filtros por fechas, búsqueda de usuario/operación, entidad, acción y resultado, aplicados antes del conteo y paginación.
- Orden estable por fecha e ID descendentes. Entidades y acciones provienen del catálogo existente en la bitácora.
- Las páginas siguientes conservan los filtros aplicados, aunque el administrador haya empezado a escribir otra búsqueda.
- El detalle adicional se muestra como texto escapado, sin HTML interpretado. No se expone la IP en el listado.
- Exportar página CSV descarga solo los eventos de esa página y omite DatosNoSensibles; no se presenta como una exportación completa de toda la bitácora.
- El backend identifica las fechas datetime2 como UTC al serializarlas. La web muestra hora de Costa Rica; el CSV identifica la columna como UTC.
- La bitácora contiene las operaciones que el backend registra. Este bloque no agrega registro automático de todas las acciones de cada módulo.

## Organización y comprobaciones

ContratosFrontend/informacion.models.ts contiene contratos y utilidades puras para fechas y CSV.
InformacionApiService adapta contratos; InformacionStateService se proporciona por pantalla y descarta respuestas tardías, de otra identidad o de filtros invalidados.
Los componentes conservan carpetas y archivos separados, comentarios en español y formato consistente. No se cambió el esquema SQL ni se requiere scaffold.

Verificado:

- API compilada sin errores ni advertencias.
- Web compilada correctamente; permanecen advertencias previas de tamaño CSS de otras pantallas.
- 103 pruebas web aprobadas, con casos reales de contrato en lugar de los tests del dashboard de muestra.
- Pruebas de calendario, rango de fechas, día de Costa Rica, formatos CSV, concurrencia, identidad y adaptación de extremos inclusivos/exclusivos.
- Herramientas/ProbarInformacionVisual.cjs verifica panel/agenda, cuatro informes, filtros, CSV descargado y seguro, estilos de impresión, recuperación de errores,
  auditoría paginada, persistencia de filtros y rechazo del acceso a auditoría/finanzas para personal de reportes.

```powershell
npm.cmd --prefix SistemaHotelero.Web test -- --watch=false
npm.cmd --prefix SistemaHotelero.Web run build
node Herramientas/ProbarInformacionVisual.cjs
```

El recorrido visual requiere la web local en http://127.0.0.1:64861 y usa API interceptada. No crea reservas, pagos ni eventos SQL.
HOTEL_WEB_URL permite otro puerto de localhost/127.0.0.1.

## Pendiente del entorno

Sigue pendiente verificar consultas y agregados contra SQL con la API actualizada por el bloqueo de Windows Application Control descrito en Integracion-front-api.md.
No se modificó esa política y no se presenta la compilación o las pruebas de API interceptada como validación SQL.
Los bloques de notificaciones móviles, verificación integral y publicación continúan pendientes.
