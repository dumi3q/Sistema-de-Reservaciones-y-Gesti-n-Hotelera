# Auditoría inicial contra el PDF y plan de cierre por bloques

Fecha: 15 de diciembre de 2026. Fuente: Segundo Proyecto Programación V.pdf, páginas 2–12.

## Criterio de evidencia

Una pantalla existente no demuestra cumplimiento de su caso de uso. Una prueba de desarrollo no demuestra que la función esté publicada. Los estados de esta revisión son: comprobado mediante ensayo identificado, implementado pendiente de comprobar en publicación, pendiente conocido y aclaración docente. No se asigna nota ni porcentaje sin completar la matriz.

## Bloques y criterios de cierre

| Bloque | Alcance | Cierre verificable | Publicación |
|---|---|---|---|
| 1 | Inventario de requisitos y evidencia publicada | Matriz y lista de pendientes reales | Documentación, sin cambiar API |
| 2 | Reportes, exportación, interfaz y accesibilidad | Consultas autorizadas, filtros, impresión/archivo PDF o Excel y revisión responsive | Firebase y APK cuando corresponda |
| 3 | Restaurante, room service, mesas y permisos | Flujo de pedido y cargo único, cancelación según estado, acceso entre clientes rechazado | Cambios de API requieren autorización de Windows |
| 4 | Correo verificado, autenticación y facturación | Verificación operativa, sesiones y propiedad; aclarar pago frente a anulación de factura | Actualización del backend actualmente bloqueada |
| 5 | Arquitectura, BD, documentación y entrega | Documentación, DER, colección de API, scripts reproducibles y guion de demostración | Repositorio y paquete final |

La división facilita detectar regresiones funcionales y revisar cambios. No se utilizarán variaciones de compilación para evadir Smart App Control. El bloqueo observado es del ensamblado antes de ejecutar sus funciones y no identifica un módulo responsable.

## Matriz inicial de requisitos

