import { expect, test } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const path =
  process.env['HOTEL_TEST_ACCOUNTS'] ?? join(homedir(), 'Documents', 'Codex', 'HotelHub-local', 'cuentas-prueba.json');
const accounts: Record<string, string> = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};

/** Crea y cancela exclusivamente la reserva devuelta por esta prueba en la cuenta local de huésped. */
test('catálogo, cotización, reserva pendiente y cancelación con trigger real', async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(15000);
  test.skip(!accounts['hotel.local.huesped'], 'Prepara las cuentas de desarrollo y ejecuta la API local.');
  await page.goto('/login');
  await page.locator('ion-input[name=username] input').fill('hotel.local.huesped');
  await page.locator('ion-input[name=password] input').fill(accounts['hotel.local.huesped']!);
  const loginResponse = page.waitForResponse((response) => response.url().endsWith('/Auth/login'));
  await page.locator('ion-button[type=submit]').click();
  const tokens = await (await loginResponse).json();
  await expect(page).toHaveURL(/\/app\/home$/);
  await page.getByRole('tab', { name: /reservar/i }).click();
  await page.locator('ion-button:not([disabled])').filter({ hasText: 'Ver habitación' }).first().click();
  await page.getByRole('button', { name: 'Consultar precio final', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Crear reserva pendiente de pago', exact: true })).toBeEnabled();
  await page.locator('ion-input[name=note] input').fill('Prueba automatizada de hospedaje ' + Date.now());
  const creation = page.waitForResponse((response) => response.url().includes('/Reservacion/Crear'));
  await page.getByRole('button', { name: 'Crear reserva pendiente de pago', exact: true }).click();
  const created = await (await creation).json();
  expect(created.success).toBe(true);
  expect(created.data.estado).toBe(1);
  const id = created.data.id as number;
  expect(id).toBeGreaterThan(0);
  try {
    await expect(page).toHaveURL(new RegExp('/app/payments\\?booking=' + id + '$'));
    await page.getByRole('link', { name: 'Dejar pago pendiente y ver mis reservas', exact: true }).click();
    await page
      .locator('ion-card')
      .filter({ hasText: created.data.codigo })
      .getByRole('link', { name: 'Ver detalle', exact: true })
      .click();
    await expect(
      page.locator('app-booking-detail:not(.ion-page-hidden)').getByText('Pendiente de pago', { exact: true }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Cancelar reserva', exact: true }).click();
    await page.locator('ion-alert textarea').fill('Cancelación de la reserva creada por esta misma prueba.');
    const cancellation = page.waitForResponse((response) => response.url().includes('/Reservacion/Cancelar/' + id));
    await page.locator('ion-alert button').filter({ hasText: 'Cancelar reserva' }).click();
    const cancelled = await (await cancellation).json();
    expect(cancelled.success).toBe(true);
    expect(cancelled.data.id).toBe(id);
    expect(cancelled.data.estado).toBe(5);
    await expect(
      page.locator('app-booking-detail:not(.ion-page-hidden)').getByText('Cancelada', { exact: true }),
    ).toBeVisible();
  } finally {
    // Aunque falle una aserción visual, no deja ocupada la habitación de ensayo.
    const headers = { Authorization: 'Bearer ' + tokens.token };
    const current = await (await page.request.get('/api/Reservacion/Obtener/' + id, { headers })).json();
    if (current.success && [1, 2].includes(current.data.estado)) {
      await page.request.post('/api/Reservacion/Cancelar/' + id, {
        headers,
        data: { motivo: 'Cierre del ensayo automatizado de hospedaje.' },
      });
    }
  }
});

/** Comprueba el regreso al selector que Ionic conserva en memoria al iniciar sesión. */
test('conserva la selección del visitante después del login', async ({ page }) => {
  test.skip(!accounts['hotel.local.huesped'], 'Prepara las cuentas de desarrollo y ejecuta la API local.');
  await page.goto('/app/rooms');
  await page.locator('ion-button:not([disabled])').filter({ hasText: 'Ver habitación' }).first().click();
  await page.getByRole('button', { name: 'Consultar precio final', exact: true }).click();
  await expect(page).toHaveURL(/\/login\?/);
  await page.locator('ion-input[name=username] input').fill('hotel.local.huesped');
  await page.locator('ion-input[name=password] input').fill(accounts['hotel.local.huesped']!);
  await page.locator('ion-button[type=submit]').click();
  await expect(page).toHaveURL(/\/app\/rooms\?/);
  await page.getByRole('button', { name: 'Consultar precio final', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Crear reserva pendiente de pago', exact: true })).toBeEnabled();
});
