import { expect, test } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const accountsPath =
  process.env['HOTEL_TEST_ACCOUNTS'] ?? join(homedir(), 'Documents', 'Codex', 'HotelHub-local', 'cuentas-prueba.json');
const accounts = existsSync(accountsPath)
  ? (JSON.parse(readFileSync(accountsPath, 'utf8').replace(/^\uFEFF/, '')) as Record<string, string>)
  : {};

/** Comprueba destinos por permisos sin publicar ni escribir contraseñas en el proyecto. */
test.describe('Acceso móvil contra la API local', () => {
  for (const [username, home] of [
    ['hotel.local.huesped', 'home'],
    ['hotel.local.mesero', 'waiter'],
    ['hotel.local.camarista', 'housekeeping'],
  ]) {
    test(username + ' abre su recorrido autorizado', async ({ page }) => {
      test.skip(!accounts[username], 'Prepara las cuentas locales y ejecuta la API antes de estas pruebas.');
      await page.goto('/login');
      await page.locator('ion-input[name=username] input').fill(username);
      await page.locator('ion-input[name=password] input').fill(accounts[username]!);
      await page.locator('ion-button[type=submit]').click();
      await expect(page).toHaveURL(new RegExp('/app/' + home + '$'));
    });
  }
});
