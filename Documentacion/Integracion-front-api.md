# Integración del frontend y la API

## Estado de la integración

La web y la app móvil ya usan la API para iniciar sesión, registrar huéspedes, consultar y actualizar el perfil propio, renovar tokens y cerrar sesión. Recuperar y restablecer contraseña usan los endpoints reales; el envío de códigos depende de configurar SMTP.

El catálogo público, la disponibilidad, la cotización, la creación de reservas pendientes de pago, su listado, detalle y cancelación ya usan SQL Server en el recorrido del huésped web y móvil. Los edificios y pisos se leen del catálogo.

Recepción administrativa, fichas de cliente, altas y modificaciones de reservas, check-in y check-out ya usan la API. La carta pública, el carrito y los pedidos a habitación de la web y las colas del personal ya usan la API. El mapa, las reservas de mesas, las comandas del personal y la administración de platillos también usan SQL y la API. El recorrido móvil del mesero ya consulta mesas y agenda y permite crear, preparar y entregar pedidos mediante la API. El menú, carrito, envío, edición, cancelación e historial propio del huésped móvil también usan la API. Reportes, dashboard, notificaciones, solicitudes y tareas de camaristas conservan apartados de demostración. Iniciar sesión no convierte esas operaciones en operaciones reales. Caja registra pagos recibidos; al cubrir el anticipo confirma la reserva dentro de la misma transacción. Crear una reserva no realiza un cobro bancario.

## Organización

- ContratosFrontend: contratos de identidad y errores compartidos, sin dependencias de Angular.
- src/app/core/api en cada aplicación: configuración, transporte y cabecera de autorización.
- src/app/core/auth: identidad, renovación y almacenamiento específico de plataforma.
- Los componentes llaman a los servicios; no construyen tokens ni consultan la base de datos.
- El perfil del backend sigue AuthController → IPerfilLN / PerfilLN → IPerfilRepositorio / PerfilRepositorio → HotelContext.
- El catálogo sigue DisponibilidadController → CatalogoHospedajeLN → CatalogoHospedajeRepositorio. No devuelve ocupantes ni bloqueos.
- HotelContext.Personalizado.cs conserva el mapeo del trigger TR_Reservaciones_Amenidades y desactiva OUTPUT directo solo para esa tabla.
- El servidor toma el identificador del token; los formularios no pueden cambiar roles ni editar otra cuenta.
- La web conserva la sesión en sessionStorage. La vista previa móvil la conserva en memoria y Android la cifra con una clave de Android Keystore.

## Preparación local

La base HotelDB debe existir. Desde la raíz:

    dotnet run --project Herramientas/PrepararEntornoLocal/PrepararEntornoLocal.csproj -- --usuarios-prueba

La herramienta usa localhost\SQLEXPRESS01 y autenticación de Windows. Se puede indicar otra instancia local con --servidor.
Guarda la conexión y una clave JWT aleatoria en User Secrets de la API; no las añade al repositorio. No reemplaza la contraseña de una cuenta de prueba que ya existe.

Crea cuatro usuarios: hotel.local.admin, hotel.local.huesped, hotel.local.mesero y hotel.local.camarista.
Las contraseñas aleatorias quedan en %USERPROFILE%\Documents\Codex\HotelHub-local\cuentas-prueba.json, fuera del repositorio.
Añade los permisos operativos que falten y vincula los permisos de mesero y camarista a los roles locales Restaurante y Servicios. Ejecutar únicamente en la base de desarrollo.

## Ejecución

Inicia SistemaHotelero.API con el perfil HTTPS de Visual Studio, o ejecuta:

    dotnet run --project SistemaHotelero.API/SistemaHotelero.API.csproj --launch-profile https

La API de desarrollo usa https://localhost:7248. En otra terminal, dentro de cada frontend:

    npm start

Para ejecutar ambos simultáneamente usa puertos diferentes, por ejemplo npm start -- --port 64861 y npm start -- --port 64862.
Los proxies de desarrollo reenvían /api al backend local. La opción secure: false se limita al certificado de desarrollo del proxy.

## Android y publicación

Antes de distribuir un APK, configura nativeApiUrl en environment.prod.ts con la dirección HTTPS publicada. Actualmente se deja vacía para impedir usar accidentalmente el servidor de otra computadora.

En desarrollo, environment.ts apunta al host del emulador Android https://10.0.2.2:7248/api. Esa dirección requiere que el emulador confíe en un certificado válido para el host y que la API escuche en una interfaz accesible. No funciona automáticamente en un teléfono físico.

En publicación web configura IIS para dirigir /api al backend, o cambia el proveedor API_BASE_URL por su URL HTTPS y configura los orígenes permitidos del servidor. No copies User Secrets ni credenciales al frontend.

## Validación realizada

- Compilación de la API, web, móvil y APK Android.
- Pruebas unitarias de ambos frontends, incluidas renovación simultánea, sesión rechazada y cierre durante renovación.
- Acceso, perfil y cierre de sesión contra SQL Server con cuentas locales.
- Comprobación de 401 sin sesión, 403 para un huésped que intenta listar clientes y revocación tras salir.
- Acceso y guardado de perfil en navegador para web y móvil.

