const {
  chromium,
  expect,
} = require("../SistemaHotelero.Movil/node_modules/@playwright/test");
const assert = require("node:assert/strict");

/** Comprueba el catálogo público real, selección de edificio/piso y cifras del inventario sin crear reservas. */
async function main() {
  const origin = process.env.HOTEL_WEB_URL || "http://127.0.0.1:64861";
  const host = new URL(origin).hostname;
  assert(
    ["localhost", "127.0.0.1"].includes(host) ||
      (process.env.HOTEL_ALLOW_PUBLISHED === "1" &&
        host === "sistemahotelero-d8699.web.app"),
  );
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 960 },
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    const catalogResponse = page.waitForResponse((r) =>
      r.url().includes("/api/Disponibilidad/Catalogo"),
    );
    await page.goto(origin + "/visitar/habitaciones");
    const response = await catalogResponse;
    assert(response.ok());
    const raw = await response.json();
    const catalog = raw.data ?? raw;
    const view = page.locator("app-reservar");
    await expect(view.locator(".floor-button").first()).toBeEnabled();
    let floors = 0;
    for (const building of catalog.edificios) {
      await view
        .locator(".building-card")
        .filter({ hasText: building.nombre })
        .click();
      await expect(view.locator(".floor-button")).toHaveCount(
        building.cantidadPisos,
      );
      for (const level of [...new Set([1, building.cantidadPisos])]) {
        const button = view.locator(".floor-button").nth(level - 1);
        await button.focus();
        await page.keyboard.press("Enter");
        await expect(button).toHaveAttribute("aria-pressed", "true");
        const expected = catalog.habitaciones.filter(
          (r) => r.edificioCodigo === building.codigo && r.piso === level,
        );
        await expect(view.locator(".room-card")).toHaveCount(expected.length);
        const numbers = await view.locator(".room-number").allTextContents();
        assert.deepEqual(
          numbers.map((s) => s.trim()).sort(),
          expected.map((r) => String(Number(r.numero))).sort(),
        );
        await expect(view.locator(".room-panel-heading")).toContainText(
          "de " + expected.length + " disponibles",
        );
        floors++;
      }
    }
    await expect(view.locator("[role=alert]")).toHaveCount(0);
    assert.deepEqual(errors, []);
    console.log(
      "Catálogo real, edificios,",
      floors,
      "selecciones de piso por teclado y habitaciones/cantidades: OK.",
    );
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
