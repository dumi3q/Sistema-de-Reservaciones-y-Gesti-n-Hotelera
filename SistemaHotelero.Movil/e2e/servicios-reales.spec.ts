import { expect, test, type APIRequestContext } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const accountsPath =
  process.env['HOTEL_TEST_ACCOUNTS'] ?? join(homedir(), 'Documents/Codex/HotelHub-local/cuentas-prueba.json');
const accounts: Record<string, string> = existsSync(accountsPath)
  ? JSON.parse(readFileSync(accountsPath, 'utf8').replace(/^\uFEFF/, ''))
  : {};
interface Task {
  id: number;
  version: string;
  estado: number;
  habitacionId: number;
}
interface Room {
  habitacionId: number;
  estadoHabitacion: number;
  ocupada: boolean;
}
interface Notice {
  clave: string;
  categoria: string;
  referenciaId: number;
  leida: boolean;
}

/** Usa el transporte real y exige éxito antes de deserializar; no registra cuerpos privados. */
async function api<T>(
  request: APIRequestContext,
  method: string,
  path: string,
  token?: string,
  data?: unknown,
): Promise<T> {
  const response = await request.fetch('/api/' + path, {
    method,
    headers: token ? { Authorization: 'Bearer ' + token } : {},
    data,
  });
  expect(response.ok(), method + ' ' + path + ': ' + response.status()).toBe(true);
  const body = await response.json();
  expect(body.success).not.toBe(false);
  return (body.data ?? body) as T;
}

/** Recorre avisos y servicio desde Ionic hasta SQL; restaura únicamente su habitación de ensayo. */
test('camarista atiende un aviso real, completa el servicio e inspecciona antes de liberar', async ({
  page,
  request,
}) => {
  test.skip(
    !accounts['hotel.local.admin'] || !accounts['hotel.local.camarista'],
    'Requiere API local y cuentas de ensayo.',
  );
  const admin = (
    await api<{ token: string }>(request, 'POST', 'Auth/login', undefined, {
      nombreUsuario: 'hotel.local.admin',
      contrasena: accounts['hotel.local.admin'],
    })
  ).token;
  const worker = (
    await api<{ token: string }>(request, 'POST', 'Auth/login', undefined, {
      nombreUsuario: 'hotel.local.camarista',
      contrasena: accounts['hotel.local.camarista'],
    })
  ).token;
  const profile = await api<{ id: number }>(request, 'GET', 'Auth/perfil', worker);
  const rooms = await api<Room[]>(request, 'GET', 'Solicitud/Habitaciones', admin);
  const open = await api<Task[]>(request, 'GET', 'Solicitud/Listar?soloAbiertas=true', admin);
  const room = rooms.find(
    (r) => r.estadoHabitacion === 1 && !r.ocupada && !open.some((t) => t.habitacionId === r.habitacionId),
  );
  expect(room, 'Se necesita una habitación libre sin tareas abiertas.').toBeDefined();
  const roomId = room!.habitacionId;
  const types = await api<{ id: number; area: number; activo: boolean }[]>(request, 'GET', 'Solicitud/Tipos', admin);
  const kind = types.find((t) => t.area === 1 && t.activo)!;
  const marker = 'PRUEBA-E2E-SERVICIO-' + crypto.randomUUID();
  let taskId: number | undefined;
  let changed = false;
  const errors: string[] = [];
  page.on('pageerror', () => errors.push('Error JavaScript en Ionic'));
  try {
    await api(request, 'PATCH', 'Habitacion/CambiarEstado/' + roomId, admin, { estadoNuevo: 4, motivo: marker });
    changed = true;
    const created = await api<Task>(request, 'POST', 'Solicitud/Crear', admin, {
      habitacionId: roomId,
      tipoSolicitudId: kind.id,
      descripcion: marker,
    });
    taskId = created.id;
    await api(request, 'PATCH', 'Solicitud/Asignar/' + taskId, admin, {
      asignadoAUsuarioId: profile.id,
      comentario: marker,
      versionEsperada: created.version,
    });
    await page.goto('/app/work-notifications');
    await expect(page).toHaveURL(/\/login\?/);
    await page.locator('ion-input[name=username] input').fill('hotel.local.camarista');
    await page.locator('ion-input[name=password] input').fill(accounts['hotel.local.camarista']!);
    await page.locator('ion-button[type=submit]').click();
    await expect(page).toHaveURL(/\/app\/work-notifications$/);
    // Solo se marca el aviso creado por este caso, nunca el resto de la bandeja del usuario.
    const notices = await api<{ notificaciones: Notice[] }>(
      request,
      'GET',
      'Notificacion/Listar?personal=true',
      worker,
    );
    const notice = notices.notificaciones.find((n) => n.categoria === 'tarea' && n.referenciaId === taskId)!;
    expect(notice).toBeDefined();
    const card = page
      .locator('ion-card')
      .filter({ has: page.locator('a[href="/app/housekeeping/tasks/' + taskId + '"]') });
    await card.getByRole('button', { name: 'Marcar como leída', exact: true }).click();
    await expect(card.locator('ion-badge')).toHaveText('Leída');
    const persisted = await api<{ notificaciones: Notice[] }>(
      request,
      'GET',
      'Notificacion/Listar?personal=true',
      worker,
    );
    expect(persisted.notificaciones.find((n) => n.clave === notice.clave)?.leida).toBe(true);
    await card.getByRole('link', { name: 'Ver detalle', exact: true }).click();
    const view = page.locator('app-housekeeping-task');
    await view.getByRole('button', { name: 'Empezar servicio', exact: true }).click();
    await view.locator('ion-textarea textarea').fill('Limpieza del ensayo realizada y revisada');
    await view.getByRole('button', { name: 'Completar servicio', exact: true }).click();
    await page.locator('ion-alert').getByRole('button', { name: 'Confirmar', exact: true }).click();
    // El skeleton también anuncia estado mientras se recarga; se comprueba el mensaje de la operación.
    await expect(view.locator('p.feedback[role="status"]')).toHaveText('Servicio completado.');
    expect(
      (await api<Room[]>(request, 'GET', 'Solicitud/Habitaciones', admin)).find((r) => r.habitacionId === roomId)
        ?.estadoHabitacion,
    ).toBe(4);
    await view.locator('ion-textarea textarea').fill('Inspección final de limpieza, baño y blancos');
    await view.getByRole('button', { name: 'Confirmar habitación lista', exact: true }).click();
    await page.locator('ion-alert').getByRole('button', { name: 'Confirmar', exact: true }).click();
    await expect(view.locator('p.feedback[role="status"]')).toHaveText('Habitación lista y disponible.');
    expect(
      (await api<Room[]>(request, 'GET', 'Solicitud/Habitaciones', admin)).find((r) => r.habitacionId === roomId)
        ?.estadoHabitacion,
    ).toBe(1);
    changed = false;
    expect(errors).toEqual([]);
  } finally {
    if (taskId) {
      const current = await api<Task>(request, 'GET', 'Solicitud/Obtener/' + taskId, admin);
      if (current.estado < 4)
        await api(request, 'PATCH', 'Solicitud/Cancelar/' + taskId, admin, {
          comentario: marker + ' Cierre del ensayo.',
          versionEsperada: current.version,
        });
    }
    if (changed)
      await api(request, 'PATCH', 'Habitacion/CambiarEstado/' + roomId, admin, {
        estadoNuevo: 1,
        motivo: marker + ' Restauración del ensayo.',
      });
  }
});