La entrega de correo y el acceso desde un dispositivo físico todavía requieren la configuración del entorno correspondiente.

## Pruebas reproducibles

En la carpeta móvil, npm run test:unit ejecuta las pruebas unitarias. npm run lint revisa código, tipos de las pruebas y formato.
Con la API iniciada y las cuentas locales preparadas, npm run test:e2e comprueba los destinos de huésped, mesero y camarista en Edge.
HOTEL_TEST_ACCOUNTS permite indicar otro archivo privado de cuentas; cuando no hay credenciales locales las pruebas de navegador se omiten explícitamente.

Las pruebas de hospedaje crean una reserva real con observaciones de prueba en la cuenta local y cancelan únicamente el identificador devuelto por esa creación. Si una ejecución se interrumpe antes de cancelar, la reserva queda pendiente hasta su plazo de vencimiento; revisa esa cuenta de prueba antes de volver a ejecutar.

## Verificación de hospedaje

El recorrido de huésped se comprobó en navegador para web y móvil: catálogo, búsqueda, cotización, creación pendiente y cancelación. También se comprobó que otro huésped recibe 403 al pedir una reserva ajena.

La prueba detectó el error SQL de OUTPUT contra la tabla Reservaciones con trigger activo. Se corrigió en HotelContext.Personalizado.cs; no se modificó ni eliminó el trigger. Las reservas de prueba creadas durante la verificación quedaron canceladas.

El selector conserva la habitación y las fechas al solicitar login. En Ionic se recupera la selección en ionViewWillEnter y se refrescan las consultas al volver a páginas conservadas en memoria.

## Pagos, anticipos y facturas

Caja web consulta cuentas, registra efectivo recibido, transferencias verificadas o pagos realizados en terminal, y muestra comprobantes. Solo administración puede registrar pagos o emitir facturas. Se conserva la clave de idempotencia al reintentar el mismo registro.

CuentaController delega la confirmación en IConfirmacionAnticipoLN / ConfirmacionAnticipoLN y en IConfirmacionAnticipoRepositorio / ConfirmacionAnticipoRepositorio. El pago, estado de reserva, historial, aviso y auditoría comparten la transacción de caja. Las reservas canceladas, finalizadas o vencidas no admiten pagos nuevos.

Web y móvil consultan pagos propios, saldo contable, anticipo, comprobantes y facturas reales. AccountPaymentsFacade separa el estado de cada página y descarta respuestas de cuentas anteriores. Un anticipo anterior al check-in puede dejar saldo contable a favor; el presupuesto de hospedaje pendiente se presenta por separado.

La factura requiere cuenta saldada, cargos, check-out y datos del cliente completos. Su emisión y consulta usan los endpoints existentes. El comprobante del anticipo es distinto de la factura. La emisión fiscal electrónica y una pasarela de cobro bancario no están integradas. No se capturan PAN completo ni CVV.

Validación adicional: pagos parciales, confirmación al completar el anticipo, reintento sin duplicar, 403 al huésped que intenta registrar pagos, comprobantes propios y bloqueo de factura prematura. Se probaron caja web y la consulta del huésped en web y móvil.

Las pruebas automatizadas de pagos revierten únicamente los identificadores creados por su propia ejecución y cancelan su reserva identificada por un marcador exclusivo. En la verificación manual también se reversaron los movimientos de prueba y se dejaron sus cuentas en saldo cero.

## Recepción

Las páginas Reservaciones, Clientes y huéspedes, Nueva/Editar reservación y Estadías usan RecepcionApiService. RecepcionOperationsFacade mantiene el estado de cada página y coordina confirmaciones explícitas, errores y actualización del listado. Los códigos de acceso se muestran enmascarados tras el check-in, pueden revelarse por el trabajador y se retiran al cerrar el aviso; no se guardan en almacenamiento del navegador.

Los clientes se crean como fichas, sin generar usuarios o contraseñas. El catálogo de documentos se consulta en Cliente/TiposDocumento. La desactivación lógica rechaza clientes con reservas pendientes, confirmadas o en curso.

Reservacion/CotizarModificacion verifica el acceso a la reserva y excluye únicamente sus propias noches durante una consulta sin escrituras. La edición conserva los huéspedes registrados en las habitaciones. Listar reservas ahora consulta pagos y cargos en lote para devolver saldos reales y nombres de tipo de habitación.

Las rutas de recepción exigen sus permisos además de la comprobación del backend. El check-in requiere reserva confirmada, fecha vigente y habitaciones listas. El check-out revisa deuda, posibles recargos y saldo a favor, revoca accesos y deja habitaciones en limpieza. Un error de red obliga a consultar el estado antes de repetir una operación.

### Comprobaciones reproducibles

Con Angular web ejecutándose en el puerto 64861 y las dependencias móviles instaladas:

    node Herramientas/ProbarRecepcionVisual.cjs

Esta comprobación intercepta las llamadas a la API y prueba exclusivamente la interfaz con respuestas controladas: catálogo de documentos, alta, edición, acompañantes, diálogo, códigos enmascarados y bloqueo por deuda. No escribe en SQL Server.

