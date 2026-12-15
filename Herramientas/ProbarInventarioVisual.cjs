const {
  chromium,
  expect,
} = require("../SistemaHotelero.Movil/node_modules/@playwright/test");
const assert = require("node:assert/strict");
const path = require("node:path");

/** Ensayo local con API controlada: no altera habitaciones, precios ni reservas de SQL. */
async function main() {
  const origin = process.env.HOTEL_WEB_URL || "http://127.0.0.1:64861";
  assert(["127.0.0.1", "localhost"].includes(new URL(origin).hostname));
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  const errors = [],
    unknown = [],
    counts = {};
  const types = [
    {
      id: 41,
      nombre: "Doble ensayo",
      descripcion: "Habitación de ensayo",
      capacidadAdultos: 2,
      capacidadNinos: 1,
      capacidadMaxima: 3,
      ocupacionBase: 2,
      precioBasePorNoche: 100,
      precioPersonaAdicional: 15,
      activo: true,
    },
  ];
  const amenities = [
    { id: 51, nombre: "Wi-Fi", descripcion: null, activo: true },
  ];
  const rooms = [],
    rules = [],
    blocks = [],
    history = [];
  let nextPhoto = 71,
    protectedReads = 0;
  async function pageFor(manager) {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 960 },
    });
    page.setDefaultTimeout(12000);
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("dialog", (dialog) => dialog.accept());
    await page.route("**/inventario-ensayo*.svg", (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="140"><rect width="240" height="140" fill="#304e3c"/></svg>',
      }),
    );
    await page.route("**/api/**", async (route) => {
      const request = route.request(),
        url = new URL(request.url()),
        endpoint = url.pathname.replace("/api/", ""),
        method = request.method();
      const reply = (body, status = 200) =>
        route.fulfill({
          status,
          contentType: "application/json",
          body: JSON.stringify(body),
        });
      const data = () => request.postDataJSON();
      // El acceso del administrador ahora consulta el panel real antes de navegar al módulo.
      if (endpoint === "Panel/Resumen")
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
      if (endpoint === "Auth/login")
        return reply({
          token: "ensayo",
          refreshToken: "ensayo",
          expiraUtc: new Date(Date.now() + 3600000).toISOString(),
          refreshExpiraUtc: new Date(Date.now() + 86400000).toISOString(),
        });
      if (endpoint === "Auth/perfil")
        return reply({
          id: manager ? 9004 : 9005,
          nombres: "Personal",
          apellidos: "Ensayo",
          nombreUsuario: "ensayo",
          roles: ["Personal"],
          permisos: manager
            ? ["HABITACIONES.GESTIONAR"]
            : ["SOLICITUDES.ATENDER"],
        });
      if (!manager) {
        protectedReads++;
        return reply({ mensaje: "Sin permiso" }, 403);
      }
      if (method !== "GET") counts[endpoint] = (counts[endpoint] || 0) + 1;
      if (endpoint === "Edificio/Listar")
        return reply([
          {
            id: 91,
            codigo: "A",
            nombre: "Edificio A",
            cantidadPisos: 3,
            activo: true,
          },
        ]);
      if (endpoint === "TipoHabitacion/Listar") return reply(types);
      if (endpoint === "Amenidad/Listar") return reply(amenities);
      if (endpoint === "ReglaTarifa/Listar") return reply(rules);
      if (endpoint === "Habitacion/Listar") return reply(rooms);
      if (endpoint.startsWith("Habitacion/Obtener/"))
        return reply(
          rooms.find((r) => r.id === Number(endpoint.split("/").at(-1))),
        );
      if (endpoint === "Habitacion/Crear") {
        assert.deepEqual(data(), {
          edificioId: 91,
          tipoHabitacionId: 41,
          numero: "101",
          piso: 2,
        });
        const room = {
          ...data(),
          id: 17,
          edificioCodigo: "A",
          tipoHabitacionNombre: types[0].nombre,
          estado: 1,
          amenidades: [],
          fotos: [],
        };
        rooms.push(room);
        return reply(room);
      }
      if (endpoint === "Habitacion/Modificar/17") {
        Object.assign(rooms[0], data());
        return reply(rooms[0]);
      }
      if (endpoint === "Habitacion/Amenidades/17") {
        assert.deepEqual(data(), [{ amenidadId: 51, cantidad: 2 }]);
        rooms[0].amenidades = data();
        return reply(rooms[0]);
      }
      if (endpoint === "Amenidad/Crear") {
        const item = { id: 61, activo: true, ...data() };
        amenities.push(item);
        return reply(item);
      }
      if (endpoint === "Amenidad/Modificar/61") {
        Object.assign(amenities[1], data());
        return reply(amenities[1]);
      }
      if (endpoint === "Amenidad/CambiarActivo/61") {
        amenities[1].activo = data().activo;
        return reply(amenities[1]);
      }
      if (endpoint === "Habitacion/Fotos/17") {
        const photo = {
          id: nextPhoto++,
          habitacionId: 17,
          esPrincipal: rooms[0].fotos.length === 0,
          ...data(),
        };
        rooms[0].fotos.push(photo);
        return reply(photo);
      }
      if (endpoint.endsWith("/Principal")) {
        const id = Number(endpoint.split("/")[2]);
        rooms[0].fotos.forEach((p) => (p.esPrincipal = p.id === id));
        return reply(rooms[0].fotos.find((p) => p.id === id));
      }
      if (method === "DELETE" && endpoint.startsWith("Habitacion/Fotos/")) {
        const id = Number(endpoint.split("/").at(-1));
        rooms[0].fotos = rooms[0].fotos.filter((p) => p.id !== id);
        return reply(true);
      }
      if (endpoint === "Habitacion/Bloqueos") return reply(blocks);
      if (endpoint === "Habitacion/Bloqueos/17") {
        const block = {
          id: 81,
          habitacionId: 17,
          usuarioId: 9004,
          activo: true,
          ...data(),
        };
        assert(block.fechaInicio < block.fechaFin);
        blocks.push(block);
        return reply(block);
      }
      if (endpoint === "Habitacion/Bloqueos/81/Desactivar") {
        blocks[0].activo = false;
        return reply(blocks[0]);
      }
      if (endpoint === "Habitacion/HistorialEstados/17") return reply(history);
      if (endpoint === "Habitacion/CambiarEstado/17") {
        history.push({
          id: 1,
          habitacionId: 17,
          usuarioId: 9004,
          estadoAnterior: rooms[0].estado,
          estadoNuevo: data().estadoNuevo,
          fechaUtc: new Date().toISOString(),
          motivo: data().motivo,
        });
        rooms[0].estado = data().estadoNuevo;
        return reply(rooms[0]);
      }
      if (endpoint.startsWith("TipoHabitacion/Modificar/")) {
        const item = types.find(
          (t) => t.id === Number(endpoint.split("/").at(-1)),
        );
        Object.assign(item, data());
        return reply(item);
      }
      if (endpoint === "TipoHabitacion/Crear") {
        const item = { id: 42, activo: true, ...data() };
        types.push(item);
        return reply(item);
      }
      if (endpoint === "TipoHabitacion/CambiarActivo/42") {
        types[1].activo = data().activo;
        return reply(types[1]);
      }
      if (endpoint === "ReglaTarifa/Crear") {
        const item = { id: 101 + rules.length, activo: true, ...data() };
        rules.push(item);
        return reply(item);
      }
      if (endpoint.startsWith("ReglaTarifa/Modificar/")) {
        const item = rules.find(
          (r) => r.id === Number(endpoint.split("/").at(-1)),
        );
        Object.assign(item, data());
        return reply(item);
      }
      if (endpoint.startsWith("ReglaTarifa/CambiarActivo/")) {
        const item = rules.find(
          (r) => r.id === Number(endpoint.split("/").at(-1)),
        );
        item.activo = data().activo;
        return reply(item);
      }
      unknown.push(method + " " + endpoint);
      return reply({ mensaje: "Contrato no previsto" }, 500);
    });
    return page;
  }
  async function login(page) {
    await page.goto(
      origin + "/login?returnUrl=/explorar/administracion/habitaciones",
    );
    await page.locator("#email").fill("inventario.ensayo");
    await page.locator("#password").fill("solo-ensayo");
    await page.locator("button[type=submit]").click();
  }
  const page = await pageFor(true);
  try {
    await login(page);
    await page.waitForURL("**/explorar/administracion/habitaciones");
    const view = page.locator("app-administrar-habitaciones");
    await view
      .getByRole("button", { name: "Nueva habitación", exact: true })
      .click();
    await view.getByLabel("Número", { exact: true }).fill("101");
    await view.getByLabel("Piso", { exact: true }).fill("2");
    await view
      .getByRole("button", { name: "Crear habitación", exact: true })
      .click();
    await expect(
      view.getByRole("heading", { name: "Habitación A-101", exact: true }),
    ).toBeVisible();
    await view.getByLabel("Número", { exact: true }).fill("102");
    await view
      .getByRole("button", { name: "Guardar datos", exact: true })
      .click();
    await expect(
      view.getByRole("heading", { name: "Habitación A-102", exact: true }),
    ).toBeVisible();
    await view.getByRole("button", { name: "Amenidades", exact: true }).click();
    await view.getByRole("checkbox", { name: "Wi-Fi", exact: true }).check();
    await view.getByLabel("Cantidad", { exact: true }).fill("2");
    await view
      .getByRole("button", { name: "Guardar amenidades", exact: true })
      .click();
    await expect(
      view.getByRole("status").filter({ hasText: "Amenidades guardadas." }),
    ).toBeVisible();
    await view
      .getByText("Administrar catálogo de amenidades", { exact: true })
      .click();
    await view.getByLabel("Nombre", { exact: true }).fill("Cafetera");
    await view
      .getByRole("button", { name: "Guardar en catálogo", exact: true })
      .click();
    await expect(
      view.getByRole("button", { name: "Editar Cafetera", exact: true }),
    ).toBeVisible();
    await view
      .getByRole("button", { name: "Editar Cafetera", exact: true })
      .click();
    await view.getByLabel("Nombre", { exact: true }).fill("Cafetera espresso");
    await view
      .getByRole("button", { name: "Guardar en catálogo", exact: true })
      .click();
    const amenityRow = view
      .locator(".inventory-row")
      .filter({ hasText: "Cafetera espresso" });
    await amenityRow
      .getByRole("button", { name: "Desactivar", exact: true })
      .click();
    await expect(amenityRow).toContainText("Inactiva");
    await view.getByRole("button", { name: "Fotos", exact: true }).click();
    await view
      .getByLabel("URL de imagen", { exact: true })
      .fill("/inventario-ensayo.svg");
    await view
      .getByLabel("Descripción de la imagen", { exact: true })
      .fill("Vista principal");
    await view
      .getByRole("button", { name: "Agregar foto", exact: true })
      .click();
    await expect(
      view.getByRole("img", { name: "Vista principal", exact: true }),
    ).toBeVisible();
    await view
      .getByLabel("URL de imagen", { exact: true })
      .fill("/inventario-ensayo-2.svg");
    await view
      .getByLabel("Descripción de la imagen", { exact: true })
      .fill("Vista del balcón");
    await view
      .getByRole("button", { name: "Agregar foto", exact: true })
      .click();
    const balcony = view
      .locator(".photo-card")
      .filter({ hasText: "Vista del balcón" });
    await balcony
      .getByRole("button", { name: "Usar de portada", exact: true })
      .click();
    await expect(balcony.getByText("Portada", { exact: true })).toBeVisible();
    await view
      .locator(".photo-card")
      .filter({ hasText: "Vista principal" })
      .getByRole("button", { name: "Eliminar foto", exact: true })
      .click();
    await expect(view.locator(".photo-card")).toHaveCount(1);
    await view.getByRole("button", { name: "Bloqueos", exact: true }).click();
    await view.getByLabel("Desde", { exact: true }).fill("2030-01-10");
    await view
      .getByLabel("Primer día libre", { exact: true })
      .fill("2030-01-12");
    await view
      .getByLabel("Motivo", { exact: true })
      .fill("Revisión de mantenimiento");
    await view
      .getByRole("button", { name: "Crear bloqueo", exact: true })
      .click();
    await view
      .getByRole("button", { name: "Desactivar bloqueo", exact: true })
      .click();
    await expect(view.locator(".inventory-row")).toContainText("Desactivado");
    await view.getByRole("button", { name: "Estado", exact: true }).click();
    await view
      .locator("select[formcontrolname=estado]")
      .selectOption({ label: "En mantenimiento" });
    await view
      .getByLabel("Motivo del cambio", { exact: true })
      .fill("Inspección de equipo");
    await view
      .getByRole("button", { name: "Confirmar cambio de estado", exact: true })
      .click();
    await expect(
      view.getByRole("heading", {
        name: "Estado operativo: En mantenimiento",
        exact: true,
      }),
    ).toBeVisible();
    await page
      .getByRole("link", { name: "Tipos y reglas de tarifa", exact: true })
      .click();
    const tariff = page.locator("app-administrar-tarifas");
    await tariff.getByRole("button", { name: /Doble ensayo/ }).click();
    await tariff
      .getByLabel("Tarifa base por noche (USD)", { exact: true })
      .fill("125.50");
    await tariff
      .getByRole("button", { name: "Guardar tipo y tarifas", exact: true })
      .click();
    await expect(
      tariff.getByRole("button", { name: /Doble ensayo/ }),
    ).toContainText("125.50");
    await tariff
      .getByRole("button", { name: "Nuevo tipo", exact: true })
      .click();
    await tariff
      .getByLabel("Nombre del tipo", { exact: true })
      .fill("Suite de ensayo");
    await tariff
      .getByLabel("Descripción", { exact: true })
      .fill("Suite para comprobar el formulario");
    await tariff
      .getByLabel("Tarifa base por noche (USD)", { exact: true })
      .fill("180");
    await tariff
      .getByRole("button", { name: "Guardar tipo y tarifas", exact: true })
      .click();
    await tariff
      .getByRole("button", { name: "Desactivar tipo", exact: true })
      .click();
    await expect(
      tariff.getByRole("button", { name: "Reactivar tipo", exact: true }),
    ).toBeVisible();
    await tariff
      .getByRole("button", { name: "Reactivar tipo", exact: true })
      .click();
    await expect(
      tariff.getByRole("button", { name: "Desactivar tipo", exact: true }),
    ).toBeVisible();
    await tariff
      .getByRole("button", { name: "Reglas de precios", exact: true })
      .click();
    await tariff
      .getByLabel("Nombre de la regla", { exact: true })
      .fill("Temporada ensayo");
    await tariff
      .getByLabel("Primera noche", { exact: true })
      .fill("2030-01-01");
    await tariff
      .getByLabel("Última noche incluida", { exact: true })
      .fill("2030-01-01");
    await tariff.getByLabel("Ajuste (%)", { exact: true }).fill("20");
    await tariff.getByLabel("Prioridad", { exact: true }).fill("10");
    await tariff
      .getByRole("button", { name: "Guardar regla", exact: true })
      .click();
    await tariff
      .getByRole("button", { name: "Desactivar regla", exact: true })
      .click();
    await expect(
      tariff.getByRole("button", { name: "Reactivar regla", exact: true }),
    ).toBeVisible();
    await tariff
      .getByRole("button", { name: "Nueva regla", exact: true })
      .click();
    await tariff
      .getByLabel("Nombre de la regla", { exact: true })
      .fill("Sábado ensayo");
    await tariff
      .locator("select[formcontrolname=tipo]")
      .selectOption({ label: "Día de la semana" });
    await tariff
      .locator("select[formcontrolname=diaSemana]")
      .selectOption({ label: "Sábado" });
    await tariff
      .locator("select[formcontrolname=tipoAjuste]")
      .selectOption({ label: "Monto fijo por noche (USD)" });
    await tariff
      .getByLabel("Ajuste por noche (USD)", { exact: true })
      .fill("-10.50");
    await tariff
      .getByRole("button", { name: "Guardar regla", exact: true })
      .click();
    await expect(
      tariff.getByRole("status").filter({ hasText: "Regla guardada" }),
    ).toBeVisible();
    assert.equal(rules[1].diaSemana, 6);
    assert.equal(rules[1].fechaInicio, null);
    assert.equal(rules[1].valor, -10.5);
    assert.equal(counts["Habitacion/Crear"], 1);
    assert.equal(counts["TipoHabitacion/Crear"], 1);
    await page.screenshot({
      path: path.join(
        process.env.USERPROFILE,
        "Documents/Codex/HotelHub-local/inventario-tarifas.png",
      ),
    });
    const denied = await pageFor(false);
    await login(denied);
    await denied.waitForURL("**/acceso-denegado");
    assert.equal(protectedReads, 0);
    await denied.close();
    assert.deepEqual(errors, []);
    assert.deepEqual(unknown, []);
    console.log(
      "Inventario y tarifas: habitaciones, amenidades, fotos, bloqueos, estados, tipos, reglas y permiso de ruta verificados con API controlada.",
    );
  } catch (error) {
    await page.screenshot({
      path: path.join(
        process.env.USERPROFILE,
        "Documents/Codex/HotelHub-local/inventario-error.png",
      ),
    });
    console.error(
      "Diagnóstico:",
      await page.locator("[role=alert]").allTextContents(),
      JSON.stringify(counts),
      unknown,
      errors,
    );
    throw error;
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
