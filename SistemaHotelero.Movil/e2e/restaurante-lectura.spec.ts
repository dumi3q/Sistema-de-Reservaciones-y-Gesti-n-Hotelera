import { expect, test } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import type { RestaurantOrder } from '../../ContratosFrontend/restaurante.models';
import type { SalonMap } from '../../ContratosFrontend/salon.models';

/** Comprueba las vistas móviles contra SQL real sin crear ni modificar pedidos o visitas. */
test('mesero consulta mesas, pedidos y agenda reales sin escrituras operativas', async ({ page }) => {
  const file =
    process.env['HOTEL_TEST_ACCOUNTS'] ??
    join(homedir(), 'Documents', 'Codex', 'HotelHub-local', 'cuentas-prueba.json');
  test.skip(!existsSync(file), 'Prepará las cuentas locales de ensayo.');
  const accounts = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) as Record<string, string>;
  test.skip(!accounts['hotel.local.mesero'], 'Falta la cuenta de mesero.');
  const writes: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (
      path.startsWith('/api/') &&
      !['GET', 'OPTIONS'].includes(request.method()) &&
      !['/api/Auth/login', '/api/Auth/refresh'].includes(path)
    )
      writes.push(path);
  });
  await page.goto('/login');
  const mapRequest = page.waitForResponse((r) => r.url().includes('/Mesa/Mapa'));
  await page.locator('ion-input[name=username] input').fill('hotel.local.mesero');
  await page.locator('ion-input[name=password] input').fill(accounts['hotel.local.mesero']!);
  await page.locator('ion-button[type=submit]').click();
  const mapResponse = await mapRequest;
  expect(mapResponse.status()).toBe(200);
  const map = (await mapResponse.json()) as SalonMap;
  await expect(page).toHaveURL(/\/app\/waiter$/);
  await expect(page.locator('app-waiter .table-tile')).toHaveCount(map.mesas.length);
  if (map.mesas.length) {
    const first = map.mesas[0]!;
    await page.locator('app-waiter').getByRole('link').filter({ hasText: first.numero }).first().click();
    await expect(
      page.locator('app-waiter-table').getByRole('heading', { name: 'Mesa ' + first.numero, exact: true }),
    ).toBeVisible();
  }
  const ordersRequest = page.waitForResponse((r) => r.url().includes('/PedidoRestaurante/Listar'));
  await page.getByRole('tab', { name: 'Comandas', exact: true }).click();
  const ordersResponse = await ordersRequest;
  expect(ordersResponse.status()).toBe(200);
  const orders = (await ordersResponse.json()) as RestaurantOrder[];
  await expect(page.locator('app-waiter-orders .work-card')).toHaveCount(orders.length);
  if (orders.length) {
    await page
      .locator('app-waiter-orders')
      .getByRole('link', { name: 'Revisar y gestionar pedido', exact: true })
      .first()
      .click();
    await expect(
      page.locator('app-waiter-order-detail').getByRole('heading', { name: 'Pedido #' + orders[0]!.id, exact: true }),
    ).toBeVisible();
  }
  const agendaRequest = page.waitForResponse((r) => r.url().includes('/ReservacionMesa/Listar'));
  await page.getByRole('tab', { name: 'Agenda', exact: true }).click();
  const agendaResponse = await agendaRequest;
  expect(agendaResponse.status()).toBe(200);
  await expect(
    page.locator('app-waiter-reservations').getByRole('heading', { name: 'Reservas de mesas', exact: true }),
  ).toBeVisible();
  expect(writes).toEqual([]);
});