Con Python 3, la API local iniciada, HotelDB de desarrollo y las cuentas locales preparadas:

    python Herramientas/ProbarRecepcionBackend.py

Esta prueba sí escribe datos marcados con PRUEBA-RECEPCION: crea su propia ficha y reserva, prueba cotización de edición sin autocruce, rechazo de operaciones no autorizadas, anticipo, ingreso, saldo, salida y factura interna. Al finalizar deja esa ficha inactiva, la reserva finalizada y saldada, ninguna estadía activa y restaura únicamente su habitación al estado inicial. La factura interna y el historial de prueba se conservan. Los identificadores quedan fuera del repositorio en Documents/Codex/HotelHub-local/prueba-recepcion-actual.json. No se imprimen ni guardan los códigos de acceso.


## Colas de restaurante y servicio a habitación

Las rutas web `/explorar/restaurante/pedidos` (modalidad 2, mesas) y
`/explorar/restaurante/habitaciones` (modalidad 1) usan `ColaPedidos`, con archivos
HTML, TypeScript y CSS separados. Requieren `PEDIDOS.GESTIONAR`; la API vuelve a
verificar permisos. Los pedidos de modalidad 3 todavía no tienen una cola propia.

`RestauranteApiService` usa los contratos compartidos de `ContratosFrontend/restaurante.models.ts`.
La paginación y los filtros de modalidad/estado se ejecutan en SQL, antes de obtener
el bloque de veinte pedidos. El detalle incluye instrucciones, líneas e historial.
La consulta sigue limitada al propietario y al personal autorizado.

Cada avance se prepara y se confirma por separado. La entrega advierte que genera
un cargo; la transición y el cargo se guardan mediante la transacción existente del
servidor. El parámetro opcional `estadoEsperado` evita avanzar usando una ficha
que otro trabajador ya modificó. Los clientes anteriores pueden omitirlo.
La cancelación exige motivo y solo se ofrece antes de preparación. Ante conflicto,
error de servidor o respuesta perdida, la interfaz exige actualizar y volver a
seleccionar el pedido; no repite una escritura automáticamente.

Verificación: `node Herramientas/ProbarPedidosVisual.cjs` usa Edge con todas las
llamadas API interceptadas, sin SQL. Comprueba separación, detalle, confirmación,
entrega y bloqueo por estado desactualizado. También hay pruebas unitarias de la
cola. La primera revisión solo consultó una base sin pedidos. La verificación posterior del carrito, descrita debajo, sí completó entregas y cargos reales de ensayo.

La integración posterior del salón y del catálogo, descrita más abajo, reemplaza el mapa, las reservas y las comandas de demostración de la web. La sección de meseros móvil ya está conectada; el menú y carrito del huésped móvil también están conectados, como se describe en su sección posterior.

## Carta, carrito y pedidos propios a habitación

`/visitar/restaurante` y `/visitar/servicio-habitacion` consultan la carta pública
`GET Platillo/Listar`, con categorías reales y disponibilidad. Solo esa lectura es
anónima; las modificaciones del catálogo siguen exigiendo administrador.
`/visitar/mis-pedidos` exige sesión. El contador del menú lateral, el acceso fijo al
carrito y el formulario comparten `RoomOrderCartService`.

El borrador vive en memoria y se conserva al iniciar sesión desde una selección
anónima. Salir o cambiar de cuenta lo elimina; una respuesta tardía de esa cuenta
no puede reponer datos o mensajes. Recargar toda la página elimina el borrador.
Las cantidades están limitadas a 99 por platillo. Las líneas agotadas se conservan
visibles para poder quitarlas. Las notas por platillo y del pedido se envían al servidor.

- `GET PedidoRestaurante/MisEstadias` deriva el usuario de la sesión y devuelve
  solo habitaciones del titular con check-in activo y cuenta abierta. No devuelve accesos.
- `POST PedidoRestaurante/Cotizar` no escribe. La variante `?pedidoId=...` cotiza
  una edición autorizada y conserva recargos originales. Se muestra subtotal,
  impuestos y total antes de confirmar. Un cambio de cantidades, notas, destino o
  precios del catálogo invalida la cotización en Angular.
- Crear y editar vuelven a calcular precios en el servidor. El campo opcional
  `totalEsperado` rechaza cambios de importe con 409; no permite fijar un precio.
  La validación decimal usa cultura invariante, independientemente de Windows.
- El historial usa `Listar?modalidad=1&propios=true`: incluso un administrador que
  visite esa pantalla consulta pedidos propios. Las colas de trabajo conservan su
  acceso operativo. El detalle propio incluye líneas, instrucciones e historial.
- Editar y cancelar se ofrecen antes de preparación. Cancelar exige motivo. Ante
  respuesta perdida o error 5xx no se repite la escritura: se bloquea el borrador y
  se pide revisar el historial antes de descartarlo y preparar otro.

La lógica nueva sigue `API -> IPedidoClienteLN / PedidoClienteLN ->
IPedidoClienteRepositorio / PedidoClienteRepositorio -> HotelContext`. Cotizar,
crear y editar comparten el cálculo de líneas; se retiró el cálculo duplicado del
controlador. No se modificó el esquema SQL ni se hizo otro scaffold.

