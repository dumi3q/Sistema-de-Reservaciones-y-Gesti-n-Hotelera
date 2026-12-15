const {
  chromium,
  expect,
} = require("../SistemaHotelero.Movil/node_modules/@playwright/test");
const assert = require("node:assert/strict");
const path = require("node:path");

/** Prueba de consulta con API controlada: no genera pagos, reservas ni eventos en SQL. */
async function main() {
  const origin = process.env.HOTEL_WEB_URL || "http://127.0.0.1:64861";
  assert(["localhost", "127.0.0.1"].includes(new URL(origin).hostname));
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "America/Costa_Rica",
  });
  const tomorrow = new Date(Date.parse(today + "T12:00:00Z") + 86400000)
    .toISOString()
    .slice(0, 10);
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  const errors = [],
    unknown = [],
    reads = [];
  let failOccupancy = false;
  async function pageFor(admin) {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 960 },
    });
    page.setDefaultTimeout(12000);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/api/**", async (route) => {
      const request = route.request(),
        url = new URL(request.url()),
        endpoint = url.pathname.replace("/api/", "");
      const reply = (data, status = 200) =>
        route.fulfill({
          status,
          contentType: "application/json",
          body: JSON.stringify(data),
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
          id: admin ? 9001 : 9002,
          nombres: "Personal",
          apellidos: "Ensayo",
          roles: admin ? ["Administrador"] : ["Reportes"],
          permisos: admin ? [] : ["REPORTES.VER"],
        });
      reads.push({
        admin,
        endpoint,
        query: Object.fromEntries(url.searchParams),
      });
      if (endpoint === "Panel/Resumen") {
        assert(admin);
        const from = url.searchParams.get("desde"),
          until = url.searchParams.get("hasta");
        assert.equal((Date.parse(until) - Date.parse(from)) / 86400000, 42);
        const events = [
          {
            lineaId: 17,
            reservacionId: 44,
            codigoReserva: "HOT-44",
            cliente: "María Ensayo",
            habitacion: "A-101",
            personas: 2,
            fecha: today,
            tipo: "Llegada",
            registroUtc: null,
          },
          {
            lineaId: 18,
            reservacionId: 45,
            codigoReserva: "HOT-45",
            cliente: "Juan Ensayo",
            habitacion: "B-201",
            personas: 1,
            fecha: today,
            tipo: "Salida",
            registroUtc: null,
          },
        ].filter((e) => e.fecha >= from && e.fecha < until);
        return reply({
          consultadoUtc: new Date().toISOString(),
          hoy: today,
          totalHabitaciones: 27,
          huespedesAlojados: 11,
          porEstado: [15, 3, 5, 2, 1, 1, 0].map((cantidad, i) => ({
            estado: i + 1,
            cantidad,
          })),
          edificios: [
            {
              id: 91,
              codigo: "A",
              nombre: "Edificio A",
              total: 18,
              disponibles: 10,
            },
            {
              id: 92,
              codigo: "B",
              nombre: "Edificio B",
              total: 9,
              disponibles: 5,
            },
          ],
          movimientos: events,
        });
      }
      if (endpoint === "Habitacion/Listar" || endpoint === "Amenidad/Listar")
        return reply([]);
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
      if (endpoint === "TipoHabitacion/Listar")
        return reply([{ id: 41, nombre: "Doble", activo: true }]);
      if (endpoint === "Reporte/Ocupacion") {
        if (failOccupancy)
          return reply({ mensaje: "No se pudo consultar el informe." }, 503);
        return reply({
          desde: url.searchParams.get("desde"),
          hasta: url.searchParams.get("hasta"),
          dias: 1,
          habitaciones: 27,
          nochesVendibles: 26,
          nochesOcupadas: 9,
          nochesBloqueadas: 1,
          porcentajeOcupacion: 34.62,
          porDia: [
            {
              fecha: today,
              vendibles: 26,
              ocupadas: 9,
              bloqueadas: 1,
              porcentaje: 34.62,
            },
          ],
          porTipo: [
            {
              id: 41,
              nombre: "Doble",
              habitaciones: 27,
              nochesVendibles: 26,
              nochesOcupadas: 9,
              porcentaje: 34.62,
            },
          ],
          porEdificio: [
            {
              id: 91,
              nombre: "=EDIFICIO(1)",
              habitaciones: 27,
              nochesVendibles: 26,
              nochesOcupadas: 9,
              porcentaje: 34.62,
            },
          ],
        });
      }
      if (endpoint === "Reporte/Reservaciones")
        return reply({
          desde: today,
          hasta: tomorrow,
          total: 4,
          canceladas: 1,
          tasaCancelacion: 25,
          nochesVendidas: 4,
          ingresos: 400,
          tarifaPromedioNoche: 90,
          estanciaPromedioNoches: 2,
          porEstado: [
            { estado: 1, nombre: "PendientePago", cantidad: 1 },
            { estado: 2, nombre: "Confirmada", cantidad: 1 },
            { estado: 4, nombre: "Finalizada", cantidad: 1 },
            { estado: 5, nombre: "Cancelada", cantidad: 1 },
          ],
          porTipo: [
            {
              tipoHabitacionId: 41,
              nombre: "Doble",
              habitaciones: 2,
              noches: 4,
              ingresos: 400,
            },
          ],
        });
      if (endpoint === "Reportes/Financiero") {
        assert(admin);
        assert.equal(url.searchParams.get("hasta"), today);
        return reply({
          desde: today,
          hasta: today,
          totalCobrado: 250,
          totalDevuelto: 25,
          cobroNeto: 225,
          totalFacturado: 200,
          porDia: [{ fecha: today, cobrado: 250, devuelto: 25 }],
          porMetodo: [
            { metodoPago: 1, cantidad: 2, cobrado: 150, devuelto: 25 },
            { metodoPago: 2, cantidad: 1, cobrado: 100, devuelto: 0 },
          ],
        });
      }
      if (endpoint === "Reportes/Restaurante") {
        assert(admin);
        return reply({
          desde: today,
          hasta: today,
          cantidadPedidos: 3,
          cantidadEntregados: 2,
          importeEntregado: 60,
          porEstado: [
            { estado: 6, cantidad: 2, importe: 60 },
            { estado: 7, cantidad: 1, importe: 20 },
          ],
        });
      }
      if (endpoint === "Auditoria/Listar") {
        assert(admin);
        const p = Number(url.searchParams.get("pagina")),
          size = 20;
        const records = Array.from({ length: p === 2 ? 1 : size }, (_, i) => ({
          id: 100 - ((p - 1) * 20 + i),
          usuarioId: 9001,
          nombreUsuario: "=ADMIN(1)",
          accion: "EDITAR",
          entidad: "Usuario",
          entidadId: String(17 + i),
          fechaUtc: today + "T16:00:00Z",
          resultado: 1,
          datosNoSensibles: '{"observacion":"Ensayo"}',
        }));
        return reply({
          pagina: p,
          tamanoPagina: size,
          total: 21,
          registros: records,
          entidades: ["Usuario"],
          acciones: ["EDITAR"],
        });
      }
      unknown.push(endpoint);
      return reply({ mensaje: "Contrato inesperado" }, 500);
    });
    return page;
  }
  async function login(page, destination) {
    await page.goto(origin + "/login?returnUrl=" + destination);
    await page.locator("#email").fill("ensayo.local");
    await page.locator("#password").fill("solo-ensayo");
    await page.locator("button[type=submit]").click();
  }
  async function downloadText(page, button) {
    const pending = page.waitForEvent("download");
    await button.click();
    const download = await pending,
      stream = await download.createReadStream();
    let text = "";
    for await (const part of stream) text += part.toString("utf8");
    return { name: download.suggestedFilename(), text };
  }
  const page = await pageFor(true);
  try {
    await login(page, "/explorar/inicio");
    await page.waitForURL("**/explorar/inicio");
    const panel = page.locator("app-dashboard");
    await expect(
      panel
        .locator(".metric-card")
        .filter({ hasText: "Huéspedes alojados" })
        .locator("strong"),
    ).toHaveText("11");
    await expect(
      panel.getByText("María Ensayo", { exact: false }),
    ).toBeVisible();
    await panel
      .getByRole("button", { name: new RegExp("^" + tomorrow) })
      .click();
    await expect(
      panel.getByText("No hay llegadas confirmadas para este día.", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      panel
        .locator(".metric-card")
        .filter({ hasText: "Huéspedes alojados" })
        .locator("strong"),
    ).toHaveText("11");
    await panel
      .getByRole("button", { name: "Volver a hoy", exact: true })
      .click();
    await expect(
      panel.getByText("María Ensayo", { exact: false }),
    ).toBeVisible();
    await panel
      .getByRole("button", { name: "Mes siguiente", exact: true })
      .click();
    await expect(
      panel.getByRole("button", { name: "Volver a hoy", exact: true }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Reportes", exact: true }).click();
    const report = page.locator("app-reportes");
    await expect(
      report
        .locator(".metric")
        .filter({ hasText: "Ocupación reservada" })
        .locator("strong"),
    ).toHaveText("34.62%");
    await report
      .locator("select")
      .first()
      .selectOption({ label: "Edificio A" });
    const filtered = page.waitForResponse(
      (response) =>
        response.url().includes("/Reporte/Ocupacion?") &&
        new URL(response.url()).searchParams.get("edificioId") === "91",
    );
    await report
      .getByRole("button", { name: "Consultar reporte", exact: true })
      .click();
    await filtered;
    await expect(report.getByRole("status")).toHaveText("Reporte actualizado.");
    assert.equal(
      reads.filter((r) => r.endpoint === "Reporte/Ocupacion").at(-1).query
        .edificioId,
      "91",
    );
    const csv = await downloadText(
      page,
      report.getByRole("button", { name: "Exportar CSV", exact: true }),
    );
    assert(csv.name.endsWith(".csv"));
    assert(csv.text.includes('"\'=EDIFICIO(1)"'));
    assert(csv.text.includes("34.62"));
    await page.emulateMedia({ media: "print" });
    await expect(page.locator(".sidebar")).toBeHidden();
    await expect(report.locator(".report-filters")).toBeHidden();
    await page.emulateMedia({ media: "screen" });
    await report
      .getByRole("button", { name: "Reservaciones", exact: true })
      .click();
    await expect(
      report
        .locator(".metric")
        .filter({ hasText: "Ingresos de hospedaje" })
        .locator("strong"),
    ).toContainText("400.00");
    await report.getByRole("button", { name: "Finanzas", exact: true }).click();
    await expect(
      report
        .locator(".metric")
        .filter({ hasText: "Cobro neto" })
        .locator("strong"),
    ).toContainText("225.00");
    await expect(
      report.getByRole("heading", { name: "Por método de pago", exact: true }),
    ).toBeVisible();
    await report
      .getByRole("button", { name: "Restaurante", exact: true })
      .click();
    await expect(
      report
        .locator(".metric")
        .filter({ hasText: "Importe entregado" })
        .locator("strong"),
    ).toContainText("60.00");
    await report
      .getByRole("button", { name: "Ocupación", exact: true })
      .click();
    await expect(report.getByRole("status")).toHaveText("Reporte actualizado.");
    await expect(report.locator("select").first()).toHaveValue("91");
    failOccupancy = true;
    await report
      .getByRole("button", { name: "Consultar reporte", exact: true })
      .click();
    await expect(report.getByRole("alert")).toContainText(
      "No se pudo consultar",
    );
    await expect(
      report.getByRole("button", { name: "Exportar CSV", exact: true }),
    ).toBeDisabled();
    await expect(report.locator(".metric")).toHaveCount(0);
    failOccupancy = false;
    await report
      .getByRole("button", { name: "Consultar reporte", exact: true })
      .click();
    await expect(
      report.getByRole("button", { name: "Exportar CSV", exact: true }),
    ).toBeEnabled();
    await page.screenshot({
      path: path.join(
        process.env.USERPROFILE,
        "Documents/Codex/HotelHub-local/informacion-reportes.png",
      ),
    });
    await page
      .getByRole("link", { name: "Administración", exact: true })
      .click();
    // Este recorrido no prueba inventario: solo usa el enlace de auditoría del menú administrativo.
    await page.getByRole("link", { name: "Auditoría", exact: true }).click();
    const audit = page.locator("app-auditoria");
    await expect(audit.getByRole("status")).toContainText(
      "21 eventos encontrados",
    );
    await audit
      .getByRole("searchbox", {
        name: "Buscar usuario u operación",
        exact: true,
      })
      .fill("admin");
    const appliedAudit = page.waitForResponse(
      (response) =>
        response.url().includes("/Auditoria/Listar?") &&
        new URL(response.url()).searchParams.get("buscar") === "admin",
    );
    await audit
      .getByRole("button", { name: "Consultar bitácora", exact: true })
      .click();
    await appliedAudit;
    await expect(audit.getByRole("status")).toContainText("Página 1");
    await audit
      .getByRole("searchbox", {
        name: "Buscar usuario u operación",
        exact: true,
      })
      .fill("sin-aplicar");
    await audit.getByRole("button", { name: "Siguiente", exact: true }).click();
    await expect(audit.getByRole("status")).toContainText("Página 2");
    assert.equal(
      reads.filter((r) => r.endpoint === "Auditoria/Listar").at(-1).query
        .buscar,
      "admin",
    );
    const auditCsv = await downloadText(
      page,
      audit.getByRole("button", { name: "Exportar página CSV", exact: true }),
    );
    assert(auditCsv.name.includes("pagina-2"));
    assert(auditCsv.text.includes('"\'=ADMIN(1)"'));
    assert(!auditCsv.text.includes("observacion"));
    await page.screenshot({
      path: path.join(
        process.env.USERPROFILE,
        "Documents/Codex/HotelHub-local/informacion-auditoria.png",
      ),
    });
    const worker = await pageFor(false);
    await login(worker, "/explorar/reportes");
    await worker.waitForURL("**/explorar/reportes");
    await expect(worker.locator("app-reportes .metric")).toHaveCount(4);
    await expect(
      worker
        .locator("app-reportes")
        .getByRole("button", { name: "Finanzas", exact: true }),
    ).toHaveCount(0);
    const denied = await pageFor(false);
    await login(denied, "/explorar/administracion/auditoria");
    await denied.waitForURL("**/acceso-denegado");
    assert(
      !reads.some(
        (r) =>
          !r.admin &&
          [
            "Auditoria/Listar",
            "Reportes/Financiero",
            "Reportes/Restaurante",
            "Panel/Resumen",
          ].includes(r.endpoint),
      ),
    );
    await worker.close();
    await denied.close();
    assert.deepEqual(errors, []);
    assert.deepEqual(unknown, []);
    console.log(
      "Bloque 3 verificado con API controlada: panel actual/agenda, cuatro reportes, fechas, filtros, CSV seguro, impresión, errores, auditoría paginada y permisos.",
    );
  } catch (error) {
    await page.screenshot({
      path: path.join(
        process.env.USERPROFILE,
        "Documents/Codex/HotelHub-local/informacion-error.png",
      ),
    });
    console.error(
      "Diagnóstico:",
      await page.locator("[role=alert]").allTextContents(),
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
