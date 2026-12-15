import { expect, test } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const path =
  process.env['HOTEL_TEST_ACCOUNTS'] ?? join(homedir(), 'Documents', 'Codex', 'HotelHub-local', 'cuentas-prueba.json');
const accounts: Record<string, string> = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};

/** Registra un anticipo de prueba y revierte únicamente los movimientos creados aquí. */
test('anticipo confirma la reserva y el huésped consulta su comprobante', async ({ page, request }) => {
  test.skip(
    !accounts['hotel.local.admin'] || !accounts['hotel.local.huesped'],
    'Prepara las cuentas locales y ejecuta la API.',
  );
  const login = async (user: string) => {
    const response = await request.post('/api/Auth/login', {
      data: { nombreUsuario: user, contrasena: accounts[user] },
    });
    expect(response.status()).toBe(200);
    return (await response.json()).token as string;
  };
  const guest = await login('hotel.local.huesped'),
    admin = await login('hotel.local.admin');
  const guestHeaders = { Authorization: 'Bearer ' + guest },
    adminHeaders = { Authorization: 'Bearer ' + admin };
  const profile = await (await request.get('/api/Auth/perfil', { headers: guestHeaders })).json();
  const start = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const end = new Date(Date.now() + 32 * 86400000).toISOString().slice(0, 10);
  const availability = await (
    await request.get('/api/Disponibilidad/Buscar?fechaInicio=' + start + '&fechaFin=' + end + '&adultos=1')
  ).json();
  expect(availability.success).toBe(true);
  expect(availability.data.length).toBeGreaterThan(0);
  const marker = 'PRUEBA-AUTO-PAGO-' + Date.now();
  let bookingId = 0,
    accountId = 0;
  const payments: { id: number; amount: number }[] = [];
  try {
    const creation = await (
      await request.post('/api/Reservacion/Crear', {
        headers: guestHeaders,
        data: {
          clienteId: profile.clienteId,
          fechaInicio: start,
          fechaFin: end,
          observaciones: marker,
          habitaciones: [{ habitacionId: availability.data[0].habitacionId, adultos: 1, ninos: 0 }],
        },
      })
    ).json();
    expect(creation.success).toBe(true);
    bookingId = creation.data.id;
    accountId = creation.data.cuentaId;
    const body = {
      monto: creation.data.anticipoRequerido,
      metodoPago: 1,
      referencia: marker,
      ultimosCuatro: null,
      claveIdempotencia: crypto.randomUUID(),
    };
    expect(
      (await request.post('/api/Cuenta/' + accountId + '/Pagos', { headers: guestHeaders, data: body })).status(),
    ).toBe(403);
    const paymentResponse = await request.post('/api/Cuenta/' + accountId + '/Pagos', {
      headers: adminHeaders,
      data: body,
    });
    expect(paymentResponse.status()).toBe(201);
    const payment = await paymentResponse.json();
    payments.push({ id: payment.pagoId, amount: payment.monto });
    const duplicate = await request.post('/api/Cuenta/' + accountId + '/Pagos', { headers: adminHeaders, data: body });
    expect(duplicate.status()).toBe(200);
    expect((await duplicate.json()).pagoId).toBe(payment.pagoId);
    const reservation = await (
      await request.get('/api/Reservacion/Obtener/' + bookingId, { headers: guestHeaders })
    ).json();
    expect(reservation.data.estado).toBe(2);
    await page.goto('/app/payments?booking=' + bookingId);
    await expect(page).toHaveURL(/\/login\?/);
    await page.locator('ion-input[name=username] input').fill('hotel.local.huesped');
    await page.locator('ion-input[name=password] input').fill(accounts['hotel.local.huesped']!);
    await page.locator('ion-button[type=submit]').click();
    await expect(
      page.getByText('Reserva confirmada. Consulta aquí tu comprobante de anticipo.', { exact: true }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Ver comprobante ' + payment.pagoId, exact: true }).click();
    await expect(page.getByRole('heading', { name: /Comprobante PAGO-/ })).toBeVisible();
  } finally {
    if (bookingId) {
      const record = await (
        await request.get('/api/Reservacion/Obtener/' + bookingId, { headers: guestHeaders })
      ).json();
      expect(record.data.observaciones).toBe(marker);
      expect(record.data.cuentaId).toBe(accountId);
      for (const payment of payments) {
        const reversal = await request.post('/api/Cuenta/' + accountId + '/Pagos/' + payment.id + '/Reversos', {
          headers: adminHeaders,
          data: { monto: payment.amount, motivo: 'Reverso de la prueba automatizada ' + marker },
        });
        expect(reversal.status()).toBe(201);
      }
      const cancelled = await (
        await request.post('/api/Reservacion/Cancelar/' + bookingId, {
          headers: guestHeaders,
          data: { motivo: 'Cierre de la reserva creada en ' + marker },
        })
      ).json();
      expect(cancelled.success).toBe(true);
    }
  }
});