Pruebas reproducibles:

```powershell
node Herramientas/ProbarCarritoVisual.cjs
python Herramientas/ProbarPedidosBackend.py
```

La primera usa API interceptada, sin SQL: carta anónima, acceso con carrito conservado,
cotización, envío único, edición, cancelación, respuesta perdida y bloqueo sin estadía.
La segunda requiere Python 3, cuentas locales de ensayo y una habitación disponible.
Solo acepta localhost. Crea una reserva y pedidos marcados, comprueba aislamiento,
precio desactualizado, edición, cancelación sin cargo, secuencia del mesero, entrega
con un solo cargo, salida saldada y factura que incluye el consumo. Completa de forma
temporal los datos de facturación de la cuenta local de ensayo y los restaura.
Finaliza la reserva y devuelve la habitación a disponible; conserva historial,
pagos ficticios y factura interna. Los identificadores quedan fuera del repositorio,
en `Documents/Codex/HotelHub-local/prueba-pedidos-actual.json`; no guarda credenciales
ni códigos de puerta. La prueba no procesa dinero mediante una pasarela bancaria.


Validación de esta etapa: 61 pruebas web y 29 pruebas móviles aprobadas; compilación
web y API correcta. La compilación web conserva los avisos de presupuesto CSS
existentes. Las reservas de ensayo terminaron saldadas y sin estadías activas; se
restauraron las habitaciones y la ficha temporal del huésped de prueba. Las facturas
y movimientos internos se conservaron para mantener la trazabilidad.


## Salón, reservas de mesa y comandas del personal

El mapa web `/explorar/restaurante`, la agenda `/explorar/restaurante/reservas` y
la comanda `/explorar/restaurante/comanda/:id` requieren `PEDIDOS.GESTIONAR`.
El controlador vuelve a verificar el usuario activo y el permiso en SQL. El mesero
no necesita acceso al directorio completo de clientes ni permisos de caja.

Las consultas nuevas siguen `ISalonRestauranteLN / SalonRestauranteLN ->
ISalonRestauranteRepositorio / SalonRestauranteRepositorio -> HotelContext`.
`GET Mesa/Disponibles` es público, consulta capacidad y solapamientos y devuelve
únicamente identificación, número, capacidad y ubicación. No revela clientes ni
horarios de reservas ajenas. La interfaz permite 60, 90 o 120 minutos; el servidor
admite intervalos futuros válidos de hasta doce horas. Crear una reserva vuelve a
comprobar la disponibilidad en una transacción serializable.

Los horarios del formulario se interpretan expresamente en Costa Rica (UTC-06),
aunque el dispositivo tenga otra zona horaria. La agenda consulta el día usando
sus límites UTC. El historial del cliente usa `propios=true`; el personal puede
consultar la agenda autorizada. La reserva inicial está en estado 1; llegada usa
2; cancelación, 3; finalización de visita, 4. Los estados 1 y 2 bloquean intervalos
solapados; una visita llegada se mantiene en el mapa hasta finalizarla, aunque
haya excedido su horario. Otra visita no puede registrar llegada a esa mesa aún abierta.

`GET Mesa/Mapa` calcula Libre, Reservada, Por tomar orden, En preparación,
Listo para servir, Atendida y Por cobrar. No persiste colores ni inventa ocupación.
Los saldos se leen en grupos y consideran pagos aplicados menos reversos. El
mapa muestra el momento de consulta y un botón de actualizar; no es una suscripción
en tiempo real. Sigue siendo un plano esquemático, no coordenadas físicas del edificio.

`PATCH ReservacionMesa/Servicio/:id` requiere el estado observado y una confirmación
explícita. Registrar llegada solo es válido durante el horario de una reserva activa.
Finalizar exige llegada registrada, pedidos entregados o cancelados y cuentas sin
saldo pendiente. La confirmación usa un diálogo nativo con foco y errores visibles,
sin pedir al trabajador buscar un botón al final de la agenda.

`POST PedidoRestaurante/CrearMesa/:reservacionId` acepta líneas, instrucciones y
total esperado. El servidor obtiene cliente y mesa de la visita y busca o abre su
cuenta de consumo dentro de la misma transacción que crea el pedido. El navegador
no envía IDs de cuenta ni cliente. La cuenta puede agrupar consumos abiertos del
mismo cliente; el cierre de visita exige saldar las cuentas asociadas. La preparación
y entrega continúan en la cola real, filtrada por `reservacionMesaId`. La cuenta
se carga al entregar, y caja sigue requiriendo sus propios permisos.

La prueba `python Herramientas/ProbarSalonBackend.py` crea una visita marcada en
localhost, espera su inicio unos segundos y verifica disponibilidad, solapamientos,
aislamiento, llegada, comanda del mesero, estados de cocina, rechazo del cierre por
pedidos o deuda, pago ficticio, factura de consumo y mesa libre. Finaliza la visita,
salda la cuenta y restaura los campos temporales del perfil de ensayo. Conserva los
movimientos internos y sus IDs en `Documents/Codex/HotelHub-local/prueba-salon-actual.json`.
No guarda tokens ni códigos de acceso en el artefacto.

