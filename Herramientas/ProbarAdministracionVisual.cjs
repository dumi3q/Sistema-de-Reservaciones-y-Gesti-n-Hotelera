const {
  chromium,
  expect,
} = require("../SistemaHotelero.Movil/node_modules/@playwright/test");
const assert = require("node:assert/strict");
const path = require("node:path");

/** Ensayo de administración con API interceptada; no crea cuentas ni cambia parámetros de SQL. */
async function main() {
  const origin = process.env.HOTEL_WEB_URL || "http://127.0.0.1:64861";
  assert(["localhost", "127.0.0.1"].includes(new URL(origin).hostname));
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  const errors = [],
    unknown = [],
    counts = {};
  const roles = [
    { id: 17, nombre: "Administrador", activo: true, descripcion: "Protegido" },
    { id: 23, nombre: "Recepción", activo: true, descripcion: "" },
  ];
  const users = [
    {
      id: 9001,
      personaId: 9501,
      nombreUsuario: "admin.ensayo",
      email: "admin@example.invalid",
      activo: true,
      roles: [roles[0]],
    },
  ];
  const people = [{ id: 59, nombres: "Persona", apellidos: "Disponible" }];
  const permissionCatalog = [
    {
      id: 201,
      codigo: "SOLICITUDES.ATENDER",
      descripcion: "Atender servicios",
    },
    {
      id: 202,
      codigo: "RESERVACIONES.GESTIONAR",
      descripcion: "Gestionar reservas",
    },
  ];
  const assignments = {};
  const settings = [
    ["HoraCheckOut", "12:00", true],
    ["RecargoLateCheckOutPorHora", "10", true],
    ["PrefijoReserva", "HOT", true],
    ["HorasExpiracionPendiente", "24", true],
    ["AnticipoTipo", "Porcentaje", true],
    ["AnticipoValor", "30", true],
    ["HoraCheckIn", "15:00", false],
    ["Moneda", "USD", false],
    ["ZonaHoraria", "America/Costa_Rica", false],
  ].map(([clave, valor, editable]) => ({
    clave,
    valor,
    editable,
    descripcion: clave,
  }));
  const taxes = [
    {
      id: 71,
      nombre: "IVA actual",
      ambito: 1,
      porcentaje: 13,
      vigenteDesde: "2020-01-01",
      vigenteHasta: null,
      activo: true,
    },
  ];
  let conflict = false,
    protectedReads = 0;
  async function pageFor(admin) {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 960 },
    });
    page.setDefaultTimeout(12000);
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("dialog", (dialog) => dialog.accept());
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
      const body = () => request.postDataJSON();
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
          id: admin ? 9001 : 9002,
          nombres: "Cuenta",
          apellidos: "Ensayo",
          roles: [admin ? "Administrador" : "Personal"],
          permisos: admin ? [] : ["HABITACIONES.GESTIONAR"],
        });
      if (!admin) {
        protectedReads++;
        return reply({ mensaje: "Sin permiso" }, 403);
      }
      if (method !== "GET") counts[endpoint] = (counts[endpoint] || 0) + 1;
      if (endpoint === "Usuarios/Listar") {
        const query = url.searchParams.get("buscar") || "",
          active = url.searchParams.get("soloActivos") === "true";
        const found = users.filter(
          (u) =>
            (!active || u.activo) &&
            (u.nombreUsuario + " " + u.email).includes(query),
        );
        return reply({
          pagina: 1,
          tamanoPagina: 20,
          total: found.length,
          usuarios: found,
        });
      }
      if (endpoint === "Usuarios/PersonasDisponibles")
        return reply({ pagina: 1, total: people.length, personas: people });
      if (endpoint === "Roles/Listar") return reply(roles);
      if (/^Roles\/\d+\/Permisos$/.test(endpoint)) {
        const id = Number(endpoint.split("/")[1]);
        if (method === "GET")
          return reply(
            permissionCatalog.map((p) => ({
              ...p,
              asignado: (assignments[id] || []).includes(p.id),
            })),
          );
        assert.deepEqual(body().permisoIds, [201]);
        assignments[id] = body().permisoIds;
        return route.fulfill({ status: 204 });
      }
      if (endpoint === "Roles/Crear") {
        const role = { id: 83, ...body() };
        roles.push(role);
        return reply(role, 201);
      }
      if (endpoint.startsWith("Roles/Editar/")) {
        const role = roles.find(
          (r) => r.id === Number(endpoint.split("/").at(-1)),
        );
        Object.assign(role, body());
        return reply(role);
      }
      if (endpoint === "Usuarios/Crear") {
        const data = body();
        assert(data.contrasena.length >= 12);
        assert(data.rolIds.includes(23));
        assert(Boolean(data.nuevaPersona) !== Boolean(data.personaId));
        const user = {
          id: 91 + users.length,
          personaId: data.personaId || 9601,
          nombreUsuario: data.nombreUsuario,
          email: data.email,
          activo: true,
          roles: data.rolIds.map((id) => roles.find((r) => r.id === id)),
        };
        users.push(user);
        if (data.personaId) people.splice(0, 1);
        return reply(user, 201);
      }
      if (endpoint.startsWith("Usuarios/Editar/")) {
        const data = body();
        assert(!("contrasena" in data));
        const user = users.find(
          (u) => u.id === Number(endpoint.split("/").at(-1)),
        );
        Object.assign(user, {
          nombreUsuario: data.nombreUsuario,
          email: data.email,
          roles: data.rolIds.map((id) => roles.find((r) => r.id === id)),
        });
        return route.fulfill({ status: 204 });
      }
      if (endpoint.startsWith("Usuarios/Estado/")) {
        users.find((u) => u.id === Number(endpoint.split("/").at(-1))).activo =
          body().activo;
        return route.fulfill({ status: 204 });
      }
      if (endpoint === "Configuracion/Listar") return reply(settings);
      if (endpoint === "Configuracion/GuardarGrupo") {
        if (conflict)
          return reply(
            { mensaje: "La configuración cambió desde que la consultaste." },
            409,
          );
        for (const c of body().cambios) {
          const original = settings.find((s) => s.clave === c.clave);
          assert(original.editable);
          assert.equal(c.valorEsperado, original.valor);
        }
        for (const c of body().cambios)
          settings.find((s) => s.clave === c.clave).valor = c.valor;
        return route.fulfill({ status: 204 });
      }
      if (endpoint === "Impuesto/Listar") return reply(taxes);
      if (endpoint === "Impuesto/71/CerrarVigencia") {
        taxes[0].vigenteHasta = url.searchParams.get("hasta");
        return route.fulfill({ status: 204 });
      }
      if (endpoint === "Impuesto/Crear") {
        const data = body();
        assert.equal(data.ambito, 1);
        assert(data.vigenteDesde > taxes[0].vigenteHasta);
        const tax = { id: 72, activo: true, ...data };
        taxes.push(tax);
        return reply(tax, 201);
      }
      unknown.push(method + " " + endpoint);
      return reply({ mensaje: "Contrato no previsto" }, 500);
    });
    return page;
  }
  async function login(page) {
    await page.goto(
      origin + "/login?returnUrl=/explorar/administracion/accesos",
    );
    await page.locator("#email").fill("admin.ensayo");
    await page.locator("#password").fill("solo-ensayo");
    await page.locator("button[type=submit]").click();
  }
  const page = await pageFor(true);
  try {
    await login(page);
    await page.waitForURL("**/explorar/administracion/accesos");
    const view = page.locator("app-administrar-accesos");
    await expect(
      view.getByRole("button", {
        name: "Desactivar admin.ensayo",
        exact: true,
      }),
    ).toBeDisabled();
    await view
      .getByRole("button", { name: "Roles y permisos", exact: true })
      .click();
    await view.getByRole("button", { name: "Nuevo rol", exact: true }).click();
    await view
      .getByLabel("Nombre del rol", { exact: true })
      .fill("Servicios ensayo");
    await view
      .getByRole("button", { name: "Guardar datos del rol", exact: true })
      .click();
    await view.getByRole("checkbox", { name: /SOLICITUDES.ATENDER/ }).check();
    await view
      .getByRole("button", { name: "Guardar permisos del rol", exact: true })
      .click();
    await expect(
      view.getByRole("status").filter({ hasText: "Permisos actualizados" }),
    ).toBeVisible();
    await view
      .getByLabel("Descripción del rol", { exact: true })
      .fill("Personal de servicios");
    await view
      .getByRole("checkbox", { name: "Rol activo", exact: true })
      .uncheck();
    await view
      .getByRole("button", { name: "Guardar datos del rol", exact: true })
      .click();
    await expect(
      view.getByRole("button", { name: /Servicios ensayo/ }),
    ).toContainText("Inactivo");
    await view
      .getByRole("button", { name: /Administrador.*Protegido/ })
      .click();
    await expect(
      view.getByRole("button", {
        name: "Guardar permisos del rol",
        exact: true,
      }),
    ).toBeDisabled();
    await view.getByRole("button", { name: "Usuarios", exact: true }).click();
    await view
      .getByRole("button", { name: "Nuevo usuario", exact: true })
      .click();
    await view.getByLabel("Nombres", { exact: true }).fill("Persona");
    await view.getByLabel("Apellidos", { exact: true }).fill("Nueva");
    await view
      .getByLabel("Nombre de usuario", { exact: true })
      .fill("personal.ensayo");
    await view
      .getByLabel("Correo de acceso", { exact: true })
      .fill("personal@example.invalid");
    await view
      .getByLabel("Contraseña inicial", { exact: true })
      .fill("contrasena-ensayo-123");
    await view
      .getByRole("checkbox", { name: "Recepción", exact: true })
      .check();
    await view
      .getByRole("button", { name: "Crear cuenta", exact: true })
      .click();
    await expect(
      view.getByRole("button", { name: /personal.ensayo.*personal@example/ }),
    ).toBeVisible();
    await expect(view.locator("input[type=password]")).toHaveCount(0);
    await view
      .getByLabel("Nombre de usuario", { exact: true })
      .fill("personal.editado");
    await view
      .getByRole("button", { name: "Guardar usuario", exact: true })
      .click();
    await expect(
      view.getByRole("button", {
        name: "Desactivar personal.editado",
        exact: true,
      }),
    ).toBeVisible();
    await view
      .getByRole("button", { name: "Desactivar personal.editado", exact: true })
      .click();
    await expect(
      view.getByRole("button", {
        name: "Activar personal.editado",
        exact: true,
      }),
    ).toBeVisible();
    await view
      .getByRole("button", { name: "Activar personal.editado", exact: true })
      .click();
    await view
      .getByRole("button", { name: "Nuevo usuario", exact: true })
      .click();
    await view.locator("select").first().selectOption("existing");
    await view
      .locator("select[formcontrolname=personaId]")
      .selectOption({ label: "Persona Disponible" });
    await view
      .getByLabel("Nombre de usuario", { exact: true })
      .fill("existente.ensayo");
    await view
      .getByLabel("Correo de acceso", { exact: true })
      .fill("existente@example.invalid");
    await view
      .getByLabel("Contraseña inicial", { exact: true })
      .fill("contrasena-ensayo-123");
    await view
      .getByRole("checkbox", { name: "Recepción", exact: true })
      .check();
    await view
      .getByRole("button", { name: "Crear cuenta", exact: true })
      .click();
    await expect(
      view.getByRole("button", { name: /existente.ensayo.*existente@example/ }),
    ).toBeVisible();
    assert.equal(counts["Usuarios/Crear"], 2);
    await page
      .getByRole("link", { name: "Configuración general", exact: true })
      .click();
    const config = page.locator("app-configuracion-general");
    await config.locator("select").selectOption("PrimeraNoche");
    await config
      .getByLabel("Anticipo porcentual (%)", { exact: false })
      .fill("45");
    await config
      .getByRole("button", { name: "Guardar configuración", exact: true })
      .click();
    await expect(
      config.getByRole("status").filter({ hasText: "Configuración guardada" }),
    ).toBeVisible();
    assert.equal(settings.find((s) => s.clave === "AnticipoValor").valor, "45");
    await expect(config.getByLabel("Moneda", { exact: false })).toHaveAttribute(
      "readonly",
      "",
    );
    await config
      .getByLabel("Prefijo de reservaciones", { exact: false })
      .fill("CAMBIO");
    await config
      .getByRole("button", {
        name: "Descartar cambios sin guardar",
        exact: true,
      })
      .click();
    await expect(
      config.getByLabel("Prefijo de reservaciones", { exact: false }),
    ).toHaveValue("HOT");
    conflict = true;
    await config
      .getByLabel("Prefijo de reservaciones", { exact: false })
      .fill("NUEVO");
    await config
      .getByRole("button", { name: "Guardar configuración", exact: true })
      .click();
    await expect(config.getByRole("alert")).toContainText(
      "configuración cambió",
    );
    await expect(
      config.getByRole("button", {
        name: "Guardar configuración",
        exact: true,
      }),
    ).toBeDisabled();
    conflict = false;
    await config
      .getByRole("button", { name: "Actualizar configuración", exact: true })
      .click();
    await expect(
      config.getByRole("button", {
        name: "Guardar configuración",
        exact: true,
      }),
    ).toBeEnabled();
    await config
      .getByRole("button", { name: "Impuestos y vigencias", exact: true })
      .click();
    await config
      .getByRole("button", {
        name: "Cerrar vigencia de IVA actual",
        exact: true,
      })
      .click();
    await config
      .getByLabel("Último día de vigencia", { exact: true })
      .fill("2030-12-31");
    await config
      .getByRole("button", {
        name: "Confirmar cierre de vigencia",
        exact: true,
      })
      .click();
    await expect(
      config.getByText("2020-01-01 → 2030-12-31", { exact: true }),
    ).toBeVisible();
    await config
      .getByLabel("Nombre del impuesto", { exact: true })
      .fill("IVA ensayo");
    await config
      .getByLabel("Porcentaje del impuesto", { exact: true })
      .fill("12.50");
    await config
      .getByLabel("Vigente desde", { exact: true })
      .fill("2031-01-01");
    await config
      .getByRole("button", { name: "Crear vigencia tributaria", exact: true })
      .click();
    await expect(
      config.getByRole("heading", { name: "IVA ensayo · 12.5%", exact: true }),
    ).toBeVisible();
    await page.screenshot({
      path: path.join(
        process.env.USERPROFILE,
        "Documents/Codex/HotelHub-local/administracion-configuracion.png",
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
      "Bloque 2 verificado con API controlada: cuentas nuevas/existentes, edición, estados, roles, permisos, configuración atómica, conflicto de versión, impuestos y acceso restringido.",
    );
  } catch (error) {
    await page.screenshot({
      path: path.join(
        process.env.USERPROFILE,
        "Documents/Codex/HotelHub-local/administracion-error.png",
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
