const {
  chromium,
  expect,
} = require("../SistemaHotelero.Movil/node_modules/@playwright/test");
const assert = require("node:assert/strict");

/** Ensayo local de colas con contratos interceptados; no envía pedidos ni cargos a SQL. */
async function main() {
  const origin = process.env.HOTEL_WEB_URL || "http://127.0.0.1:64861";
  assert(["localhost", "127.0.0.1"].includes(new URL(origin).hostname));
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  const page = await browser.newPage();
  const errors = [],
    unknown = [],
    modalities = [];
  let changes = 0,
    state = 5,
    conflict = false;
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/api/**", async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    const path = url.pathname.replace("/api/", "");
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
      });
    if (path === "Auth/perfil")
      return reply({
        id: 9001,
        nombreUsuario: "ensayo",
        nombres: "Personal",
        apellidos: "Ensayo",
        roles: ["Administrador"],
        permisos: [],
      });
    if (path === "PedidoRestaurante/Listar") {
      const modality = Number(url.searchParams.get("modalidad"));
      modalities.push(modality);
      return reply([
        {
          id: modality === 1 ? 901 : 902,
          cuentaId: 901,
          modalidad: modality,
          estadoPedido: modality === 1 ? state : 4,
          fechaPedidoUtc: new Date().toISOString(),
          ubicacionEntrega: modality === 1 ? "Habitación A-101" : "Mesa 2",
          total: 22.6,
        },
      ]);
    }
    if (path.startsWith("PedidoRestaurante/Consultar/")) {
      const id = Number(path.split("/").pop());
      return reply({
        id,
        cuentaId: 901,
        modalidad: id === 901 ? 1 : 2,
        estadoPedido: id === 901 ? state : 4,
        fechaPedidoUtc: new Date().toISOString(),
        ubicacionEntrega: id === 901 ? "Habitación A-101" : "Mesa 2",
        total: 22.6,
        instrucciones: "Sin sal",
        detalles: [
          {
            platilloId: 1,
            platillo: "Sopa de ensayo",
            cantidad: 2,
            precioUnitario: 10,
            total: 22.6,
          },
        ],
        historial: [],
      });
    }
    if (path.startsWith("PedidoRestaurante/CambiarEstado/")) {
      changes++;
      assert.equal(url.searchParams.get("estado"), "6");
      if (conflict)
        return reply({ mensaje: "Otro trabajador actualizó el pedido." }, 409);
      assert.equal(url.searchParams.get("estadoEsperado"), "5");
      state = 6;
      return reply({ id: 901, estadoPedido: 6, total: 22.6 });
    }
    unknown.push(path);
    return reply({ mensaje: "Contrato inesperado" }, 500);
  });
  try {
    await page.goto(origin + "/login");
    await page.getByLabel("Usuario o correo").fill("ensayo");
    await page.getByLabel("Contraseña", { exact: true }).fill("ensayo");
    await page
      .getByRole("button", { name: "Iniciar sesión", exact: true })
      .click();
    await page.waitForURL("**/explorar/inicio");
    await page.goto(origin + "/explorar/restaurante/habitaciones");
    await page.getByRole("button", { name: /Pedido #901/ }).click();
    await expect(
      page.getByText("Sopa de ensayo", { exact: false }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Confirmar entrega y cargo", exact: true })
      .click();
    assert.equal(changes, 0);
    await expect(
      page.getByText("El servidor registrará el cargo", { exact: false }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Confirmar", exact: true }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "Pedido #901: Entregado." }),
    ).toBeVisible();
    assert.equal(changes, 1);
    await page.goto(origin + "/explorar/restaurante/pedidos");
    await page.getByRole("button", { name: /Pedido #902/ }).click();
    await expect(
      page.getByRole("button", {
        name: "Confirmar entrega y cargo",
        exact: true,
      }),
    ).toBeVisible();
    conflict = true;
    await page
      .getByRole("button", { name: "Confirmar entrega y cargo", exact: true })
      .click();
    await page.getByRole("button", { name: "Confirmar", exact: true }).click();
    await expect(
      page.getByText("Actualizá los pedidos antes", { exact: false }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", {
        name: "Confirmar entrega y cargo",
        exact: true,
      }),
    ).toBeDisabled();
    assert(modalities.includes(1) && modalities.includes(2));
    assert.deepEqual(errors, []);
    assert.deepEqual(unknown, []);
    console.log(
      "Colas separadas, detalle, confirmación sin escritura anticipada, entrega y conflicto de estado: OK. Sin SQL.",
    );
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
