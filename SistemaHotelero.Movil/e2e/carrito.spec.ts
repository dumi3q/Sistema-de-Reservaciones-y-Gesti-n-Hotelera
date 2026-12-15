import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import type { RestaurantOrderDetail } from '../../ContratosFrontend/restaurante.models';

/** Pruebas de interfaz con todas las llamadas API interceptadas; no generan pedidos ni cargos en SQL. */
async function setup(page: Page, options: { active?: boolean; lose?: boolean } = {}) {
  const orders: RestaurantOrderDetail[] = [];
  let creates = 0,
    edits = 0,
    cancels = 0;
  const unknown: string[] = [],
    errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/api/**', async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      path = url.pathname.replace('/api/', '');
    const reply = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (path === 'Platillo/Listar')
      return reply([
        {
          id: 8,
          categoriaId: 3,
          categoriaNombre: 'Sopas',
          nombre: 'Sopa de ensayo',
          descripcion: 'Preparación de prueba',
          precio: 10,
          disponible: true,
          imagenUrl: null,
          tiempoPreparacionMinutos: 15,
        },
      ]);
    if (path === 'Auth/login')
      return reply({
        token: 'ensayo',
        refreshToken: 'ensayo',
        expiraUtc: new Date(Date.now() + 3600000).toISOString(),
        refreshExpiraUtc: new Date(Date.now() + 86400000).toISOString(),
      });
    if (path === 'Auth/perfil')
      return reply({
        id: 9001,
        clienteId: 7,
        nombres: 'Huésped',
        apellidos: 'Ensayo',
        nombreUsuario: 'huesped.ensayo',
        roles: ['Huesped'],
        permisos: [
          'PERFIL.PROPIO',
          'PEDIDOS.PROPIOS',
          'RESERVACIONES.PROPIAS',
          'HABITACIONES.LEER',
          'SOLICITUDES.PROPIAS',
        ],
      });
    if (path === 'PedidoRestaurante/MisEstadias')
      return reply(
        options.active === false
          ? []
          : [{ estadiaId: 3, clienteId: 7, cuentaId: 9, habitacion: '101', edificio: 'Jardín' }],
      );
    if (path === 'PedidoRestaurante/Listar') {
      expect(url.searchParams.get('propios')).toBe('true');
      expect(url.searchParams.get('modalidad')).toBe('1');
      return reply([...orders].reverse());
    }
    if (path === 'PedidoRestaurante/Cotizar') {
      const lines = req.postDataJSON().detalles as { platilloId: number; cantidad: number }[];
      const subtotal = lines.reduce((sum, line) => sum + 10 * line.cantidad, 0);
      return reply({ subtotal, impuestos: subtotal * 0.13, total: subtotal * 1.13, detalles: [] });
    }
    if (path === 'PedidoRestaurante/Crear') {
      creates++;
      const body = req.postDataJSON() as {
        clienteId: number;
        cuentaId: number;
        estadiaId: number;
        modalidad: number;
        totalEsperado: number;
        instrucciones: string | null;
        detalles: { platilloId: number; cantidad: number; instrucciones: string | null }[];
      };
      expect(body.clienteId).toBe(7);
      expect(body.cuentaId).toBe(9);
      expect(body.estadiaId).toBe(3);
      expect(body.modalidad).toBe(1);
      expect(body.totalEsperado).toBeCloseTo(body.detalles[0]!.cantidad * 11.3);
      const order: RestaurantOrderDetail = {
        id: 900 + creates,
        cuentaId: 9,
        modalidad: 1,
        estadoPedido: 1,
        fechaPedidoUtc: new Date().toISOString(),
        ubicacionEntrega: 'Jardín · Habitación 101',
        total: body.totalEsperado,
        instrucciones: body.instrucciones,
        detalles: body.detalles.map((l) => ({
          ...l,
          platillo: 'Sopa de ensayo',
          precioUnitario: 10,
          total: l.cantidad * 11.3,
        })),
        historial: [],
      };
      orders.push(order);
      if (options.lose) return route.abort('failed');
      return reply({ id: order.id, total: order.total }, 201);
    }
    if (path.startsWith('PedidoRestaurante/Consultar/'))
      return reply(orders.find((o) => o.id === Number(path.split('/').pop())));
    if (path.startsWith('PedidoRestaurante/Editar/')) {
      edits++;
      const body = req.postDataJSON() as {
        totalEsperado: number;
        instrucciones: string | null;
        detalles: { platilloId: number; cantidad: number; instrucciones: string | null }[];
      };
      const order = orders.find((o) => o.id === Number(path.split('/').pop()))!;
      order.total = body.totalEsperado;
      order.instrucciones = body.instrucciones;
      order.detalles = body.detalles.map((l) => ({
        ...l,
        platillo: 'Sopa de ensayo',
        precioUnitario: 10,
        total: l.cantidad * 11.3,
      }));
      return route.fulfill({ status: 204 });
    }
    if (path.startsWith('PedidoRestaurante/Cancelar/')) {
      cancels++;
      expect(req.postDataJSON().motivo).toBe('Cambio de planes');
      orders.find((o) => o.id === Number(path.split('/').pop()))!.estadoPedido = 7;
      return route.fulfill({ status: 204 });
    }
    unknown.push(path);
    return reply({ mensaje: 'Contrato inesperado' }, 500);
  });
  return {
    get creates() {
      return creates;
    },
    get edits() {
      return edits;
    },
    get cancels() {
      return cancels;
    },
    unknown,
    errors,
  };
}

/** Comprueba la carta anónima y conserva la selección durante el login requerido por el carrito. */
async function cartFromGuest(page: Page) {
  await page.goto('/app/dining', { waitUntil: 'domcontentloaded' });
  await page.locator('app-dining ion-segment-button[value=habitacion]').click();
  await expect(
    page.locator('app-dining').getByRole('heading', { name: 'Disfruta sin salir.', exact: true }),
  ).toBeVisible();
  await page.locator('app-dining').getByRole('button', { name: 'Agregar Sopa de ensayo', exact: true }).click();
  await expect(page.locator('app-dining ion-footer')).toContainText('1 en carrito');
  await page.locator('app-dining').getByRole('link', { name: 'Ver carrito', exact: true }).click();
  await expect(page).toHaveURL(/\/login\?/);
  await page.locator('ion-input[name=username] input').fill('huesped.ensayo');
  await page.locator('ion-input[name=password] input').fill('solo-ensayo');
  await page.locator('ion-button[type=submit]').click();
  await expect(page).toHaveURL(/\/app\/cart$/);
  await expect(page.locator('app-cart').getByRole('heading', { name: 'Sopa de ensayo', exact: true })).toBeVisible();
}

test('huésped: carta, acceso con carrito conservado, envío, edición y cancelación reales según contrato', async ({
  page,
}) => {
  const backend = await setup(page);
  await cartFromGuest(page);
  await page.locator('app-cart ion-textarea').first().locator('textarea').fill('Sin sal');
  await page.locator('app-cart').getByRole('button', { name: 'Calcular total con impuestos', exact: true }).click();
  await expect(page.locator('app-cart').getByLabel('Cotización del pedido')).toContainText('$11.30');
  expect(backend.creates).toBe(0);
  await page
    .locator('app-cart')
    .getByRole('button', { name: /Confirmar y enviar pedido/ })
    .click();
  await expect(page.locator('app-cart').getByRole('status').filter({ hasText: 'Pedido #901 enviado' })).toBeVisible();
  expect(backend.creates).toBe(1);
  await page.locator('app-cart').getByRole('link', { name: 'Ver pedido #901', exact: true }).click();
  await expect(page.locator('app-order-detail').getByText('Nota: Sin sal', { exact: true })).toBeVisible();
  await expect(page.locator('app-order-detail').getByRole('button', { name: /Pasar a|Confirmar entrega/ })).toHaveCount(
    0,
  );
  await page.locator('app-order-detail').getByRole('button', { name: 'Editar pedido', exact: true }).click();
  await page.locator('app-cart').getByRole('button', { name: 'Agregar Sopa de ensayo', exact: true }).click();
  await page.locator('app-cart').getByRole('button', { name: 'Calcular total con impuestos', exact: true }).click();
  await page
    .locator('app-cart')
    .getByRole('button', { name: /Confirmar cambios del pedido/ })
    .click();
  await expect(
    page.locator('app-cart').getByRole('status').filter({ hasText: 'Pedido #901 actualizado' }),
  ).toBeVisible();
  expect(backend.edits).toBe(1);
  expect(backend.creates).toBe(1);
  await page.locator('app-cart').getByRole('link', { name: 'Ver pedido #901', exact: true }).click();
  await page.locator('app-order-detail').getByRole('button', { name: 'Cancelar pedido', exact: true }).click();
  await page.locator('ion-alert textarea').fill('Cambio de planes');
  await page.locator('ion-alert').getByRole('button', { name: 'Confirmar cancelación', exact: true }).click();
  await expect(page.locator('app-order-detail ion-badge')).toHaveText('Cancelado');
  expect(backend.cancels).toBe(1);
  expect(backend.unknown).toEqual([]);
  expect(backend.errors).toEqual([]);
});

test('huésped sin check-in: no puede enviar un pedido', async ({ page }) => {
  const backend = await setup(page, { active: false });
  await cartFromGuest(page);
  await expect(
    page
      .locator('app-cart')
      .getByText('Necesitás una estadía con check-in registrado para enviar el pedido.', { exact: true }),
  ).toBeVisible();
  await expect(
    page.locator('app-cart').getByRole('button', { name: 'Calcular total con impuestos', exact: true }),
  ).toBeDisabled();
  expect(backend.creates).toBe(0);
  expect(backend.unknown).toEqual([]);
});

test('huésped: una respuesta perdida bloquea el reenvío y permite revisar el pedido registrado', async ({ page }) => {
  const backend = await setup(page, { lose: true });
  await cartFromGuest(page);
  await page.locator('app-cart').getByRole('button', { name: 'Calcular total con impuestos', exact: true }).click();
  await page
    .locator('app-cart')
    .getByRole('button', { name: /Confirmar y enviar pedido/ })
    .click();
  await expect(
    page.locator('app-cart').getByRole('heading', { name: 'Revisá si el pedido ya se registró' }),
  ).toBeVisible();
  await expect(
    page.locator('app-cart').getByRole('button', { name: 'Calcular total con impuestos', exact: true }),
  ).toBeDisabled();
  await page.locator('app-cart').getByRole('button', { name: 'Actualizar historial', exact: true }).click();
  await expect(page.locator('app-cart').getByRole('link', { name: 'Ver pedido #901', exact: true })).toBeVisible();
  expect(backend.creates).toBe(1);
  expect(backend.unknown).toEqual([]);
  expect(backend.errors).toEqual([]);
});
