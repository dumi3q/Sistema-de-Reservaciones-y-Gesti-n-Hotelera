import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import type { RestaurantOrderDetail } from '../../ContratosFrontend/restaurante.models';

/** API interceptada de esta prueba: no crea visitas, pedidos ni cargos en SQL. */
async function setup(page: Page, loseResponse = false) {
  let visitState = 1,
    paid = false,
    creates = 0;
  let order: RestaurantOrderDetail | null = null;
  const errors: string[] = [],
    unknown: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/api/**', async (route) => {
    const request = route.request(),
      url = new URL(request.url()),
      path = url.pathname.replace('/api/', '');
    const reply = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (path === 'Auth/login')
      return reply({
        token: 'ensayo-local',
        refreshToken: 'ensayo-local',
        expiraUtc: new Date(Date.now() + 3600000).toISOString(),
        refreshExpiraUtc: new Date(Date.now() + 86400000).toISOString(),
      });
    if (path === 'Auth/perfil')
      return reply({
        id: 9001,
        nombres: 'Mesero',
        apellidos: 'Ensayo',
        nombreUsuario: 'mesero.ensayo',
        roles: ['Restaurante'],
        permisos: ['PEDIDOS.GESTIONAR'],
      });
    if (path === 'Mesa/Mapa')
      return reply({
        consultadoUtc: new Date().toISOString(),
        mesas: [
          {
            id: 10,
            numero: 'R1',
            capacidad: 4,
            ubicacion: 1,
            estado:
              visitState === 4
                ? 'Libre'
                : visitState === 1
                  ? 'Reservada'
                  : !order || order.estadoPedido < 3
                    ? 'Por tomar orden'
                    : order.estadoPedido === 3
                      ? 'En preparación'
                      : order.estadoPedido < 6
                        ? 'Listo para servir'
                        : paid
                          ? 'Atendida'
                          : 'Por cobrar',
            reservacionMesaId: visitState === 4 ? null : 70,
            clienteNombre: 'Titular de ensayo',
            personas: visitState === 4 ? 0 : 2,
            minutos: 5,
            cuentaIds: order ? [90] : [],
            saldo: order && !paid ? 11.3 : 0,
          },
        ],
      });
    if (path === 'ReservacionMesa/Listar')
      return reply([
        {
          reservacionMesaId: 70,
          mesaId: 10,
          mesa: 'R1',
          clienteId: 7,
          clienteNombre: 'Titular de ensayo',
          fechaInicioUtc: new Date(Date.now() - 60000).toISOString(),
          fechaFinUtc: new Date(Date.now() + 3600000).toISOString(),
          cantidadPersonas: 2,
          estado: visitState,
          observaciones: null,
        },
      ]);
    if (path === 'ReservacionMesa/Servicio/70') {
      const body = request.postDataJSON() as { estado: number; estadoEsperado: number };
      expect(body.estadoEsperado).toBe(visitState);
      if (body.estado === 4 && !paid)
        return reply({ mensaje: 'La visita tiene saldo pendiente. Registrá el pago en caja.' }, 409);
      visitState = body.estado;
      return route.fulfill({ status: 204 });
    }
    if (path === 'Platillo/Listar')
      return reply([
        {
          id: 8,
          categoriaId: 1,
          categoriaNombre: 'Entradas',
          nombre: 'Sopa de ensayo',
          descripcion: 'Prueba',
          precio: 10,
          disponible: true,
          imagenUrl: null,
          tiempoPreparacionMinutos: 10,
        },
      ]);
    if (path === 'PedidoRestaurante/Cotizar') {
      expect(request.postDataJSON().detalles).toEqual([{ platilloId: 8, cantidad: 1, instrucciones: null }]);
      return reply({ subtotal: 10, impuestos: 1.3, total: 11.3, detalles: [] });
    }
    if (path === 'PedidoRestaurante/CrearMesa/70') {
      creates++;
      const body = request.postDataJSON() as Record<string, unknown>;
      expect(body['totalEsperado']).toBe(11.3);
      expect(body).not.toHaveProperty('clienteId');
      expect(body).not.toHaveProperty('cuentaId');
      order = {
        id: 901,
        cuentaId: 90,
        modalidad: 2,
        estadoPedido: 1,
        fechaPedidoUtc: new Date().toISOString(),
        ubicacionEntrega: 'Mesa R1',
        total: 11.3,
        instrucciones: null,
        detalles: [{ platilloId: 8, platillo: 'Sopa de ensayo', cantidad: 1, precioUnitario: 10, total: 11.3 }],
        historial: [],
      };
      if (loseResponse) return route.abort('failed');
      return reply({ id: 901, cuentaId: 90 }, 201);
    }
    if (path === 'PedidoRestaurante/Listar') return reply(order ? [order] : []);
    if (path === 'PedidoRestaurante/Consultar/901') return reply(order);
    if (path === 'PedidoRestaurante/CambiarEstado/901') {
      expect(Number(url.searchParams.get('estadoEsperado'))).toBe(order!.estadoPedido);
      order!.estadoPedido = Number(url.searchParams.get('estado'));
      return reply(order);
    }
    unknown.push(path);
    return reply({ mensaje: 'Contrato no interceptado' }, 500);
  });
  return {
    get creates() {
      return creates;
    },
    settle: () => {
      paid = true;
    },
    errors,
    unknown,
  };
}

/** Inicia la sesión simulada y abre la ficha de una mesa real según el contrato. */
async function arrive(page: Page) {
  await page.goto('/login');
  await page.locator('ion-input[name=username] input').fill('mesero.ensayo');
  await page.locator('ion-input[name=password] input').fill('solo-ensayo');
  await page.locator('ion-button[type=submit]').click();
  await expect(page).toHaveURL(/\/app\/waiter$/);
  await page.locator('app-waiter').getByRole('link', { name: /R1/ }).click();
  await page.locator('app-waiter-table').getByRole('button', { name: 'Registrar llegada', exact: true }).click();
  await page.locator('ion-alert').getByRole('button', { name: 'Confirmar', exact: true }).click();
  await expect(page.locator('app-waiter-table').getByRole('status')).toHaveText('Llegada registrada.');
}

/** Revisa la cotización antes de permitir una escritura. */
async function compose(page: Page) {
  await page.locator('app-waiter-table').getByRole('link', { name: 'Tomar comanda', exact: true }).click();
  await page.locator('app-waiter-compose').getByRole('button', { name: 'Agregar Sopa de ensayo', exact: true }).click();
  await page
    .locator('app-waiter-compose')
    .getByRole('button', { name: 'Calcular total con impuestos', exact: true })
    .click();
  await expect(page.locator('app-waiter-compose').getByLabel('Cotización de la comanda')).toContainText('$11.30');
}

test('mesero: llegada, comanda, cocina, rechazo con deuda y cierre de visita', async ({ page }) => {
  const backend = await setup(page);
  await arrive(page);
  await compose(page);
  expect(backend.creates).toBe(0);
  await page
    .locator('app-waiter-compose')
    .getByRole('button', { name: 'Confirmar y enviar comanda', exact: true })
    .click();
  await expect(page).toHaveURL(/\/app\/waiter\/orders\/901$/);
  expect(backend.creates).toBe(1);
  for (const name of ['Pasar a Aceptado', 'Pasar a En preparación', 'Pasar a Listo', 'Confirmar entrega y cargo']) {
    await page.locator('app-waiter-order-detail').getByRole('button', { name, exact: true }).click();
    await page.locator('ion-alert').getByRole('button', { name: 'Confirmar', exact: true }).click();
    await expect(page.locator('app-waiter-order-detail').getByRole('status')).toContainText('Pedido actualizado:');
  }
  await page.getByRole('tab', { name: 'Mesas', exact: true }).click();
  await page.locator('app-waiter').getByRole('link', { name: /R1/ }).click();
  await page.locator('app-waiter-table').getByRole('button', { name: 'Finalizar visita', exact: true }).click();
  await page.locator('ion-alert').getByRole('button', { name: 'Confirmar', exact: true }).click();
  await expect(
    page.locator('app-waiter-table').getByRole('alert').filter({ hasText: 'saldo pendiente' }),
  ).toBeVisible();
  await expect(
    page.locator('app-waiter-table').getByRole('button', { name: 'Finalizar visita', exact: true }),
  ).toBeDisabled();
  backend.settle();
  await page.locator('app-waiter-table').getByRole('button', { name: 'Actualizar mesa', exact: true }).click();
  await page.locator('app-waiter-table').getByRole('button', { name: 'Finalizar visita', exact: true }).click();
  await page.locator('ion-alert').getByRole('button', { name: 'Confirmar', exact: true }).click();
  await expect(page.locator('app-waiter-table').getByRole('status')).toContainText('Mesa liberada');
  await page.getByRole('tab', { name: 'Agenda', exact: true }).click();
  await expect(page.locator('app-waiter-reservations').getByText('Finalizada', { exact: true })).toBeVisible();
  expect(backend.unknown).toEqual([]);
  expect(backend.errors).toEqual([]);
});

test('mesero: no repite una comanda si se pierde su respuesta', async ({ page }) => {
  const backend = await setup(page, true);
  await arrive(page);
  await compose(page);
  await page
    .locator('app-waiter-compose')
    .getByRole('button', { name: 'Confirmar y enviar comanda', exact: true })
    .click();
  await expect(
    page.locator('app-waiter-compose').getByRole('heading', { name: 'Revisá si la comanda ya se registró' }),
  ).toBeVisible();
  await expect(
    page.locator('app-waiter-compose').getByRole('button', { name: 'Calcular total con impuestos', exact: true }),
  ).toBeDisabled();
  expect(backend.creates).toBe(1);
  await page.locator('app-waiter-compose').getByRole('link', { name: 'Revisar pedidos de esta mesa' }).click();
  await expect(page.locator('app-waiter-table').getByRole('heading', { name: 'Pedido #901' })).toBeVisible();
  expect(backend.creates).toBe(1);
  expect(backend.unknown).toEqual([]);
  expect(backend.errors).toEqual([]);
});