`node Herramientas/ProbarSalonVisual.cjs` verifica ese recorrido en Edge con API
interceptada, sin SQL. Además se verificó la pantalla contra las ocho mesas reales
(4 restaurante, 2 piscina, 2 bar).

## Administración real de platillos

`/explorar/administracion/menu` requiere administrador en navegación y API. Usa las
categorías reales y sus IDs; crea o modifica el platillo mediante una única petición.
El campo opcional `disponible` permite guardar disponibilidad con nombre, categoría,
descripción, precio y minutos en el mismo INSERT o UPDATE, manteniendo compatibilidad
con clientes anteriores. Los pedidos ya guardados conservan sus precios originales.

Se validan cantidades numéricas, minutos enteros y precio de dos decimales. Ante
una respuesta perdida se bloquea el editor hasta actualizar y revisar el catálogo;
no se repite un alta automáticamente. Se conserva el aviso de guardado si falla
solo la lectura posterior. La gestión de categorías mediante formulario independiente
no se añadió en esta etapa; el selector consume las categorías existentes.

Se verificó creación y modificación desde la web real con un platillo marcado como
ensayo, conservado como no disponible. Su ID está fuera del repositorio en
`Documents/Codex/HotelHub-local/prueba-catalogo-actual.json`.

Validación de esta etapa: 71 pruebas web aprobadas, compilación API sin advertencias
ni errores, recorridos visuales de salón y regresión de pedidos. Quedan por conectar
el menú, carrito y servicio a habitación del huésped móvil, las tareas de camaristas y los demás módulos operativos que todavía dependen de demostración. No se cambió el esquema SQL.


## Operación real del mesero en Ionic

Las pantallas móviles de mesas, detalle de mesa, nueva comanda, cola de pedidos,
detalle de pedido y agenda usan `RestaurantApiService`. Comparten contratos con
la web, sin importar servicios Angular de la otra aplicación ni duplicar reglas
financieras. `RestaurantStateService` se provee por pantalla y descarta respuestas,
mensajes y datos de una cuenta anterior al salir o cambiar de identidad.

Las rutas requieren `restaurantGuard` y el permiso real `PEDIDOS.GESTIONAR`.
Elegir un rol de muestra no permite abrirlas. La API vuelve a autorizar cada llamada.
El mesero dispone de cuatro pestañas: Mesas, Comandas, Agenda y Mi cuenta. Se
conserva la transición del indicador verde. Los avisos ficticios del turno no se
usan como contador o fuente de ocupación de este recorrido.

Ionic refresca al entrar mediante `ionViewWillEnter`, porque conserva páginas en
su navegación. La consulta fallida no conserva mesas aparentemente libres. Se usan
skeletons de `ViewStateComponent`, errores legibles y controles de tamaño táctil.
Las colas consultan SQL por modalidad y estado antes de paginar veinte registros;
mesas y habitaciones se seleccionan por separado. La agenda convierte el día de
Costa Rica a límites UTC explícitos.

Registrar llegada, finalizar visita, avanzar cocina, entregar y cancelar requieren
confirmación mediante `AlertController`. Cancelar exige motivo. Las transiciones
envían el estado observado y el servidor valida la secuencia. La entrega advierte
el cargo que se registrará; el teléfono del mesero no registra pagos ni declara
saldada una cuenta. La finalización conserva los bloqueos por cocina pendiente o deuda.

La comanda conserva un borrador local de cantidades y notas, cotiza con impuestos
y exige un segundo toque explícito para enviar. No pide cliente ni cuenta: se
resuelven desde la visita. Cambiar el borrador invalida la cotización. Si el precio
cambió, se permite recotizar; una respuesta perdida o error 5xx bloquea el reenvío
hasta revisar los pedidos y descartar el borrador. Salir durante un envío no provoca
una navegación tardía inesperada al completarse.

Verificación de esta etapa:

- 44 pruebas unitarias aprobadas: concurrencia, permisos, aislamiento de sesión,
  cotización, confirmación de entrega y cancelación con motivo.
- 9 recorridos de navegador aprobados: 7 contra API local y 2 con respuestas
  interceptadas para probar el flujo del mesero y la respuesta perdida sin escribir SQL.
  La prueba `e2e/restaurante-lectura.spec.ts` consulta mapa, pedidos y agenda reales y
  comprueba que no se ejecuten escrituras operativas.
- Lint, tipos de E2E y formato comprobados. Compilación web móvil correcta.

Las pruebas de navegador se ejecutan a 390 × 844. Esto no sustituye una prueba en
un teléfono físico. Para el dispositivo sigue pendiente configurar la dirección
HTTPS publicada y verificar conectividad y certificado. Los cambios de esta etapa
no añaden endpoints ni cambian el esquema SQL.

Después de conectar meseros y el carrito del huésped, los pendientes móviles principales son solicitudes de servicio, camaristas y notificaciones. Sus pantallas todavía conservan servicios de muestra.


