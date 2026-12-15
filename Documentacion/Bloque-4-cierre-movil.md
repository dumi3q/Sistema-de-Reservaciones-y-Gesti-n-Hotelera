# Bloque 4: notificaciones y cierre móvil

Implementación del 13 de diciembre y cierre documental del 14 de diciembre de 2026.
Las bandejas reales ya no usan HotelMobileService.notices ni StaffOperationsService.visibleNotices.

## Funciones terminadas

- El huésped consulta actualizaciones de sus reservas, pedidos y solicitudes.
- El personal con PEDIDOS.GESTIONAR consulta comandas; con SOLICITUDES.ATENDER consulta solicitudes asignadas a su usuario.
- La API comprueba usuario activo, bloqueo temporal, roles activos, permisos y propiedad. La identidad siempre procede del JWT.
- Cada bandeja contiene hasta 100 actualizaciones recientes, ordenadas por historial real. No es un historial exhaustivo.
- Las claves combinan categoría, identificador, RowVersion y último historial. Un cambio nuevo vuelve a aparecer sin leer.
- Las marcas de lectura son personales y persistentes en SQL. Se comprueban todas las claves antes de guardar en una transacción serializable.
- Las lecturas repetidas son idempotentes. Marcar avisos no modifica reservas, pagos, pedidos o solicitudes.
- Los enlaces de detalle son rutas internas conocidas; cada detalle vuelve a autorizar la consulta.
- Abrir un detalle no afirma que se guardó una marca de lectura. El usuario la confirma mediante los botones de lectura.

## Organización

NotificacionController delega en INotificacionLN/NotificacionLN y después en INotificacionRepositorio/NotificacionRepositorio.
NotificacionDto y LecturaNotificacion pertenecen al dominio. HotelContext.Personalizado configura la tabla manualmente.
ContratosFrontend/notificaciones.models.ts define el contrato compartido y los destinos internos permitidos.
NotificacionesService separa las lecturas reales de los servicios de muestra y limpia la bandeja al cambiar de cuenta.
NoticesViewComponent reutiliza componentes Ionic entre notificaciones propias y avisos del trabajo.
Los componentes conservan sus carpetas, comentarios explicativos y formato de código.

## SQL

Base de Datos/LecturasNotificaciones.sql crea dbo.LecturasNotificaciones con clave UsuarioId/Clave y FK a Usuarios.
Es un cambio aditivo e idempotente. Se aplicó sobre HotelDB local y se volvió a verificar que la tabla existe al retomar el trabajo.
No hace falta repetir scaffold para este cambio: el modelo está configurado en la parte manual de HotelContext.
Si después se regenera todo el modelo, debe mantenerse una sola entidad y configuración para esta tabla.
En los otros equipos y al publicar hay que ejecutar el script sobre la base que usa la API antes de abrir las bandejas.

## Usabilidad móvil

- Skeletons, refresco manual y por gesto, filtro Todos/Sin leer y marcas individuales o de toda la bandeja consultada.
- ionViewWillEnter refresca las páginas aunque Ionic las conserve en memoria.
- Una respuesta incierta impide repetir escrituras hasta consultar de nuevo.
- Se descartan respuestas de otra identidad y se retiran los avisos al entrar a la demostración.
- Inicio y perfil dejaron de mostrar contadores ficticios. Antes de consultar indican Consultar avisos; después muestran el dato de la última consulta.
- Avisos del trabajo se abre desde Mi cuenta. Agenda de meseros e Historial de camaristas conservan sus pestañas.
- Inicio usa el contador del carrito real y no etiqueta una sesión real como demostración.
- La ayuda describe reservas, pagos, solicitudes y trabajo conectados, y deja de prometer comportamiento de muestra en operaciones reales.

## Comprobaciones completadas

- Backend compilado sin errores ni advertencias.
- Compilación móvil, lint, comprobación de tipos E2E y formato correctos.
- 65 pruebas unitarias móviles aprobadas.
- 9 recorridos de navegador aprobados con API controlada: 2 de notificaciones, 2 de servicios, 3 de carrito y 2 de restaurante.
- Pruebas de escritura única, pérdida de respuesta, cambio de identidad, exclusión de la demostración y destinos internos seguros.
- Los recorridos verifican la bandeja del huésped y del trabajador, la lectura, el refresco y la persistencia simulada del contrato.
- APK debug actualizado generado correctamente: SistemaHotelero.Movil/android/app/build/outputs/apk/debug/app-debug.apk.

Comandos desde la raíz del repositorio:

```powershell
npm.cmd --prefix SistemaHotelero.Movil run lint
npm.cmd --prefix SistemaHotelero.Movil run test:unit
npm.cmd --prefix SistemaHotelero.Movil run test:e2e -- e2e/notificaciones.spec.ts e2e/servicios.spec.ts e2e/carrito.spec.ts e2e/restaurante.spec.ts
```

## Pendientes de los siguientes bloques

Crear la tabla no demuestra el funcionamiento completo de consultas, autorización y escrituras de los endpoints nuevos.
La prueba integral con la API actualizada contra SQL, incluida la persistencia entre dispositivos y solicitudes/camaristas, sigue pendiente.
Antes del corte se había encontrado un bloqueo de Windows Application Control al ejecutar la API compilada; no se modificó esa política.
También falta probar en teléfono físico y configurar la URL HTTPS publicada.
Los avisos de este bloque son internos y se actualizan al abrir o refrescar. No se declara implementada la entrega push en segundo plano.
Firebase/push y las credenciales de publicación requieren su configuración externa en el bloque de publicación.
