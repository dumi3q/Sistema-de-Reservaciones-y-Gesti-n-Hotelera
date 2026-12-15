const { chromium, expect } = require('../SistemaHotelero.Movil/node_modules/@playwright/test');
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const privateDir = 'C:/Users/evans/Documents/Codex/HotelHub-local';
const accounts = JSON.parse(fs.readFileSync(path.join(privateDir, 'cuentas-prueba.json'), 'utf8').replace(/^\uFEFF/, ''));

/** Transporte exclusivo de localhost; nunca registra respuestas con credenciales. */
async function call(method, route, body, token) {
  const payload = body === undefined ? undefined : JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const request = https.request('https://localhost:7248/api/' + route, { method, rejectUnauthorized: false,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) } }, response => {
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('end', () => {
        const raw = Buffer.concat(chunks).toString();
        const result = raw ? JSON.parse(raw) : {};
        if (response.statusCode >= 400 || result.success === false) reject(new Error(route + ': ' + response.statusCode));
        else resolve(result.data ?? result);
      });
    });
    request.on('error', reject);
    request.end(payload);
  });
}

/** Recorre ambos formularios reales y revierte solo las dos reservas exclusivas del ensayo. */
async function main() {
  const sessions = {};
  const bookings = [];
  const marker = 'PRUEBA-VISUAL-PAGO-' + randomUUID();
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    for (const role of ['admin', 'huesped']) sessions[role] = await call('POST', 'Auth/login', { nombreUsuario: 'hotel.local.' + role, contrasena: accounts['hotel.local.' + role] });
    const guest = sessions.huesped.token;
    const profile = await call('GET', 'Auth/perfil', undefined, guest);
    for (const mobile of [false, true]) {
      const date = new Date(); date.setUTCDate(date.getUTCDate() + (mobile ? 282 : 280));
      const start = date.toISOString().slice(0, 10); date.setUTCDate(date.getUTCDate() + 2);
      const end = date.toISOString().slice(0, 10);
      const available = await call('GET', `Disponibilidad/Buscar?fechaInicio=${start}&fechaFin=${end}&adultos=1`);
      const booking = await call('POST', 'Reservacion/Crear', { clienteId: profile.clienteId, fechaInicio: start, fechaFin: end, observaciones: marker, habitaciones: [{ habitacionId: available[0].habitacionId, adultos: 1, ninos: 0 }] }, guest);
      bookings.push(booking);
      const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 } });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const origin = mobile ? 'http://127.0.0.1:64862' : 'http://127.0.0.1:64861';
      const destination = mobile ? '/app/payments?booking=' + booking.id : '/visitar/pago-reserva?reserva=' + booking.id;
      if (!mobile) await context.addInitScript(({ tokens, profile }) => sessionStorage.setItem('hotelhub.auth.v1', JSON.stringify({ tokens, profile })), { tokens: sessions.huesped, profile });
      if (mobile) {
        await page.goto(origin + '/login?returnUrl=' + encodeURIComponent(destination));
        await page.locator('ion-input[name="username"] input').fill('hotel.local.huesped');
        await page.locator('ion-input[name="password"] input').fill(accounts['hotel.local.huesped']);
        await page.locator('ion-button[type="submit"]').click();
        await expect(page).toHaveURL(new RegExp('payments\\?booking=' + booking.id));
      } else await page.goto(origin + destination);
      const component = page.locator('app-pago-simulado');
      await expect(component.getByText('Simulación académica.', { exact: true })).toBeVisible();
      await component.getByRole('button', { name: 'Visa · Rechazada', exact: true }).click();
      await expect(component.locator('.card-preview strong')).toHaveText('Visa');
      await component.getByRole('button', { name: 'Simular pago y confirmar', exact: true }).click();
      await expect(component.locator('.feedback')).toContainText('rechazada');
      const history = await call('GET', `Cuenta/${booking.cuentaId}/Pagos`, undefined, guest);
      assert.equal(history.pagos.length, 0);
      await component.getByRole('button', { name: 'Mastercard · Aprobada', exact: true }).click();
      await expect(component.locator('.card-preview strong')).toHaveText('Mastercard');
      if (!mobile) await page.screenshot({ path: path.join(privateDir, 'pago-web-prueba.png'), fullPage: true });
      else await component.screenshot({ path: path.join(privateDir, 'pago-movil-prueba.png') });
      const sent = page.waitForRequest(request => request.url().endsWith('/PagoSimulado/Pagar') && request.method() === 'POST');
      await component.getByRole('button', { name: 'Simular pago y confirmar', exact: true }).click();
      const data = (await sent).postDataJSON();
      assert.deepEqual(Object.keys(data).sort(), ['alcance', 'claveIdempotencia', 'reservacionId', 'tarjetaPrueba']);
      await expect(page.getByText('Reserva confirmada.', { exact: false }).first()).toBeVisible();
      assert.equal((await call('GET', `Reservacion/Obtener/${booking.id}`, undefined, guest)).estado, 2);
      assert.deepEqual(errors, []);
      await context.close();
      console.log((mobile ? 'Ionic móvil' : 'Web') + ': tarjeta, rechazo, alias sin PAN/CVV y confirmación real OK.');
    }
    for (const mobile of [false, true]) {
      const page = await browser.newPage({ viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 900 } });
      await page.goto((mobile ? 'http://127.0.0.1:64862/verify-email' : 'http://127.0.0.1:64861/verificar-correo'));
      await expect(page.getByRole('heading', { name: 'Confirmá tu correo' })).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      assert.equal(overflow, false);
      await page.close();
    }
  } finally {
    if (sessions.admin && sessions.huesped) for (const booking of bookings) {
      const history = await call('GET', `Cuenta/${booking.cuentaId}/Pagos`, undefined, sessions.admin.token);
      for (const payment of history.pagos) {
        const amount = payment.monto - (payment.totalReversos ?? 0);
        if (amount > 0) await call('POST', `Cuenta/${booking.cuentaId}/Pagos/${payment.id}/Reversos`, { monto: amount, motivo: marker }, sessions.admin.token);
      }
      const current = await call('GET', `Reservacion/Obtener/${booking.id}`, undefined, sessions.huesped.token);
      if ([1, 2].includes(current.estado)) await call('POST', `Reservacion/Cancelar/${booking.id}`, { motivo: marker }, sessions.huesped.token);
    }
    for (const session of Object.values(sessions)) await call('POST', 'Auth/logout', { refreshToken: session.refreshToken });
    await browser.close();
    console.log('Ensayo visual cerrado; se conservaron las reservas y movimientos ajenos.');
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