Android: se sincronizaron los recursos con Capacitor y se compiló el APK de
instalación de depuración en `SistemaHotelero.Movil/android/app/build/outputs/apk/debug/app-debug.apk`.
La primera compilación offline detectó dependencias de lint sin caché; se resolvieron
con las versiones declaradas en Gradle, sin cambiar dependencias. El APK no se probó
en un teléfono físico y la configuración de producción sigue sin URL de API hasta
publicar el backend.


## Pedidos propios del huésped móvil

Las pantallas `dining`, `cart` y `order-detail` usan la API; ya no consultan pedidos,
platillos o reservas de `HotelMobileService`. El menú separa Restaurante (consulta
de carta) de A la habitación (carrito), con categorías y disponibilidad de SQL.
La carta es pública. Enviar, consultar y modificar pedidos propios exige sesión
real mediante `guestOrdersGuard`; elegir un rol de muestra no habilita escrituras.

`GuestRoomCartService` comparte el borrador entre carta, carrito y detalle. Vive en
memoria y se conserva al iniciar sesión desde una selección anónima. Salir o cambiar
de cuenta elimina el borrador y descarta respuestas anteriores. El login permite
regresar únicamente a las rutas internas previstas, incluidas `/app/cart` y
`/app/orders/:id`; no se amplía a destinos externos arbitrarios.

El aviso de agregado, el footer y el contador de la pestaña Comer usan la misma
cantidad real. Los platillos agotados del borrador se mantienen visibles para poder
quitarlos. Las notas por platillo y las indicaciones generales se envían al servidor.
La selección de habitación usa `MisEstadias`, con check-in activo y cuenta abierta;
una reserva confirmada sin llegada no habilita pedidos.

El cliente primero cotiza y después confirma el total con impuestos. La revisión
aparece al inicio del carrito y la acción permanece en el footer. Cambiar cantidades,
notas, destino o precios invalida la cotización. Crear y editar envían `totalEsperado`
y el servidor recalcula; el teléfono no determina el importe cobrado. Los recargos
originales se conservan al cotizar una edición.

El historial usa `modalidad=1&propios=true` y pagina veinte pedidos. El detalle muestra
líneas, instrucciones e historial. El huésped no dispone de controles para avanzar
cocina o simular una entrega. Editar y cancelar se permiten antes de preparación;
la cancelación pide motivo y confirmación con el diálogo nativo de Ionic. Un pedido
ajeno sigue sujeto a la autorización del servidor.

Si se pierde la respuesta de un envío o cancelación, se bloquean las escrituras:
se solicita actualizar y revisar el historial antes de descartar el borrador. No
se repite automáticamente la solicitud. Si solo cambia el precio, se conserva la
selección y se exige cotizar otra vez. Crear o editar con éxito vacía el borrador,
aunque falle una lectura posterior del historial.

Verificación de esta etapa: 55 pruebas unitarias y 13 recorridos E2E. Ocho recorridos
usan API local; cinco interceptan contratos para comprobar de forma controlada
meseros, carritos, ausencia de check-in y respuestas perdidas. La prueba
`e2e/carrito-lectura.spec.ts` consulta carta, estadías e historial propios de SQL y
comprueba que no haya escrituras operativas. Lint, tipos y formato se verifican con
`npm run lint`. Los recorridos se prueban en navegador con tamaño de teléfono;
la URL HTTPS publicada y la prueba en un dispositivo físico siguen pendientes.

Pendientes principales de integración: solicitudes de servicio y camaristas en
móvil y web, notificaciones, dashboard, reportes, administración de habitaciones,
tarifas, usuarios y roles y configuración general. Las reservas de mesa del huésped
se gestionan actualmente desde la web; el menú móvil de restaurante muestra la carta.


La compilación final de esta etapa también sincronizó Capacitor y generó correctamente
el APK de depuración con la interfaz actualizada. Se mantiene pendiente la prueba en
un dispositivo físico y la configuración de la URL HTTPS de producción.


### Avance: solicitudes de servicio (13 de diciembre de 2026)

La página web de solicitudes dejó de usar `SolicitudesDemoService`. Consulta habitaciones y tipos reales,
crea solicitudes para estadías propias y permite a recepción crear trabajos, asignar personal autorizado,
cancelar con motivo y leer el historial. Incluye skeletons, mensajes de error, filtros y paginación de 20 filas.
Las escrituras no se repiten automáticamente si se pierde la respuesta; se exige actualizar la bandeja.

El backend incorpora catálogos mínimos de habitaciones propias/asignadas y personal elegible. El detalle
propio/asignado comprueba propiedad y devuelve 404 para solicitudes de otra persona. Las transiciones
aceptan `versionEsperada`, basada en RowVersion, y responden 409 si cambió la fila revisada por el usuario.
La asignación comprueba SOLICITUDES.ATENDER; no basta con que el usuario exista.

Completar una solicitud NO libera la habitación. `PATCH Solicitud/LiberarHabitacion/{id}` es una confirmación
separada de inspección para el trabajador asignado. Exige tarea de limpieza completada sin estadía asociada,
creada durante el ciclo de limpieza actual, habitación en limpieza, ausencia de estadías activas, bloqueos
vigentes y otros trabajos abiertos de limpieza/mantenimiento. La transacción serializable conserva ambos
historiales. No se agregan columnas ni se debe repetir el scaffold para este cambio.

