# Revisión de flujos, pisos y seguridad

Fecha: 14 de diciembre de 2026. Web: https://sistemahotelero-d8699.web.app.
API pública: https://hydrant-atonable-broiling.ngrok-free.dev/api.

## Problemas encontrados y cambios

1. El selector de pisos podía quedar vacío tras la primera carga. El catálogo era un arreglo normal,
   mientras que el cálculo del edificio/pisos usaba computed y retenía el resultado vacío inicial.
   Se cambió a signal y se agregó una prueba que lee el estado vacío ANTES de recibir la API. La vista
   permite seleccionar los pisos después de cargar y muestra la cantidad real de habitaciones, sin
   asumir cuatro habitaciones por piso. Se validan las selecciones de edificio/piso existentes.
2. IIS interceptaba PUT con WebDAV y devolvía HTML 405 antes de ejecutar la API. web.config ahora retira
   WebDAV solamente para esta aplicación. Los errores de IIS no muestran páginas de diagnóstico y se
   conservan los errores JSON de ASP.NET. Esta corrección se aplicó a C:/inetpub/HotelHubApi y se probó.
3. Los arreglos de habitaciones y huéspedes admitían elementos JSON nulos que provocaban HTTP 500.
   Ahora producen validación HTTP 400. También se comprueban longitud del documento, fecha de nacimiento
   futura y existencia del tipo de documento antes de escribir. Estas validaciones se aplicaron a IIS.
4. La capa de negocio y el repositorio podían copiar el mensaje interno de una excepción a la respuesta
   HTTP. El código ahora usa mensajes públicos y conserva los códigos de validación/conflicto. Los errores
   únicos o de referencias no exponen nombres de índices/tablas, y los interbloqueos SQL se tratan como 409.
   La última compilación con este endurecimiento está en el paquete, pero su segundo intento de elevación
   Windows fue cancelado: requiere aplicar Actualizar-ApiIIS.ps1 como administrador y verificar el estado.
5. Se retiró jest-editor-support de las dependencias web: no tenía uso en el código y agregaba herramientas
   con avisos conocidos. Se aplicó la actualización compatible restante de la web.
6. La auditoría completa móvil detectó avisos en herramientas de desarrollo, aunque la auditoría de
   dependencias de producción estaba limpia. Se actualizaron dependencias compatibles, @angular/build
   a 22.3.1 y @capacitor/cli a 8.7.1. La CLI nueva usa tar corregido. Ambos npm audit completos finalizaron
   con cero alertas conocidas en esta revisión. La consulta de paquetes .NET no reportó avisos.

La política Windows Application Control bloqueó el módulo nativo del optimizador Rolldown nuevo. No se
modificó esa política ni se movió el módulo para eludirla. Se declaró Rollup 4.71.0 y se usa la alternativa
que Angular admite para optimización de chunks en Windows, mediante scripts/build.mjs. npm run build
mantiene optimización y minificación y compila correctamente. El resto de plataformas conserva el valor
predeterminado del compilador, y se puede configurar explícitamente la opción del optimizador.

## Pruebas ejecutadas

- 119 pruebas unitarias web aprobadas, incluyendo el caso de regresión de carga/selección de pisos.
- 65 pruebas unitarias móviles aprobadas; lint, tipos y formato correctos.
- Los 18 recorridos móviles distintos aprobaron: nueve usan API/SQL reales y nueve contratos controlados.
  Después de actualizar las herramientas se repitieron accesos de huésped, mesero y camarista y el ciclo
  real de servicio/camarista. Se corrigió un selector de prueba que confundía el mensaje de éxito y el
  skeleton: ambos anuncian role=status durante la recarga. No se retiraron los avisos accesibles de la UI.
- Siete suites de interacción web con API controlada aprobaron: recepción, carrito, cola de pedidos,
  salón, inventario/tarifas, administración/configuración y reportes/auditoría. Sus fixtures antiguos se
  actualizaron con el contrato Panel/Resumen que se consulta al abrir el panel del administrador.
- La web local y la ya publicada aprobaron 14 pantallas con consultas reales y bloqueo administrativo.
- En navegador se comprobaron ocho selecciones de piso por teclado distribuidas en los edificios del
  catálogo real, con correspondencia entre el piso elegido, sus habitaciones y el contador mostrado.
- VerificarFlujosBackend.py pasó en IIS/HotelDB reales: cliente, edición de reserva conservando huéspedes,
  anticipo, confirmación, ingreso único, rechazo de salida con deuda, pago restante, salida y factura
  interna sin duplicar; room service con cotización, edición, cancelación y entrega con cargo único;
  llegada, comanda y liberación de mesa con control de cocina y deuda; asignación, inicio, finalización
  e inspección separada de camarista, versiones y avisos persistidos. Reutiliza cuatro sesiones locales
  para evitar logins innecesarios y las cierra al finalizar.
