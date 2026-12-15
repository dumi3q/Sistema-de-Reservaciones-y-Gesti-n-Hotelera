const {
  chromium,
  expect,
} = require("../SistemaHotelero.Movil/node_modules/@playwright/test");
const { readFileSync } = require("node:fs");
const { homedir } = require("node:os");
const { join } = require("node:path");
const assert = require("node:assert/strict");

/** Comprueba las pantallas web con la API local y SQL, sin interceptar respuestas ni modificar registros. */
async function main() {
  const origin = process.env.HOTEL_WEB_URL || "http://127.0.0.1:64861";
  // La publicación solo se prueba con permiso explícito y contra el sitio de este proyecto.
  const host = new URL(origin).hostname;
  assert(
    ["localhost", "127.0.0.1"].includes(host) ||
      (process.env.HOTEL_ALLOW_PUBLISHED === "1" &&
        host === "sistemahotelero-d8699.web.app"),
  );
  const accounts = JSON.parse(
    readFileSync(
      join(homedir(), "Documents/Codex/HotelHub-local/cuentas-prueba.json"),
      "utf8",
    ).replace(/^\uFEFF/, ""),
  );
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  const failures = [];
  let checked = 0;

  /** Usa el formulario real; mantiene contraseñas y tokens solamente en memoria. */
  async function login(role) {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 960 },
    });
    page.on("pageerror", () => failures.push("Error JavaScript en la página"));
    page.on("response", (response) => {
      if (response.url().includes("/api/") && response.status() >= 400) {
        failures.push(
          new URL(response.url()).pathname + ": " + response.status(),
        );
      }
    });
    await page.goto(origin + "/login");
    const name = "hotel.local." + role;
    await page.locator("#email").fill(name);
    await page.locator("#password").fill(accounts[name]);
    await page.locator("button[type=submit]").click();
    await expect(page).not.toHaveURL(/\/login(?:\?|$)/);
    return page;
  }

  /** Espera la lectura del endpoint principal antes de evaluar la pantalla renderizada. */
  async function visit(page, path, endpoint, component) {
    console.log("Revisando", path);
    const response = page.waitForResponse(
      (r) =>
        r.url().includes("/api/" + endpoint) && r.request().method() === "GET",
    );
    await page.goto(origin + path);
    assert((await response).ok(), "Consulta fallida: " + endpoint);
    await expect(page.locator(component)).toBeVisible();
    await expect(page.locator(component).locator("[role=alert]")).toHaveCount(
      0,
    );
    checked++;
  }

  try {
    const admin = await login("admin");
    for (const row of [
      ["/explorar/inicio", "Panel/Resumen", "app-dashboard"],
      [
        "/explorar/administracion/habitaciones",
        "Habitacion/Listar",
        "app-administrar-habitaciones",
      ],
      [
        "/explorar/administracion/tarifas",
        "TipoHabitacion/Listar",
        "app-administrar-tarifas",
      ],
      [
        "/explorar/administracion/menu",
        "Platillo/Listar",
        "app-administrar-menu",
      ],
      ["/explorar/reservaciones", "Reservacion/Listar", "app-reservaciones"],
      ["/explorar/huespedes", "Cliente/Listar", "app-huespedes"],
      ["/explorar/restaurante", "Mesa/Mapa", "app-restaurante"],
      ["/explorar/reportes", "Reporte/Ocupacion", "app-reportes"],
      [
        "/explorar/administracion/auditoria",
        "Auditoria/Listar",
        "app-auditoria",
      ],
      [
        "/explorar/administracion/accesos",
        "Usuarios/Listar",
        "app-administrar-accesos",
      ],
      [
        "/explorar/administracion/configuracion",
        "Configuracion/Listar",
        "app-configuracion-general",
      ],
      ["/explorar/solicitudes", "Solicitud/Listar", "app-solicitudes"],
    ])
      await visit(admin, ...row);
    await admin.close();
    const guest = await login("huesped");
    for (const row of [
      [
        "/visitar/mis-reservaciones",
        "Reservacion/Listar",
        "app-mis-reservaciones",
      ],
      ["/visitar/mis-solicitudes", "Solicitud/Propias", "app-solicitudes"],
    ])
      await visit(guest, ...row);
    await guest.goto(origin + "/explorar/administracion/accesos");
    await expect(guest).toHaveURL(/\/acceso-denegado$/);
    await guest.close();
    assert.deepEqual(failures, []);
    console.log(
      "Web con API y SQL reales:",
      checked,
      "pantallas y bloqueo administrativo del huésped: OK.",
    );
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