Se prepararon contratos compartidos y `SolicitudesApiService` en web y móvil. **Las pantallas móviles de
solicitudes y camaristas todavía no usan este adaptador** y continúan pendientes de integración.

Validación de esta etapa: API compilada sin errores ni advertencias; web compilada con advertencias previas
de tamaño CSS; 75 pruebas web aprobadas; comprobación TypeScript móvil aprobada con raíz compartida (`--rootDir ..`).
La ejecución de la API compilada para el ensayo local quedó bloqueada por Windows Application Control
(0x800711C7, SistemaHotelero.Dominio.dll). No se modificó esa política ni se declara aprobada una prueba contra
SQL de estos endpoints nuevos. Pendiente ejecutar ese ensayo en un entorno autorizado y verificar la
interacción visual completa. No se actualizó el APK en esta etapa, pues las vistas móviles no cambiaron.


### Avance: solicitudes y camaristas en Ionic (13 de diciembre de 2026)

Las pantallas móviles `requests`, `housekeeping`, `housekeeping-rooms` y `housekeeping-task` ahora consumen
`SolicitudesApiService`. Se retiraron de esas vistas las solicitudes ficticias, checklist y restricciones de
entrada que no tenían persistencia. El huésped selecciona tipos y habitaciones de sus estadías activas,
consulta el estado y cancela con motivo y confirmación nativa. El login conserva el retorno a solicitudes.

El trabajador consulta sus tareas abiertas, habitaciones asignadas y un historial separado de trabajos
cerrados. Puede iniciar y completar un servicio con comentario, y confirmar por separado la inspección de
una habitación vacía. La API mantiene la autoridad sobre permisos, propiedad y liberación segura.
La pestaña de avisos ficticios de camaristas se sustituyó por el historial real; la animación inferior se conserva.
Las rutas requieren sesión real y SOLICITUDES.ATENDER; la demostración no concede acceso a trabajo real.

`SolicitudesStateService` se proporciona por página y controla skeletons, mensajes, errores, escritura única,
respuesta incierta y cambios de identidad. Los formularios no anuncian éxito sin respuesta confirmada y no
repiten una escritura automáticamente. Una recarga fallida conserva el aviso de éxito si la escritura sí terminó.

Validaciones de esta etapa: 59 pruebas unitarias móviles aprobadas, lint/TypeScript/formato aprobados,
compilación Angular y generación offline del APK debug correctas. Los recorridos nuevos de navegador usan
una API interceptada y no escriben en SQL; no sustituyen el ensayo pendiente contra el backend real.
El APK se encuentra en `SistemaHotelero.Movil/android/app/build/outputs/apk/debug/app-debug.apk`.
La URL HTTPS de producción y la prueba en teléfono físico siguen pendientes de la publicación de la API.
El bloqueo de Windows Application Control descrito en la etapa anterior sigue pendiente; no se alteró la política.

Recorridos de navegador aprobados: 2 nuevos (huésped y camarista), además de 5 regresiones de carrito/restaurante con API controlada. Las pruebas reales contra SQL de los endpoints nuevos continúan pendientes.


### Bloque 1 implementado: administración de habitaciones y tarifas

Habitaciones y tarifas ya consumen la API mediante InventarioApiService y contratos reales. Incluyen habitaciones,
amenidades, fotos, bloqueos, estados/historial, tipos/capacidades/precios y reglas de temporada o día semanal.
Se retiró HotelDemoService de estas vistas y se protegieron sus rutas con HABITACIONES.GESTIONAR.
Ver Bloque-1-habitaciones-tarifas.md para alcance y comprobaciones. La validación contra SQL del backend actualizado
continúa pendiente por Windows Application Control; las comprobaciones visuales usan API controlada.

Los pendientes de pantallas web con servicios de muestra se reducen a dashboard, reportes, auditoría,
usuarios/roles/permisos y configuración general. Las notificaciones móviles, la verificación integral y la publicación
continúan en sus bloques correspondientes. Este avance no modifica esas pantallas ni la configuración de publicación.


### Bloque 2 implementado: administración del sistema

Usuarios/roles/permisos y configuración general ya consumen la API real. Incluyen altas de personas/cuentas,
búsqueda y paginación, estados, edición y asignación de roles, permisos reales por rol, protección del administrador,
parámetros operativos con guardado atómico y valores esperados, e impuestos con vigencias.
Se retiraron AccesosDemoService y ConfiguracionDemoService de estas pantallas. Sus rutas requieren administrador.
Ver Bloque-2-administracion.md para alcance, contratos y pruebas. Pasan 96 pruebas web y el recorrido controlado
completo de administración; backend y frontend compilan. La comprobación contra SQL del backend actualizado
sigue pendiente por Windows Application Control.

Las pantallas web de los bloques pendientes que todavía usan datos de muestra son dashboard, reportes y auditoría
(bloque 3). Notificaciones móviles, verificación integral y publicación continúan en los bloques 4 a 6.


