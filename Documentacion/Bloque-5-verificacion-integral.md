# Bloque 5: verificación integral local

Fecha: 14 de diciembre de 2026. Rama: Conexion-front-api.

## Resultado

Se verificaron los recorridos indicados abajo contra la API ASP.NET Core local y SQL Server HotelDB,
además de los escenarios controlados de navegador. No se encontraron fallos de la aplicación en esos
recorridos. Los archivos nuevos son verificadores y documentación; no se cambiaron reglas de negocio
para hacer pasar las pruebas.

La API pudo ejecutarse normalmente desde su proyecto en Development y respondió en
https://localhost:7248. El bloqueo de ejecución documentado antes no impidió esta ejecución.
No se modificaron las políticas de seguridad de Windows.

## Operaciones contra SQL real

- Recepción: crear y modificar cliente, cotizar y modificar reserva conservando huéspedes, impedir
  desactivar un cliente con reserva abierta, impedir ingreso sin anticipo y sin permisos.
- Hospedaje y caja: anticipo que confirma la reserva, ingreso único, consulta de saldo, rechazo del
  check-out con deuda, liquidación, salida, factura interna y emisión repetida sin duplicarla.
- Servicio a habitación: destino propio con estadía activa, cotización, control de precio esperado,
  creación, edición, cancelación, estados de cocina, entrega con cargo único e historial.
- Restaurante: disponibilidad pública, aislamiento de la reserva, rechazo de solapamientos, llegada,
  comanda del mesero, estados, cierre bloqueado por cocina o deuda, pago y liberación de mesa.
- Solicitudes: asignar una tarea a la camarista, consultar solamente su detalle autorizado, iniciar,
  rechazar una versión antigua, completar sin liberar automáticamente y confirmar la inspección final.
- Avisos: nueva actualización sin leer, lectura persistida en SQL, repetición idempotente, rechazo de
  una clave ajena y nueva versión que vuelve a aparecer sin leer.
- Permisos: 23 comprobaciones explícitas de rechazo para rutas sin sesión o con rol insuficiente.
  Incluyen usuarios, auditoría, configuración, solicitudes, panel y reportes. La suma de estados del
  inventario coincide con el total del panel.
- Sesiones: cierre de cuatro sesiones de ensayo y rechazo HTTP 401 de sus tokens después del logout.

Verificadores ejecutados satisfactoriamente:

```powershell
python Herramientas/ProbarRecepcionBackend.py
python Herramientas/ProbarPedidosBackend.py
python Herramientas/ProbarSalonBackend.py
python Herramientas/ProbarIntegracionBackend.py
```

El último archivo se agregó en este bloque. Reutiliza el transporte local de los ensayos anteriores;
se comunica con los controladores, no escribe directamente las tablas.

## Navegación web real

Herramientas/ProbarIntegracionWeb.cjs comprueba 14 pantallas sin interceptar respuestas de la API:
panel, habitaciones, tarifas, menú, reservas, clientes, mapa del restaurante, reportes, auditoría,
accesos, configuración, solicitudes del personal, reservas propias y solicitudes propias.

Verifica la respuesta del endpoint principal, el componente visible, ausencia de alertas de error y
errores JavaScript o HTTP. También comprueba el bloqueo del huésped al intentar abrir administración.
Es una comprobación de carga real y autorización; no representa probar cada botón o combinación de
filtros de todas las pantallas.

```powershell
node Herramientas/ProbarIntegracionWeb.cjs
```

Por defecto necesita la web en http://127.0.0.1:64861. HOTEL_WEB_URL permite indicar otro origen local.

## Navegación móvil

Se ejecutaron las 17 pruebas existentes: todas pasaron. Ocho usan la API real para acceso por rol,
catálogo e historial, cotización, creación y cancelación de reserva, conservación de selección,
anticipo y comprobante, además de consulta del restaurante del mesero. Nueve interceptan contratos
para comprobar interacciones, errores de red y escrituras cuya respuesta se pierde.

Se agregó y ejecutó una prueba real adicional, e2e/servicios-reales.spec.ts. Prepara una tarea marcada,
inicia sesión como camarista, abre su aviso, marca únicamente ese aviso como leído, verifica su
persistencia desde otro cliente HTTP, abre el detalle, inicia y completa el servicio y confirma la
inspección. Comprueba que completar no libera la habitación y que inspeccionar sí la deja disponible.
No intercepta solicitudes ni simula estados. Su bloque finally cancela la tarea si quedó abierta y
restaura el cuarto del ensayo si es necesario.

Resultado total de las dos ejecuciones: 18 pruebas móviles aprobadas, nueve con API real y nueve con
contrato controlado. También pasaron ESLint, tipos de los recorridos y comprobación de formato móvil.

```powershell
npm.cmd --prefix SistemaHotelero.Movil run test:e2e
npm.cmd --prefix SistemaHotelero.Movil run lint
```

Playwright inicia el servidor móvil en 64862 y requiere Edge instalado. Las pruebas reales necesitan
la API activa. Las cuentas se leen de un archivo privado fuera del repositorio y se omiten esos casos
si faltan las credenciales; una ejecución con casos omitidos no demuestra la integración real.

## Datos de ensayo y repetición

Las cuentas hotel.local.admin, hotel.local.huesped, hotel.local.mesero y hotel.local.camarista se
obtienen de Documents/Codex/HotelHub-local/cuentas-prueba.json. No se incluyen contraseñas, tokens ni
códigos de habitación en el repositorio o en los resultados impresos. Los ejemplos suponen que python
está en PATH; en este equipo se utilizó el intérprete local de Codex.

Los pagos son registros ficticios en la base local; no hubo cobros bancarios. Se conservan los
movimientos, facturas e historiales identificados como prueba. Recepción terminó la reserva 21;
servicio a habitación terminó la 22; el restaurante cerró su visita de ensayo 2. Las reservas creadas
por los recorridos móviles se cancelan y el ensayo de anticipo revierte su pago al finalizar.

Se confirmó mediante consultas SQL de solo lectura que no quedaron tareas abiertas de las marcas
PRUEBA-INTEGRAL y PRUEBA-E2E-SERVICIO, ni habitaciones de esos ensayos fuera del estado disponible.
También se comprobaron cerradas las reservas de recepción y pedidos identificadas por sus marcas.
Las consultas no borraron historial ni afectaron registros ajenos.

La API limita los intentos de credenciales a 12 por minuto por dirección. Una ejecución adicional
recibió HTTP 429 después de varios recorridos consecutivos; se respetó la ventana y el reintento pasó.
Para repetir suites consecutivas, dejá transcurrir esa ventana. No se deshabilitó el límite.

## Alcance pendiente

Este bloque valida integración local, no una publicación de producción ni cobertura exhaustiva.
La compilación y las suites unitarias ya documentadas en los bloques anteriores no se contabilizan
como pruebas nuevas de este bloque. No se regeneró el APK porque no cambió código de la aplicación.

Queda el bloque de publicación: IIS/HTTPS, cadena de conexión y secretos del servidor, CORS y URL del
frontend/API publicados, configuración externa de Firebase/push y correo SMTP, y prueba en teléfono
físico. Las notificaciones actuales son internas; no se declara probada entrega push, correo real,
cobro bancario o factura electrónica fiscal. Tampoco se declara ejecutada la antigua suite de 33
pruebas mencionada en el chat: su proyecto no está presente en este checkout.