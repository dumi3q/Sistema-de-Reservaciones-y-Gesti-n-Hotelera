const {
  chromium,
  expect,
} = require("../SistemaHotelero.Movil/node_modules/@playwright/test");
const assert = require("node:assert/strict");

/** Revisa menú y carrito con API interceptada; no registra pedidos en SQL. */
async function main() {
  const origin = process.env.HOTEL_WEB_URL || "http://127.0.0.1:64861";
  assert(["localhost", "127.0.0.1"].includes(new URL(origin).hostname));
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  const page = await browser.newPage({
    viewport: { width: 1366, height: 900 },
  });
  page.setDefaultTimeout(15000);
  const unknown = [],
    errors = [],
    orders = [];
  let creates = 0,
    edits = 0,
    cancellations = 0,
    loseResponse = false,
    active = true;
  page.on("pageerror", (error) => errors.push(error.message));
  const dish = {
    id: 8,
    categoriaId: 3,
    categoriaNombre: "Sopas",
    nombre: "Sopa de ensayo",
    descripcion: "Preparación de prueba",
    precio: 10,
    disponible: true,
    imagenUrl: null,
    tiempoPreparacionMinutos: 15,
  };
  await page.route("**/api/**", async (route) => {
    const request = route.request(),
      url = new URL(request.url()),
      path = url.pathname.replace("/api/", "");
    const reply = (data, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(data),
      });
    if (path === "Platillo/Listar") return reply([dish]);
    // El acceso del administrador ahora consulta el panel real antes de navegar al módulo.
    if (path === "Panel/Resumen")
      return reply({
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
      return reply({
        token: "ensayo",
        refreshToken: "ensayo",
        expiraUtc: new Date(Date.now() + 3600000).toISOString(),
        refreshExpiraUtc: new Date(Date.now() + 86400000).toISOString(),
      });
    if (path === "Auth/perfil")
      return reply({
        id: 9001,
        clienteId: 7,
        nombres: "Huésped",
        apellidos: "Ensayo",
        nombreUsuario: "huesped.ensayo",
        roles: ["Huesped"],
        permisos: [
          "PERFIL.PROPIO",
          "PEDIDOS.PROPIOS",
          "RESERVACIONES.PROPIAS",
          "HABITACIONES.LEER",
          "SOLICITUDES.PROPIAS",
        ],
      });
    if (path === "PedidoRestaurante/MisEstadias")
      return reply(
        active
          ? [
              {
                estadiaId: 3,
                clienteId: 7,
                cuentaId: 9,
                habitacion: "101",
                edificio: "Jardín",
              },
            ]
          : [],
      );
    if (path === "PedidoRestaurante/Listar") {
      assert.equal(url.searchParams.get("propios"), "true");
      return reply([...orders].reverse());
    }
    if (path === "PedidoRestaurante/Cotizar") {
      const lines = request.postDataJSON().detalles;
      const subtotal = lines.reduce((sum, l) => sum + l.cantidad * 10, 0),
        impuestos = subtotal * 0.13;
      return reply({
        subtotal,
        impuestos,
        total: subtotal + impuestos,
        detalles: [],
      });
    }
    if (path === "PedidoRestaurante/Crear") {
      creates++;
      const body = request.postDataJSON();
      assert.equal(body.clienteId, 7);
      assert.equal(body.cuentaId, 9);
      assert.equal(body.estadiaId, 3);
      assert.equal(body.modalidad, 1);
      assert.equal(body.totalEsperado, body.detalles[0].cantidad * 11.3);
      const order = {
        id: 900 + creates,
        cuentaId: 9,
        modalidad: 1,
        estadoPedido: 1,
        fechaPedidoUtc: new Date().toISOString(),
        ubicacionEntrega: "Jardín · Habitación 101",
        total: body.totalEsperado,
        instrucciones: body.instrucciones,
        detalles: body.detalles.map((l) => ({
          ...l,
          platillo: "Sopa de ensayo",
          precioUnitario: 10,
          total: l.cantidad * 11.3,
        })),
        historial: [],
      };
      orders.push(order);
      if (loseResponse) return route.abort("failed");
      return reply({ id: order.id, total: order.total }, 201);
    }
    if (path.startsWith("PedidoRestaurante/Consultar/"))
      return reply(orders.find((o) => o.id === Number(path.split("/").pop())));
    if (path.startsWith("PedidoRestaurante/Editar/")) {
      edits++;
      const body = request.postDataJSON(),
        order = orders.find((o) => o.id === Number(path.split("/").pop()));
      order.total = body.totalEsperado;
      order.detalles = body.detalles.map((l) => ({
        ...l,
        platillo: "Sopa de ensayo",
        precioUnitario: 10,
        total: l.cantidad * 11.3,
      }));
      return route.fulfill({ status: 204 });
    }
    if (path.startsWith("PedidoRestaurante/Cancelar/")) {
      cancellations++;
      assert(request.postDataJSON().motivo);
      orders.find((o) => o.id === Number(path.split("/").pop())).estadoPedido =
        7;
      return route.fulfill({ status: 204 });
    }
    unknown.push(path);
    return reply({ mensaje: "No simulado" }, 500);
  });
  try {
    await page.goto(origin + "/visitar/servicio-habitacion");
    await page
      .getByRole("button", { name: "Agregar Sopa de ensayo", exact: true })
      .click();
    await expect(
      page.getByRole("status").filter({ hasText: "Agregaste Sopa de ensayo" }),
    ).toBeVisible();
    await page.getByRole("link", { name: /Ver carrito/ }).click();
    await page.waitForURL("**/login?**");
    await page.locator("#email").fill("huesped.ensayo");
    await page.locator("#password").fill("solo-ensayo");
    await page.locator("button[type=submit]").click();
    await page.waitForURL("**/visitar/mis-pedidos");
    await expect(
      page.getByRole("heading", { name: "Carrito · 1 productos" }),
    ).toBeVisible();
    await page.getByLabel("Indicaciones para Sopa de ensayo").fill("Sin sal");
    await page
      .getByRole("button", { name: "Calcular total con impuestos" })
      .click();
    await expect(page.getByLabel("Cotización del pedido")).toContainText(
      "$11.30",
    );
    assert.equal(creates, 0);
    await page
      .getByRole("button", { name: "Confirmar y enviar pedido" })
      .click();
    await expect(
      page.getByRole("status").filter({ hasText: "Pedido #901 enviado" }),
    ).toBeVisible();
    assert.equal(creates, 1);
    await page.getByRole("button", { name: /Pedido #901/ }).click();
    await page
      .getByRole("button", { name: "Editar pedido", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Agregar Sopa de ensayo", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Calcular total con impuestos" })
      .click();
    await page
      .getByRole("button", { name: "Confirmar cambios del pedido" })
      .click();
    await expect(
      page.getByRole("status").filter({ hasText: "Pedido #901 actualizado" }),
    ).toBeVisible();
    assert.equal(edits, 1);
    assert.equal(creates, 1);
    await page.getByRole("button", { name: /Pedido #901/ }).click();
    await page
      .getByRole("button", { name: "Cancelar pedido", exact: true })
      .click();
    await page
      .getByLabel("Motivo de cancelación")
      .fill("Cambio de planes de ensayo");
    await page.getByRole("button", { name: "Confirmar cancelación" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "Pedido #901 cancelado" }),
    ).toBeVisible();
    assert.equal(cancellations, 1);
    await page.getByRole("link", { name: "Agregar platillos" }).click();
    await page
      .getByRole("button", { name: "Agregar Sopa de ensayo", exact: true })
      .click();
    await page.getByRole("link", { name: /Ver carrito/ }).click();
    loseResponse = true;
    await page
      .getByRole("button", { name: "Calcular total con impuestos" })
      .click();
    await page
      .getByRole("button", { name: "Confirmar y enviar pedido" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Revisá si el pedido ya se registró" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Calcular total con impuestos" }),
    ).toBeDisabled();
    await page
      .getByRole("button", { name: "Actualizar historial", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: /Pedido #902/ }),
    ).toBeVisible();
    assert.equal(creates, 2);
    await page
      .getByRole("button", {
        name: "Ya revisé mis pedidos, descartar borrador",
      })
      .click();
    active = false;
    await page.getByRole("link", { name: "Agregar platillos" }).click();
    await page
      .getByRole("button", { name: "Agregar Sopa de ensayo", exact: true })
      .click();
    await page.getByRole("link", { name: /Ver carrito/ }).click();
    await expect(
      page.getByText(
        "Necesitás una estadía con check-in registrado para pedir.",
        { exact: false },
      ),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Calcular total con impuestos" }),
    ).toBeDisabled();
    assert.deepEqual(unknown, []);
    assert.deepEqual(errors, []);
    console.log(
      "Carta sin sesión, carrito conservado al acceder, cotización, envío único, edición, cancelación, respuesta perdida y bloqueo sin estadía: OK. API simulada, sin SQL.",
    );
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