### Bloque 3 implementado: información y seguimiento

Dashboard, reportes y auditoría consumen contratos reales y dejaron sus servicios de muestra. El panel usa un nuevo
repositorio/LN/controlador; los reportes separan ocupación reservada, reservas, caja y producción del restaurante,
con CSV e impresión; la auditoría tiene búsqueda, filtros y paginación en SQL y exportación explícita de página.
Ver Bloque-3-informacion.md para definiciones, permisos, límites de los informes y pruebas.

Pasan 103 pruebas web y el recorrido controlado de las tres pantallas. Frontend y backend compilan; sigue pendiente
la validación contra SQL por Windows Application Control. Las pantallas principales de los bloques web 1 a 3
ya no usan servicios de muestra. Los siguientes bloques son notificaciones móviles/cierre móvil, pruebas integrales
y publicación/configuración externa. No se declara todo el proyecto terminado.


### Bloque 4 implementado: avisos reales y cierre móvil

Notificaciones de huésped y de trabajo usan Notificacion/Listar y Notificacion/Leer con identidad y permisos
validados por el servidor. Las lecturas se almacenan por usuario y versión en LecturasNotificaciones. El script
Base de Datos/LecturasNotificaciones.sql se aplicó en HotelDB local y debe ejecutarse en otras bases al publicar.
Se retiraron avisos y contadores ficticios de las bandejas, inicio y perfil, y se actualizó la ayuda.

Verificado: 65 pruebas unitarias móviles, 9 recorridos de navegador con API controlada, lint/tipos/formato,
compilación móvil y backend sin advertencias, y APK actualizado. La generación final del APK se confirmó al
retomar el 14 de diciembre después del corte del límite. Ver Bloque-4-cierre-movil.md para alcance y despliegue.

Las bandejas son internas: no se presenta una entrega push de Firebase como implementada. Sigue pendiente
probar los endpoints nuevos con la API actualizada contra SQL y en teléfono físico. Los bloques restantes son
verificación integral y publicación/configuración externa. No se declara todo el proyecto terminado.

### Bloque 5 verificado: integración local con API y SQL reales

El 14 de diciembre se ejecutó la API normalmente desde su proyecto en Development. Pasaron los
ensayos reales de recepción/caja/factura, pedidos a habitación y restaurante, además del nuevo
verificador de permisos, solicitudes, camaristas, avisos persistidos y revocación de sesión.
La web pasó la carga de 14 pantallas con datos reales y bloqueo administrativo del huésped.
Las 17 pruebas móviles existentes y un nuevo recorrido real de avisos/camarista pasaron: total 18,
con nueve conectadas a la API real y nueve con contrato controlado. Lint, tipos y formato móvil pasan.
Se comprobó el cierre de los casos de ensayo y la restauración de sus habitaciones sin borrar historial.

Ver Bloque-5-verificacion-integral.md para comandos, alcance y límites. Esta entrada actualiza las
notas anteriores que dejaban pendiente la ejecución local de los endpoints nuevos contra SQL.
Queda la publicación/configuración externa y la prueba en teléfono físico; no se declara entrega
push, SMTP, procesamiento bancario ni factura fiscal como verificados.
### Bloque 6 preparado: paquetes y configuración de publicación

Se agregó configuración pública de URL para web/móvil, plantilla de Firebase Hosting, preparador de
paquetes y verificador HTTPS/CORS, ejemplo de variables del servidor y permisos del pool IIS.
La API soporta claves Data Protection persistentes y protegidas con DPAPI en Windows, respuesta genérica
de errores en Production y comprobación de proceso /health/live.

Compilan API Release, web y móvil. Pasan 112 pruebas web, 65 móviles y lint/tipos/formato. La web estática
compilada pasó las 14 pantallas con HTTPS directo. El paquete API arrancó en Production, pasó consultas
SQL, permisos, sesiones, avisos/tareas y CORS; también se compiló el APK de verificación.

El usuario confirmó que todavía no tiene proyecto Firebase ni URL HTTPS. No se publicó contenido externo,
no se modificó IIS y no se verificó teléfono físico. La instalación del Hosting Bundle, dirección accesible,
cuentas/configuración final, despliegue y prueba física siguen pendientes. Ver Bloque-6-publicacion.md.
### Publicación con dominio fijo ngrok

Firebase Hosting se actualizó con https://hydrant-atonable-broiling.ngrok-free.dev/api y el APK nuevo
quedó en artifacts/publicacion/20261214-151703. Pasaron 118 pruebas web, 65 móviles, lint/formato,
compilaciones, el verificador HTTPS/CORS y los 14 recorridos sobre la web publicada.

La credencial local ngrok existente se reutilizó sin publicarla. La instalación del servicio requiere
Windows elevado; el intento con UAC fue cancelado y todavía queda pendiente ejecutar
Herramientas/Instalar-NgrokHotelHub.ps1 como administrador y comprobar el arranque tras reiniciar.
Ver Documentacion/Acceso-fijo-ngrok.md. No se declara automatización terminada ni prueba física del APK nuevo.