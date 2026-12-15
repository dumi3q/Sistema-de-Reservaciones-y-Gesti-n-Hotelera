const {
  chromium,
  expect,
} = require("../SistemaHotelero.Movil/node_modules/@playwright/test");
const assert = require("node:assert/strict");

/**
 * Revisa la interfaz de recepción con respuestas controladas.
 * Intercepta todas las llamadas /api: no inicia la API ni modifica SQL Server.
 */
async function main() {
  const origin = process.env.HOTEL_WEB_URL || "http://127.0.0.1:64861";
  assert(
    ["127.0.0.1", "localhost"].includes(new URL(origin).hostname),
    "Usa la web local de desarrollo.",
  );
  const today = new Date().toLocaleDateString("en-CA", {
    timeZone: "America/Costa_Rica",
  });
  const end = new Date(Date.now() + 2 * 86400000).toLocaleDateString("en-CA", {
    timeZone: "America/Costa_Rica",
  });
  const client = {
    id: 9001,
    personaId: 9001,
    nombres: "Cliente",
    apellidos: "De ensayo",
    tipoDocumentoId: 41,
    tipoDocumentoNombre: "Documento de ensayo",
    numeroDocumento: "PRUEBA-9001",
    nacionalidad: null,
    fechaNacimiento: null,
    emailContacto: "cliente@example.invalid",
    telefono: "+506 8888-0000",
    preferencias: null,
    porcentajeDescuento: 0,
    fechaRegistroUtc: new Date().toISOString(),
    activo: true,
  };
  const clients = [client];
  const room = {
    habitacionId: 9001,
    habitacion: "A-101",
    tipoHabitacionNombre: "Doble",
    adultos: 2,
    ninos: 0,
    total: 130,
    huespedes: [
      {
        nombres: "Acompañante",
        apellidos: "De ensayo",
        tipoDocumentoId: null,
        numeroDocumento: null,
        fechaNacimiento: null,
        esTitular: true,
      },
    ],
  };
  const booking = {
    id: 9001,
    codigo: "RES-ENSAYO-9001",
    clienteId: client.id,
    clienteNombre: "Cliente De ensayo",
    fechaInicio: today,
    fechaFin: end,
    noches: 2,
    estado: 2,
    estadoNombre: "Confirmada",
    subtotal: 115,
    descuento: 0,
    impuestos: 15,
    total: 130,
    anticipoRequerido: 30,
    cuentaId: 9001,
    montoPagado: 30,
    saldo: -30,
    fechaExpiracionPendienteUtc: null,
    observaciones: "Conservar acompañante",
    motivoCancelacion: null,
    habitaciones: [room],
  };
  const histories = [
    {
      id: 1,
      usuarioId: 9001,
      fechaUtc: new Date().toISOString(),
      estadoAnterior: 1,
      estadoNuevo: 2,
      motivo: "Anticipo de ensayo cubierto",
    },
  ];
  let checksIn = 0,
    checksOut = 0,
    edits = 0;
  const unknown = [],
    errors = [];
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  page.setDefaultTimeout(15000);
  page.on("pageerror", (error) => errors.push(error.message));

  /** Simula únicamente los contratos requeridos por los recorridos de esta prueba. */
  await page.route("**/api/**", async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    const path = url.pathname.replace(/^\/api\//, ""),
      method = request.method();
    const response = (data, status = 200, envelope = true) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(
          envelope ? { success: true, data, error: null, codigo: null } : data,
        ),
      });
    // El acceso del administrador ahora consulta el panel real antes de navegar al módulo.
    if (path === "Panel/Resumen")
      return response({
        consultadoUtc: new Date().toISOString(),
        hoy: new Date().toLocaleDateString("sv-SE", {
          timeZone: "America/Costa_Rica",
        }),
        totalHabitaciones: 0,
        huespedesAlojados: 0,
        porEstado: [],
        edificios: [],
        movimientos: [],
      });
    if (path === "Auth/login")
      return response(
        {
          token: "token-de-ensayo",
          refreshToken: "refresh-de-ensayo",
          expiraUtc: new Date(Date.now() + 3600000).toISOString(),
          refreshExpiraUtc: new Date(Date.now() + 86400000).toISOString(),
        },
        200,
        false,
      );
    if (path === "Auth/perfil")
      return response(
        {
          id: 9001,
          nombreUsuario: "recepcion.ensayo",
          email: "ensayo@example.invalid",
          nombres: "Recepción",
          apellidos: "De ensayo",
          emailContacto: null,
          telefono: null,
          nacionalidad: null,
          fechaNacimiento: null,
          tipoDocumentoId: null,
          numeroDocumento: null,
          preferencias: null,
          clienteId: null,
          cuentaConsumoId: null,
          roles: ["Administrador"],
          permisos: [],
        },
        200,
        false,
      );
    if (path === "Cliente/TiposDocumento")
      return response([{ id: 41, nombre: "Documento de ensayo" }]);
    if (path === "Cliente/Listar") return response(clients);
    if (path === "Cliente/Crear") {
      const body = request.postDataJSON();
      assert.equal(body.tipoDocumentoId, 41);
      const created = {
        ...body,
        id: 9002,
        personaId: 9002,
        tipoDocumentoNombre: "Documento de ensayo",
        fechaRegistroUtc: new Date().toISOString(),
        activo: true,
      };
      clients.push(created);
      return response(created);
    }
    if (/^Cliente\/Obtener\/\d+$/.test(path))
      return response(
        clients.find((c) => c.id === Number(path.split("/").pop())),
      );
    if (path === "Cliente/CambiarActivo/9001") {
      if (booking.estado <= 3)
        return response(
          {
            mensaje:
              "El cliente tiene una reserva activa y no puede desactivarse.",
          },
          409,
          false,
        );
      client.activo = request.postDataJSON().activo;
      return response(client);
    }
    if (path === "Disponibilidad/Catalogo")
      return response({
        edificios: [
          {
            id: 1,
            codigo: "A",
            nombre: "Edificio A",
            cantidadPisos: 2,
            descripcion: "",
          },
        ],
        habitaciones: [
          {
            id: 9001,
            edificioId: 1,
            edificioCodigo: "A",
            numero: "101",
            piso: 1,
            tipo: "Doble",
            descripcion: "Habitación de ensayo",
            adultos: 2,
            ninos: 1,
            capacidad: 3,
            precioBase: 60,
            amenidades: [],
            fotos: [],
          },
        ],
      });
    if (path === "Reservacion/Listar")
      return response(
        url.searchParams.has("clienteId") &&
          Number(url.searchParams.get("clienteId")) !== client.id
          ? []
          : [booking],
      );
    if (path === "Reservacion/Obtener/9001") return response(booking);
    if (path === "Reservacion/Historial/9001") return response(histories);
    if (path === "Reservacion/CotizarModificacion/9001") {
      assert.equal(
        request.postDataJSON().habitaciones[0].huespedes[0].nombres,
        "Acompañante",
      );
      return response({ ...booking });
    }
    if (path === "Reservacion/Modificar/9001" && method === "PUT") {
      const body = request.postDataJSON();
      assert.equal(body.clienteId, 9001);
      assert.equal(body.habitaciones[0].huespedes[0].nombres, "Acompañante");
      booking.observaciones = body.observaciones;
      edits++;
      return response(booking);
    }
    if (path === "Estadia/Activas")
      return response(
        booking.estado === 3
          ? [
              {
                id: 9001,
                reservacionId: 9001,
                reservacionHabitacionId: 9001,
                codigoReserva: booking.codigo,
                habitacionId: 9001,
                habitacion: "A-101",
                clienteId: 9001,
                clienteNombre: booking.clienteNombre,
                cuentaId: 9001,
                checkInRealUtc: new Date().toISOString(),
                checkOutRealUtc: null,
                estado: 1,
              },
            ]
          : [],
      );
    if (path === "Estadia/CheckIn/9001") {
      checksIn++;
      assert.equal(booking.estado, 2);
      booking.estado = 3;
      booking.saldo = 100;
      histories.push({
        id: 2,
        usuarioId: 9001,
        fechaUtc: new Date().toISOString(),
        estadoAnterior: 2,
        estadoNuevo: 3,
        motivo: "Check-in de ensayo",
      });
      return response({
        reservacionId: 9001,
        codigo: booking.codigo,
        accesos: [
          {
            estadiaId: 9001,
            habitacion: "A-101",
            codigoAcceso: "000000",
            expiraUtc: new Date(Date.now() + 86400000).toISOString(),
          },
        ],
      });
    }
    if (path === "Estadia/CheckOut/9001") {
      checksOut++;
      if (booking.saldo !== 0)
        return response(
          { mensaje: "Saldo pendiente: registra el pago antes del check-out." },
          409,
          false,
        );
      booking.estado = 4;
      histories.push({
        id: 3,
        usuarioId: 9001,
        fechaUtc: new Date().toISOString(),
        estadoAnterior: 3,
        estadoNuevo: 4,
        motivo: "Check-out de ensayo",
      });
      return response({
        reservacionId: 9001,
        codigo: booking.codigo,
        checkOutUtc: new Date().toISOString(),
        cuentaId: 9001,
        habitacionesEnLimpieza: ["A-101"],
      });
    }
    unknown.push(method + " " + path);
    return response({ mensaje: "Contrato no simulado: " + path }, 404, false);
  });

  try {
    await page.goto(origin + "/login");
    await page.locator("#email").fill("recepcion.ensayo");
    await page.locator("#password").fill("solo-ensayo-sin-acceso-real");
    await page.locator("button[type=submit]").click();
    await page.waitForURL("**/explorar/inicio");
    await page.goto(origin + "/explorar/huespedes");
    await page
      .getByRole("button", { name: "Nuevo cliente", exact: true })
      .click();
    await page.getByLabel("Nombres", { exact: true }).fill("Cliente nuevo");
    await page.getByLabel("Apellidos", { exact: true }).fill("De ensayo");
    await page
      .getByLabel("Tipo de documento", { exact: true })
      .selectOption({ label: "Documento de ensayo" });
    await page
      .getByLabel("Número de documento", { exact: true })
      .fill("PRUEBA-9002");
    await page
      .getByRole("button", { name: "Guardar ficha", exact: true })
      .click();
    await expect(
      page.getByRole("heading", {
        name: "Cliente nuevo De ensayo",
        exact: true,
      }),
    ).toBeVisible();
    assert.equal(clients.length, 2);
    await page.goto(origin + "/explorar/huespedes?huesped=9001");
    await page
      .getByRole("button", { name: "Desactivar cliente", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Confirmar cambio", exact: true })
      .click();
    await expect(page.getByRole("alert")).toContainText("reserva activa");
    assert.equal(client.activo, true);
    console.log(
      "Directorio, catálogo de documentos, alta y rechazo de desactivación: interfaz OK (API simulada).",
    );

    await page.goto(origin + "/explorar/reservaciones/editar/9001");
    await page
      .getByLabel("Observaciones", { exact: true })
      .fill("Edición de ensayo con acompañante conservado");
    await page
      .getByRole("button", { name: "Calcular cotización", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Guardar cambios cotizados", exact: true })
      .click();
    await page.waitForURL("**/explorar/reservaciones?**");
    await expect(
      page.getByRole("button", { name: "Registrar check-in", exact: true }),
    ).toBeVisible();
    assert.equal(edits, 1);
    assert.equal(checksIn, 0);
    await page
      .getByRole("button", { name: "Registrar check-in", exact: true })
      .click();
    await expect(page.locator("dialog")).toBeVisible();
    assert.equal(checksIn, 0);
    await page
      .locator("dialog")
      .getByRole("button", { name: "Registrar check-in", exact: true })
      .click();
    await expect(
      page.getByLabel("Código de acceso de habitación A-101"),
    ).toHaveAttribute("type", "password");
    await page
      .getByRole("button", { name: "Mostrar códigos de acceso", exact: true })
      .click();
    await expect(
      page.getByLabel("Código de acceso de habitación A-101"),
    ).toHaveAttribute("type", "text");
    await page
      .getByRole("button", {
        name: "Ya entregué los accesos; cerrar aviso",
        exact: true,
      })
      .click();
    await expect(
      page.getByLabel("Código de acceso de habitación A-101"),
    ).toHaveCount(0);
    assert.equal(checksIn, 1);
    console.log(
      "Edición, preservación de acompañantes y check-in con acceso retirado al cerrar: interfaz OK (API simulada).",
    );

    await page
      .getByRole("button", { name: "Registrar check-out", exact: true })
      .click();
    await page
      .locator("dialog")
      .getByRole("button", { name: "Registrar check-out", exact: true })
      .click();
    await expect(page.locator("dialog").getByRole("alert")).toContainText(
      "Saldo pendiente",
    );
    assert.equal(booking.estado, 3);
    await page
      .locator("dialog")
      .getByRole("button", { name: "Volver", exact: true })
      .click();
    booking.saldo = 0;
    await page.getByRole("button", { name: "Actualizar", exact: true }).click();
    await page
      .getByRole("button", { name: "Registrar check-out", exact: true })
      .click();
    await page
      .locator("dialog")
      .getByRole("button", { name: "Registrar check-out", exact: true })
      .click();
    await expect(page.getByRole("status")).toContainText(
      "Habitaciones enviadas a limpieza",
    );
    assert.equal(booking.estado, 4);
    assert.equal(checksOut, 2);
    if (process.env.HOTEL_RECEPTION_SCREENSHOT)
      await page.screenshot({
        path: process.env.HOTEL_RECEPTION_SCREENSHOT,
        fullPage: true,
      });
    assert.deepEqual(unknown, []);
    assert.deepEqual(errors, []);
    console.log(
      "Rechazo de salida con saldo, confirmación de salida saldada y limpieza: interfaz OK (API simulada).",
    );
    console.log(
      "Sin llamadas a SQL Server, códigos reales ni credenciales reales.",
    );
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
