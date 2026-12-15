const {
  chromium,
  expect,
  request,
} = require("../SistemaHotelero.Movil/node_modules/@playwright/test");
const fs = require("node:fs");
const path = require("node:path");
const accounts = JSON.parse(
  fs
    .readFileSync(
      "C:/Users/evans/Documents/Codex/HotelHub-local/cuentas-prueba.json",
      "utf8",
    )
    .replace(/^\uFEFF/, ""),
);
const output = path.resolve("Documentacion/Manuales/capturas");
fs.mkdirSync(output, { recursive: true });
const origin = "https://sistemahotelero-d8699.web.app";
async function main() {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  const api = await request.newContext({
    baseURL: "https://localhost:8443/api/",
    ignoreHTTPSErrors: true,
  });
  let task, adminSession;
  const sessions = [];
  async function call(method, url, data, token) {
    const response = await api.fetch(url, {
      method,
      data,
      headers: token ? { Authorization: "Bearer " + token } : {},
    });
    const raw = await response.text();
    const body = raw ? JSON.parse(raw) : {};
    if (!response.ok() || body.success === false)
      throw Error(
        url +
          ": " +
          response.status() +
          " " +
          (body.error ?? body.mensaje ?? ""),
      );
    return body.data ?? body;
  }
  try {
    adminSession = await call("POST", "Auth/login", {
      nombreUsuario: "hotel.local.admin",
      contrasena: accounts["hotel.local.admin"],
    });
    sessions.push(adminSession);
    const token = adminSession.token;
    const workers = await call("GET", "Solicitud/Personal", undefined, token);
    const worker = workers.find(
      (w) =>
        w.nombreUsuario === "hotel.local.camarista" ||
        /camarista/i.test(w.nombre),
    );
    // Resuelve el identificador por el perfil real si el catálogo no incluye el nombre de usuario.
    const workerSession = await call("POST", "Auth/login", {
      nombreUsuario: "hotel.local.camarista",
      contrasena: accounts["hotel.local.camarista"],
    });
    sessions.push(workerSession);
    const profile = await call(
      "GET",
      "Auth/perfil",
      undefined,
      workerSession.token,
    );
    const rooms = await call("GET", "Solicitud/Habitaciones", undefined, token);
    const types = await call("GET", "Solicitud/Tipos", undefined, token);
    task = await call(
      "POST",
      "Solicitud/Crear",
      {
        habitacionId: rooms[0].habitacionId,
        tipoSolicitudId: types[0].id,
        descripcion: "PRUEBA-MANUAL: revisar y reponer toallas. " + Date.now(),
        prioridad: 2,
      },
      token,
    );
    task = await call(
      "PATCH",
      "Solicitud/Asignar/" + task.id,
      {
        asignadoAUsuarioId: profile.id,
        comentario: "Ensayo web autorizado para el manual",
        versionEsperada: task.version,
      },
      token,
    );
    for (const role of ["admin", "mesero", "camarista", "huesped"]) {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 1000 },
      });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("response", (r) => {
        if (r.url().includes("/api/") && r.status() >= 400)
          errors.push(new URL(r.url()).pathname + ": " + r.status());
      });
      await page.goto(origin + "/login");
      await expect(page.locator("#email")).toBeVisible();
      await page.waitForTimeout(2200);
      await page.screenshot({ path: path.join(output, "login.png") });
      await page.locator("#email").fill("hotel.local." + role);
      await page.locator("#password").fill(accounts["hotel.local." + role]);
      await page.locator("button[type=submit]").click();
      const target =
        role === "admin"
          ? "/explorar/inicio"
          : role === "mesero"
            ? "/explorar/restaurante"
            : role === "camarista"
              ? "/explorar/solicitudes"
              : "/visitar/mi-perfil";
      await expect(page).toHaveURL(origin + target);
      await expect(page.locator("app-layout")).toBeVisible();
      if (role === "mesero") {
        await expect(page.locator("app-restaurante")).toBeVisible();
        await expect(page.locator("app-restaurante [role=alert]")).toHaveCount(
          0,
        );
        await expect(page.locator('nav a[href="/explorar/caja"]')).toHaveCount(
          0,
        );
        await expect(
          page.locator('nav a[href="/explorar/reservaciones"]'),
        ).toHaveCount(0);
        await expect(
          page.locator('nav a[href="/explorar/restaurante"]'),
        ).toBeVisible();
      }
      if (role === "camarista") {
        const view = page.locator("app-solicitudes");
        await expect(
          view.getByRole("heading", { name: "Mis solicitudes asignadas" }),
        ).toBeVisible();
        const card = view
          .locator("article.request")
          .filter({ hasText: "#" + task.id + " ·" });
        await expect(card).toBeVisible();
        await page.waitForTimeout(2200);
        await page.screenshot({
          path: path.join(output, "camarista-asignadas.png"),
          fullPage: true,
        });
        await card
          .getByRole("button", { name: "Iniciar trabajo", exact: true })
          .click();
        await expect(
          card.getByRole("button", { name: "Completar trabajo", exact: true }),
        ).toBeVisible();
        await card
          .locator("textarea")
          .fill("Ensayo web finalizado; sin cambios de disponibilidad.");
        await card
          .getByRole("button", { name: "Completar trabajo", exact: true })
          .click();
        await expect(view.getByRole("status")).toContainText(
          "Trabajo completado",
        );
        await expect(
          page.locator('nav a[href="/explorar/restaurante"]'),
        ).toHaveCount(0);
        await expect(page.locator('nav a[href="/explorar/caja"]')).toHaveCount(
          0,
        );
      }
      await page.waitForTimeout(2200);
      await page.screenshot({
        path: path.join(output, role + ".png"),
        fullPage: true,
      });
      console.log(
        role + ": entrada, menú y carga correctos. Errores: " + errors.length,
      );
      if (errors.length) throw Error(errors.join(";"));
      await page
        .getByRole("button", { name: "Cerrar sesión", exact: true })
        .click();
      await context.close();
    }
    const publicPage = await browser.newPage({
      viewport: { width: 1440, height: 1000 },
    });
    await publicPage.goto(origin + "/visitar/habitaciones");
    await expect(publicPage.locator(".room-card").first()).toBeVisible();
    await publicPage.locator(".room-card").first().click();
    await publicPage.locator("details.room-more summary").click();
    await expect(publicPage.locator(".photo-frame img")).toBeVisible();
    await publicPage.waitForTimeout(2200);
    await publicPage.screenshot({
      path: path.join(output, "habitaciones.png"),
      fullPage: true,
    });
    await publicPage.close();
  } finally {
    if (task && adminSession) {
      const t = await call(
        "GET",
        "Solicitud/Obtener/" + task.id,
        undefined,
        adminSession.token,
      );
      if (t.estado < 4)
        await call(
          "PATCH",
          "Solicitud/Cancelar/" + t.id,
          {
            comentario: "Cierre de ensayo de manual",
            versionEsperada: t.version,
          },
          adminSession.token,
        );
    }
    for (const session of sessions)
      await call("POST", "Auth/logout", { refreshToken: session.refreshToken });
    await api.dispose();
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});