| Área / páginas | Exigencia del PDF | Evidencia y estado |
|---|---|---|
| Habitaciones / 2 | CRUD y desactivación de habitaciones y tipos; cinco clasificaciones | Pantallas y servicios existentes; comprobar cada operación y clasificación contra catálogo publicado |
| Habitaciones / 2 | Piso, capacidad, tarifas, amenidades y fotografías | Selector publicado y galería fotográfica de referencia comprobados; edición integral pendiente de repasar |
| Habitaciones / 2 | Estados y bitácora con actor | Flujo de estadía actualiza ocupación/limpieza; demás transiciones y bitácora requieren prueba específica |
| Clientes / 2–3 | Documento, contacto, nacionalidad, preferencias, fecha de nacimiento y unicidad | Formularios y validaciones implementados; repetir casos fronterizos contra versión publicada |
| Clientes / 3 | Perfil y recursos propios | Pruebas previas de propiedad; extender revisión a web/móvil actuales |
| Reservas / 3 | Código, titular, huéspedes, fechas, cálculo y anticipo | Ensayo IIS de recepción completado, reserva 53 |
| Reservas / 3 | Modificación, cancelación e historial | Ensayos previos; repetir escenarios permitidos y prohibidos sin enviar correo a terceros |
| Concurrencia / 3 | No confirmar dos veces la misma habitación en fechas incompatibles | Ensayo previo de solicitudes simultáneas; no extrapolar a todas las combinaciones |
| Correo / 3 | Correo con la reservación | SMTP en IIS aceptó aviso 87, confirmación de reserva 53 |
| Estadías / 3–4 | Check-in, check-out, usuario/hora, saldo cero y estados atómicos | Ensayo IIS de reserva 53: comprobado |
| Accesos / 4 | Tarjeta o código digital | Códigos de acceso comprobados en ensayo; no se imprimen ni se guardan en reportes |
| Tarifas / 4 | Temporadas, fines de semana, huéspedes adicionales, descuentos e impuestos | Implementación existente; matriz numérica completa pendiente de contrastar |
| Pagos / 4 | Efectivo, tarjeta y transferencia registrados, abonos, referencia y fecha | Flujo de caja comprobado; probar los tres métodos y reversos en versión publicada |
| Facturas / 4 | Detalle y conservación de historial | Factura FAC-00000016 emitida sin duplicación en ensayo IIS |
| Correo / 4 | Texto literal: correo con cancelación de la factura | Aclaración docente: pago frente a anulación. Aviso de factura disponible comprobado; no demuestra notificación de anulación |
| Restaurante / 4 | Menú, categorías, precios, imágenes y disponibilidad | Pantallas/servicios existentes; verificar operaciones autorizadas |
| Pedidos / 4 | Room service, reserva de mesa y piscina | Implementado; completar evidencia por modalidad |
| Pedidos / 4 | Estado activo de estadía para cargo; precio y descuento en servidor | Ensayos previos; repetir flujo publicado con cargo único |
| Pedidos / 4 | Cancelar solo pendiente/confirmado y bloquear cambios en preparación | Regla implementada; comprobar roles y transición real |
| Reportes / 4 | Ocupación, reservas, ingresos, saldos, ventas, platillos y tiempos | Consultas y pantallas existentes; comprobar exactitud y cobertura de cada indicador |
| Exportación / 4 | PDF o Excel según autorización | Existe CSV y botón de impresión con CSS print. CSV solo no basta; comprobar y documentar salida PDF o agregar exportación real |
| JWT / 5–6 | Hash, JWT corto, claims, rotación/revocación de refresh y HTTPS | Pruebas previas de acceso/renovación; comprobar versión pública y coherencia de roles |
| Correo / 5 | Claim email descrito como correo verificado | Pendiente conocido: OTP implementado localmente, no publicado. El PDF no exige específicamente OTP de seis dígitos |
| Roles / 5–6 | Administrador, recepción, restaurante, cajero, huésped y supervisor | No equiparar cuatro cuentas de ensayo con cobertura completa; revisar roles/permisos mínimos y ajustes del supervisor |
| Autorización / 6 | Permiso, propiedad y estado en servidor, 401/403 y auditoría | Implementación y ensayos previos; no basta ocultar botones |
| Frontend / 6,9–10 | Guards, interceptor, formularios, errores, paginación y accesibilidad | Web/móvil existentes; ejecutar recorrido por rol y tamaño de pantalla |
| Móvil / 9 | Recuperación de sesión, catálogo, reserva propia, pagos, pedidos, perfil y avisos | APK generada y compilaciones correctas; revisión integral de funciones publicadas pendiente |
| Móvil / 6,9 | Almacenamiento seguro y conectividad | Adaptador Android Keystore existente; verificar dispositivo y recuperación de red |
| Arquitectura / 2,12 | Separación estricta, dependencia hacia el centro y responsabilidades | Riesgo a revisar: varios controladores usan DbContext directamente y contienen lógica; no declarar Clean Architecture estricta solo por tener carpetas/proyectos |
| BD / 7–9,12 | Claves, índices, restricciones, normalización, transacciones y RowVersion | Scripts/modelos existentes; revisar DER actualizado y reproducibilidad |
| EF / 12 | La rúbrica menciona migraciones EF Core | Proyecto usa scaffold/DB-first; no se localizaron migraciones en AccesoDatos en esta revisión. Aclarar aceptación o preparar estrategia compatible |
| Documentación / 10–12 | OpenAPI, manuales, DER y diagramas, colección Postman/Bruno | Hay documentación por bloques. No se localizaron colecciones Postman/Bruno ni archivos drawio mediante la búsqueda inicial; pueden existir en otro formato o fuera del repo |
| Entrega / 11 | Historial Git, datos semilla por rol, video 15 minutos con integrantes y defensa | Revisión humana y cotejo de entregables pendientes |

## Rúbrica: no confundir con un porcentaje estimado

Arquitectura: 15 puntos. Seguridad: 18. BD/EF/LINQ: 17. Frontend: 20. Calidad, documentación, presentación y preguntas: 30. Las fotografías ayudan a la presentación, pero no sustituyen reglas de negocio ni entregables.

## Restricciones de las siguientes pruebas

SMTP ya está activo. No ejecutar los antiguos ensayos que generan correos para direcciones ajenas o ficticias sin adaptar sus destinatarios o aislar sus avisos. Las consultas de auditoría deben ser de solo lectura salvo casos identificados, recuperables y dirigidos únicamente a la cuenta autorizada. No sustituir la API sana por un paquete bloqueado.

## Evidencia publicada del bloque 1
El 15/12/2026 se ejecutó ProbarIntegracionWeb.cjs contra Firebase y la API pública reales: 14 pantallas aprobadas y acceso administrativo del huésped bloqueado. Incluye dashboard, habitaciones, tarifas, menú, reservas, clientes, restaurante, reportes, auditoría, accesos, configuración, solicitudes y consultas propias. El ensayo fue de lectura: no demuestra altas, ediciones, cálculos completos ni cobertura de todos los roles. La exportación dispone de CSV e impresión; su salida PDF sigue pendiente de comprobar formalmente.

