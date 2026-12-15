import { expect, test } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import type { RestaurantDish, RestaurantOrder } from '../../ContratosFrontend/restaurante.models';

/** Comprueba carta, destinos e historial propios contra SQL, sin crear ni modificar pedidos. */
test('huésped consulta carta e historial propios reales sin escrituras de restaurante', async ({ page }) => {
  const file =
    process.env['HOTEL_TEST_ACCOUNTS'] ??
    join(homedir(), 'Documents', 'Codex', 'HotelHub-local', 'cuentas-prueba.json');
  test.skip(!existsSync(file), 'Prepará las cuentas locales de ensayo.');
  const accounts = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) as Record<string, string>;
  test.skip(!accounts['hotel.local.huesped'], 'Falta la cuenta de huésped.');
  const writes: string[] = [];
  page.on('request', (r) => {
    const path = new URL(r.url()).pathname;
    if (
      path.startsWith('/api/') &&
      !['GET', 'OPTIONS'].includes(r.method()) &&
      !['/api/Auth/login', '/api/Auth/refresh'].includes(path)
    )
      writes.push(path);
  });
  const menuRequest = page.waitForResponse((r) => r.url().includes('/Platillo/Listar'));
  await page.goto('/app/dining', { waitUntil: 'domcontentloaded' });
  const menuResponse = await menuRequest;
  expect(menuResponse.status()).toBe(200);
  const menu = (await menuResponse.json()) as RestaurantDish[];
  await expect(page.locator('app-dining ion-card')).toHaveCount(menu.length);
  await page.locator('app-dining ion-segment-button[value=habitacion]').click();
  await page.locator('app-dining').getByRole('link', { name: 'Ver carrito', exact: true }).click();
  await expect(page).toHaveURL(/\/login\?/);
  const ordersRequest = page.waitForResponse(
    (r) => r.url().includes('/PedidoRestaurante/Listar') && r.url().includes('propios=true'),
  );
  const staysRequest = page.waitForResponse((r) => r.url().includes('/PedidoRestaurante/MisEstadias'));
  await page.locator('ion-input[name=username] input').fill('hotel.local.huesped');
  await page.locator('ion-input[name=password] input').fill(accounts['hotel.local.huesped']!);
  await page.locator('ion-button[type=submit]').click();
  await expect(page).toHaveURL(/\/app\/cart$/);
  const ordersResponse = await ordersRequest;
  expect(ordersResponse.status()).toBe(200);
  expect((await staysRequest).status()).toBe(200);
  const orders = (await ordersResponse.json()) as RestaurantOrder[];
  await expect(page.locator('app-cart').getByRole('link', { name: /Ver pedido #/ })).toHaveCount(orders.length);
  if (orders.length) {
    await page
      .locator('app-cart')
      .getByRole('link', { name: 'Ver pedido #' + orders[0]!.id, exact: true })
      .click();
    await expect(
      page.locator('app-order-detail').getByRole('heading', { name: 'Pedido #' + orders[0]!.id, exact: true }),
    ).toBeVisible();
  }
  expect(writes).toEqual([]);
});
