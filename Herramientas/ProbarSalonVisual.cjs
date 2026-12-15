const {
  chromium,
  expect,
} = require("../SistemaHotelero.Movil/node_modules/@playwright/test");
const assert = require("node:assert/strict");

/** Ensayo del salón con API interceptada; no crea reservas, cargos ni pagos en SQL. */
async function main() {
  const origin = process.env.HOTEL_WEB_URL || "http://127.0.0.1:64861";
  assert(["localhost", "127.0.0.1"].includes(new URL(origin).hostname));
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  const unknown = [],
    errors = [];
  let booking = null,
    order = null,
    arrivals = 0,
    creates = 0,
    paid = false;
  const dish = {
    id: 8,
    categoriaId: 1,
    categoriaNombre: "Entradas",
    nombre: "Sopa de ensayo",
    descripcion: "Prueba",
    precio: 10,
    disponible: true,
    imagenUrl: null,
    tiempoPreparacionMinutos: 10,
  };
  const state = () =>
    !booking || booking.estado === 4
      ? "Libre"
      : booking.estado === 1
        ? "Reservada"
        : !order
          ? "Por tomar orden"
          : order.estadoPedido < 3
            ? "Por tomar orden"
            : order.estadoPedido === 3
              ? "En preparación"
              : order.estadoPedido < 6
                ? "Listo para servir"
                : paid
                  ? "Atendida"
                  : "Por cobrar";
  async function newPage(staff) {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 1000 },
    });
    page.setDefaultTimeout(15000);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/api/**", async (route) => {
      const req = route.request(),
        url = new URL(req.url()),
        path = url.pathname.replace("/api/", "");
      const reply = (body, status = 200) =>
        route.fulfill({
          status,
          contentType: "application/json",
          body: JSON.stringify(body),
        });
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
          id: staff ? 9002 : 9001,
          clienteId: staff ? null : 7,
          nombreUsuario: "ensayo",
          nombres: "Cuenta",
          apellidos: "Ensayo",
          roles: staff ? ["Restaurante"] : ["Huesped"],
          permisos: staff
            ? ["PEDIDOS.GESTIONAR"]
            : [
                "PERFIL.PROPIO",
                "PEDIDOS.PROPIOS",
                "RESERVACIONES.PROPIAS",
                "HABITACIONES.LEER",
                "SOLICITUDES.PROPIAS",
              ],
        });
      if (path === "Mesa/Disponibles")
        return reply({
          success: true,
          data: [{ id: 10, numero: "R1", capacidad: 4, ubicacion: 1 }],
          error: null,
        });
      if (path === "ReservacionMesa/Crear") {
        const body = req.postDataJSON();
        assert.equal(body.clienteId, 7);
        assert.equal(body.fechaInicioUtc.slice(11, 16), "00:00");
        booking = {
          reservacionMesaId: 70,
          mesaId: 10,
          mesa: "R1",
          clienteId: 7,
          clienteNombre: "Titular de ensayo",
          fechaInicioUtc: body.fechaInicioUtc,
          fechaFinUtc: body.fechaFinUtc,
          cantidadPersonas: body.cantidadPersonas,
          estado: 1,
          observaciones: body.observaciones,
        };
        return reply({ reservacionMesaId: 70 }, 201);
      }
      if (path === "ReservacionMesa/Listar") {
        if (!staff) assert.equal(url.searchParams.get("propios"), "true");
        return reply(booking ? [booking] : []);
      }
      if (path === "Mesa/Mapa")
        return reply({
          consultadoUtc: new Date().toISOString(),
          mesas: [
            {
              id: 10,
              numero: "R1",
              capacidad: 4,
              ubicacion: 1,
              estado: state(),
              reservacionMesaId: booking && booking.estado !== 4 ? 70 : null,
              clienteNombre: booking ? "Titular de ensayo" : null,
              personas: booking && booking.estado !== 4 ? 2 : 0,
              minutos: 8,
              cuentaIds: order ? [90] : [],
              saldo: order && !paid ? 11.3 : 0,
            },
          ],
        });
      if (path === "ReservacionMesa/Servicio/70") {
        const body = req.postDataJSON();
        assert.equal(body.estadoEsperado, booking.estado);
        if (body.estado === 2) {
          arrivals++;
          booking.estado = 2;
          return route.fulfill({ status: 204 });
        }
        if (!paid)
          return reply(
            {
              mensaje:
                "La visita tiene saldo pendiente. Registrá el pago en caja.",
            },
            409,
          );
        booking.estado = 4;
        return route.fulfill({ status: 204 });
      }
      if (path === "Platillo/Listar") return reply([dish]);
      if (path === "PedidoRestaurante/Cotizar")
        return reply({
          subtotal: 10,
          impuestos: 1.3,
          total: 11.3,
          detalles: [],
        });
      if (path === "PedidoRestaurante/Listar") {
        assert.equal(url.searchParams.get("modalidad"), "2");
        assert.equal(url.searchParams.get("reservacionMesaId"), "70");
        return reply(order ? [order] : []);
      }
      if (path === "PedidoRestaurante/CrearMesa/70") {
        creates++;
        const body = req.postDataJSON();
        assert.equal(body.totalEsperado, 11.3);
        assert(!("clienteId" in body));
        assert(!("cuentaId" in body));
        order = {
          id: 901,
          cuentaId: 90,
          modalidad: 2,
          estadoPedido: 1,
          fechaPedidoUtc: new Date().toISOString(),
          ubicacionEntrega: "Mesa R1",
          total: 11.3,
          instrucciones: null,
          detalles: [
            {
              platilloId: 8,
              platillo: "Sopa de ensayo",
              cantidad: 1,
              precioUnitario: 10,
              total: 11.3,
            },
          ],
          historial: [],
        };
        return reply({ id: 901, cuentaId: 90 }, 201);
      }
      if (path === "PedidoRestaurante/Consultar/901") return reply(order);
      if (path === "PedidoRestaurante/CambiarEstado/901") {
        assert.equal(
          Number(url.searchParams.get("estadoEsperado")),
          order.estadoPedido,
        );
        order.estadoPedido = Number(url.searchParams.get("estado"));
        return reply(order);
      }
      unknown.push(path);
      return reply({ mensaje: "Contrato inesperado" }, 500);
    });
    return page;
  }
  async function login(page, staff) {
    await page.goto(
      origin +
        "/login?returnUrl=" +
        (staff ? "/explorar/restaurante" : "/visitar/reservar-mesa"),
    );
    await page.locator("#email").fill("cuenta.ensayo");
    await page.locator("#password").fill("solo-ensayo");
    await page.locator("button[type=submit]").click();
    await page.waitForURL(
      staff ? "**/explorar/restaurante" : "**/visitar/reservar-mesa",
    );
  }
  const guest = await newPage(false),
    worker = await newPage(true);
  try {
    await guest.goto(origin + "/visitar/reservar-mesa");
    const tomorrow = new Date(Date.now() + 86400000).toLocaleDateString(
      "en-CA",
      { timeZone: "America/Costa_Rica" },
    );
    async function search() {
      await guest.getByLabel("Fecha", { exact: true }).fill(tomorrow);
      await guest
        .getByLabel("Hora de Costa Rica", { exact: true })
        .fill("18:00");
      await guest
        .getByRole("button", { name: "Buscar mesas", exact: true })
        .click();
      await guest
        .getByRole("button", {
          name: "Mesa R1 · Restaurante · 4 plazas",
          exact: true,
        })
        .click();
    }
    await search();
    await expect(
      guest.getByRole("link", { name: "Iniciar sesión para reservar" }),
    ).toBeVisible();
    assert.equal(booking, null);
    await login(guest, false);
    await search();
    await guest
      .getByRole("button", { name: "Confirmar reserva de mesa" })
      .click();
    await expect(
      guest
        .getByRole("status")
        .filter({ hasText: "Mesa reservada. Reserva #70." }),
    ).toBeVisible();
    booking.fechaInicioUtc = new Date(Date.now() - 60000).toISOString();
    booking.fechaFinUtc = new Date(Date.now() + 3600000).toISOString();
    await login(worker, true);
    await worker
      .getByRole("button", {
        name: "Mesa R1, Reservada, capacidad 4",
        exact: true,
      })
      .click();
    await worker
      .getByRole("link", { name: "Abrir agenda y registrar llegada" })
      .click();
    await worker
      .getByRole("button", { name: "Registrar llegada", exact: true })
      .click();
    await expect(
      worker.getByRole("dialog", { name: "Confirmar operación de mesa" }),
    ).toBeVisible();
    assert.equal(arrivals, 0);
    await worker
      .getByRole("button", { name: "Confirmar operación", exact: true })
      .click();
    await expect(
      worker.getByRole("status").filter({ hasText: "Llegada registrada" }),
    ).toBeVisible();
    await worker
      .getByRole("link", { name: "Abrir comanda", exact: true })
      .click();
    await worker
      .getByRole("button", { name: "Agregar Sopa de ensayo", exact: true })
      .click();
    await worker
      .getByRole("button", { name: "Calcular total", exact: true })
      .click();
    assert.equal(creates, 0);
    await worker
      .getByRole("button", { name: "Confirmar y enviar comanda" })
      .click();
    await expect(
      worker.getByRole("status").filter({ hasText: "Comanda #901 enviada" }),
    ).toBeVisible();
    assert.equal(creates, 1);
    await worker
      .getByRole("link", { name: "Gestionar preparación y entrega" })
      .click();
    for (const action of [
      "Pasar a Aceptado",
      "Pasar a En preparación",
      "Pasar a Listo",
      "Confirmar entrega y cargo",
    ]) {
      const row = worker.getByRole("button", { name: /Pedido #901/ });
      if (
        !(await worker
          .getByRole("heading", { name: "Pedido #901", exact: true })
          .isVisible())
      )
        await row.click();
      await worker.getByRole("button", { name: action, exact: true }).click();
      await worker
        .getByRole("button", { name: "Confirmar", exact: true })
        .click();
      await expect(
        worker.getByRole("status").filter({ hasText: "Pedido #901:" }),
      ).toBeVisible();
      await expect(row).toBeEnabled();
    }
    await worker.goto(origin + "/explorar/restaurante");
    await worker
      .getByRole("button", {
        name: "Mesa R1, Por cobrar, capacidad 4",
        exact: true,
      })
      .click();
    await expect(
      worker.getByRole("link", { name: "Caja · Cuenta #90" }),
    ).toHaveAttribute("href", "/explorar/caja?cuenta=90");
    await worker
      .getByRole("button", { name: "Cerrar detalle de mesa" })
      .click();
    await worker
      .getByRole("link", { name: "Reservas de mesas", exact: true })
      .click();
    await worker
      .getByRole("button", { name: "Finalizar visita", exact: true })
      .click();
    await worker
      .getByRole("button", { name: "Confirmar operación", exact: true })
      .click();
    await expect(worker.getByRole("dialog").getByRole("alert")).toContainText(
      "saldo pendiente",
    );
    await worker.getByRole("button", { name: "Volver", exact: true }).click();
    paid = true;
    await worker
      .getByRole("button", { name: "Finalizar visita", exact: true })
      .click();
    await worker
      .getByRole("button", { name: "Confirmar operación", exact: true })
      .click();
    await expect(
      worker.getByRole("status").filter({ hasText: "Mesa liberada" }),
    ).toBeVisible();
    await worker.getByRole("link", { name: "Ver mapa del salón" }).click();
    await expect(
      worker.getByRole("button", {
        name: "Mesa R1, Libre, capacidad 4",
        exact: true,
      }),
    ).toBeVisible();
    assert.deepEqual(errors, []);
    assert.deepEqual(unknown, []);
    console.log(
      "Disponibilidad pública, reserva propia, diálogo de llegada, comanda, cocina, caja por ID real, rechazo con deuda y liberación: OK. API simulada, sin SQL.",
    );
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