- ProbarSeguridadBackend.py aprobó 50 comprobaciones en la API corregida y en IIS: JWT alterado, token
  inválido, intento de login con texto de inyección, permisos entre roles, acceso a cuenta ajena, fechas
  pasadas/invertidas/excesivas, capacidad inválida, habitaciones/huéspedes nulos, habitaciones repetidas,
  tipos/documentos inválidos, observación excesiva, suplantación de cliente, check-in no autorizado o
  sin anticipo, pagos negativos/cero/fraccionarios/excesivos, idempotencia y emisión prematura de factura.
- Dos creaciones simultáneas de la misma habitación/noches produjeron una reserva y un conflicto 409.
  Repetir el pago con la misma clave devuelve el mismo registro; cambiar su monto con esa clave da 409.
- ProbarRegistroBackend.py pasó en API e IIS: alta de una cuenta nueva, duplicado 409 e imposibilidad
  de asignarse Administrador enviando roles/rolIds en el registro o perfil. Cuenta y cliente de ensayo
  quedaron desactivados y sus contraseñas no se guardaron.
- Verificar-Publicacion.ps1 pasó HTTPS, configuración de la web, rutas, proceso API, preflight/CORS y
  protección del perfil. El compilado API terminó con cero advertencias y errores.
- Ionic compiló y Capacitor/Gradle generaron el APK final correctamente con el dominio fijo.

## Datos de prueba

Los ensayos usan hotel.local.admin, hotel.local.huesped, hotel.local.mesero y hotel.local.camarista.
Crean únicamente registros marcados PRUEBA, conservan identificadores fuera de Git y no imprimen tokens,
contraseñas, códigos de habitación o información de tarjetas. No se hicieron cobros bancarios.

Se conservaron facturas e historial de los ensayos; se cerraron las reservas ingresadas y se restauraron
sus habitaciones. Los pagos del ensayo de seguridad se reversan y sus reservas pendientes se cancelan.
También se desactivó la ficha que había quedado creada al encontrar el bloqueo WebDAV. Consultas SQL
confirmaron cero reservas/tareas abiertas con esas marcas y cero usuarios activos de registro de prueba.

## Publicación y última aplicación de API

Paquete: artifacts/publicacion/20261214-155048.
Web corregida: publicada satisfactoriamente en Firebase y comprobada después del deploy.
APK nuevo: app-debug.apk en ese paquete; contiene la misma URL fija. La prueba física anterior fue del
usuario; los recorridos automatizados móviles de esta revisión usaron navegador, no un dispositivo físico.

El estado de aplicación administrativa se registra en:
C:/Users/evans/AppData/Local/HotelHub/actualizacion-api.json.
La primera actualización aplicada incluyó WebDAV y las validaciones de reservas. La compilación posterior
incorpora los mensajes SQL seguros; hay que aplicarla desde PowerShell como administrador:

```powershell
& 'C:\Users\evans\source\repos\SistemaHotelero\Herramientas\Actualizar-ApiIIS.ps1' `
    -Paquete 'C:\Users\evans\source\repos\SistemaHotelero\artifacts\publicacion\20261214-155048'
```

El actualizador respalda, conserva appsettings privados y recupera la instalación anterior si la API no
responde después de actualizar. No se cambió ni se detuvo el túnel manual del usuario.

## Límites de la revisión

Se verificaron los casos descritos, no todas las combinaciones posibles ni la ausencia absoluta de
vulnerabilidades. Cero alertas de paquetes significa cero avisos conocidos que reportaron las herramientas
en esa fecha, no una garantía general de seguridad. No se realizó una prueba de carga masiva ni una
prueba de intrusión de terceros. SMTP, push y procesamiento bancario externo no se verificaron aquí.

Un comprobador .NET auxiliar fuera del repositorio fue bloqueado por Windows Application Control al
intentar ejecutar su ensamblado. No se deshabilitó esa protección ni se declara aprobada esa prueba
auxiliar de excepciones. Los cambios de mensajes compilan, se revisaron en código y quedan sujetos a
la última aplicación en IIS indicada arriba.

Comandos principales reproducibles:

```powershell
$env:HOTEL_TEST_API = 'https://localhost:8443/api/'
python Herramientas/VerificarFlujosBackend.py
python Herramientas/ProbarSeguridadBackend.py
python Herramientas/ProbarRegistroBackend.py
npm.cmd --prefix SistemaHotelero.Web test -- --watch=false
npm.cmd --prefix SistemaHotelero.Movil run test:unit
```

No ejecutar todas las pruebas con login simultáneamente: la API mantiene su límite de credenciales.
No se deshabilitó ese límite para que las pruebas pasaran.