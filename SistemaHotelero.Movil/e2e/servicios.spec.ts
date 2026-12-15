import { expect, test } from '@playwright/test';

/** Contrato interceptado: no modifica habitaciones ni solicitudes de SQL. */
test('camarista inicia, completa e inspecciona una habitación con confirmaciones separadas', async ({ page }) => {
  let state = 2,
    released = false,
    starts = 0,
    completions = 0,
    releases = 0;
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const task = () => ({
    id: 81,
    version: 'version-' + state,
    habitacionId: 17,
    habitacion: 'A-101',
    estadiaId: null,
    tipoSolicitudId: 29,
    tipoSolicitudNombre: 'Limpieza de habitación',
    area: 1,
    areaNombre: 'Limpieza',
    descripcion: 'Preparar habitación de ensayo',
    prioridad: 3,
    estado: state,
    solicitadoPorUsuarioId: 1,
    asignadoAUsuarioId: 9002,
    asignadoA: 'Camarista ensayo',
    fechaSolicitudUtc: new Date().toISOString(),
    historial: [],
    atrasada: false,
  });
  await page.route('**/api/**', async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname.replace('/api/', '');
    const reply = (data: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
    if (path === 'Auth/login')
      return reply({
        token: 'ensayo',
        refreshToken: 'ensayo',
        expiraUtc: new Date(Date.now() + 3600000).toISOString(),
        refreshExpiraUtc: new Date(Date.now() + 86400000).toISOString(),
      });
    if (path === 'Auth/perfil')
      return reply({
        id: 9002,
        nombres: 'Camarista',
        apellidos: 'Ensayo',
        roles: ['Servicios'],
        permisos: ['SOLICITUDES.ATENDER'],
      });
    if (path === 'Solicitud/Asignadas') return reply([task()]);
    if (path === 'Solicitud/Asignadas/81') return reply(task());
    if (path === 'Solicitud/MisHabitaciones')
      return reply([
        {
          habitacionId: 17,
          habitacion: 'A-101',
          edificio: 'Edificio A',
          estadoHabitacion: released ? 1 : 4,
          ocupada: false,
        },
      ]);
    if (path === 'Solicitud/Iniciar/81') {
      expect(new URL(req.url()).searchParams.get('versionEsperada')).toBe('version-2');
      expect(state).toBe(2);
      starts++;
      state = 3;
      return reply(task());
    }
    if (path === 'Solicitud/Completar/81') {
      expect(req.postDataJSON().versionEsperada).toBe('version-3');
      completions++;
      state = 4;
      return reply(task());
    }
    if (path === 'Solicitud/LiberarHabitacion/81') {
      expect(state).toBe(4);
      expect(req.postDataJSON().comentario.length).toBeGreaterThanOrEqual(10);
      releases++;
      released = true;
      return reply({ habitacionId: 17, estadoHabitacion: 1 });
    }
    return reply({ mensaje: 'Ruta no prevista: ' + path }, 404);
  });
  await page.goto('/login');
  await page.locator('ion-input[name=username] input').fill('camarista.ensayo');
  await page.locator('ion-input[name=password] input').fill('solo-ensayo');
  await page.locator('ion-button[type=submit]').click();
  await expect(page).toHaveURL(/\/app\/housekeeping$/);
  await page.locator('app-housekeeping').getByRole('link', { name: 'Atender tarea', exact: true }).click();
  const view = page.locator('app-housekeeping-task');
  await view.getByRole('button', { name: 'Empezar servicio', exact: true }).click();
  await view.locator('ion-textarea textarea').fill('Habitación limpia y revisada');
  await view.getByRole('button', { name: 'Completar servicio', exact: true }).click();
  await page.locator('ion-alert').getByRole('button', { name: 'Confirmar', exact: true }).click();
  await expect(view.getByRole('status').filter({ hasText: 'Servicio completado.' })).toHaveText('Servicio completado.');
  expect(releases).toBe(0);
  await view.locator('ion-textarea textarea').fill('Revisé limpieza, blancos y baño');
  await view.getByRole('button', { name: 'Confirmar habitación lista', exact: true }).click();
  await page.locator('ion-alert').getByRole('button', { name: 'Confirmar', exact: true }).click();
  await expect(view.getByRole('status').filter({ hasText: 'Habitación lista y disponible.' })).toHaveText(
    'Habitación lista y disponible.',
  );
  expect(starts).toBe(1);
  expect(completions).toBe(1);
  expect(releases).toBe(1);
  await page.getByRole('tab', { name: 'Historial', exact: true }).click();
  await expect(page.locator('app-housekeeping').getByRole('heading', { name: 'Historial de tareas' })).toBeVisible();
  expect(errors).toEqual([]);
});

/** Prueba el formulario del huésped con identificadores reales del contrato, sin escribir en SQL. */
test('huésped crea y cancela su solicitud desde una estadía activa', async ({ page }) => {
  let created = false,
    state = 1,
    sends = 0;
  const task = () => ({
    id: 91,
    version: 'v1',
    habitacionId: 17,
    habitacion: 'A-101',
    tipoSolicitudId: 29,
    tipoSolicitudNombre: 'Toallas',
    descripcion: 'Dos toallas adicionales',
    prioridad: 2,
    estado: state,
    fechaSolicitudUtc: new Date().toISOString(),
    atrasada: false,
    historial: [],
  });
  await page.route('**/api/**', async (route) => {
    const request = route.request(),
      path = new URL(request.url()).pathname.replace('/api/', '');
    const reply = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (path === 'Auth/login')
      return reply({
        token: 'ensayo',
        refreshToken: 'ensayo',
        expiraUtc: new Date(Date.now() + 3600000).toISOString(),
        refreshExpiraUtc: new Date(Date.now() + 86400000).toISOString(),
      });
    if (path === 'Auth/perfil')
      return reply({
        id: 9003,
        nombres: 'Huésped',
        apellidos: 'Ensayo',
        roles: ['Cliente'],
        permisos: ['SOLICITUDES.PROPIAS'],
      });
    if (path === 'Solicitud/Propias') return reply(created ? [task()] : []);
    if (path === 'Solicitud/HabitacionesPropias')
      return reply([{ habitacionId: 17, habitacion: 'A-101', edificio: 'A', estadoHabitacion: 3, ocupada: true }]);
    if (path === 'Solicitud/Tipos') return reply([{ id: 29, nombre: 'Toallas', area: 1, activo: true }]);
    if (path === 'Solicitud/Propias/Crear') {
      expect(request.postDataJSON()).toEqual({
        habitacionId: 17,
        tipoSolicitudId: 29,
        descripcion: 'Dos toallas adicionales',
        prioridad: 2,
      });
      created = true;
      sends++;
      return reply(task());
    }
    if (path === 'Solicitud/Propias/Cancelar/91') {
      expect(request.postDataJSON()).toEqual({ comentario: 'Ya no lo necesito', versionEsperada: 'v1' });
      state = 5;
      return reply(task());
    }
    return reply({ mensaje: 'Ruta no prevista' }, 404);
  });
  await page.goto('/login?returnUrl=/app/requests');
  await page.locator('ion-input[name=username] input').fill('huesped.ensayo');
  await page.locator('ion-input[name=password] input').fill('solo-ensayo');
  await page.locator('ion-button[type=submit]').click();
  await expect(page).toHaveURL(/\/app\/requests$/);
  const view = page.locator('app-requests');
  await view.locator('ion-select').nth(1).click();
  await page.getByRole('dialog').getByRole('radio', { name: 'Toallas', exact: true }).click();
  await view.locator('ion-textarea textarea').fill('Dos toallas adicionales');
  await view.getByRole('button', { name: 'Enviar solicitud', exact: true }).click();
  await expect(view.getByRole('status').filter({ hasText: 'Solicitud enviada' })).toContainText('Solicitud enviada');
  await expect(view.getByText('#91 · Toallas', { exact: true })).toBeVisible();
  await view.getByRole('button', { name: 'Cancelar solicitud', exact: true }).click();
  await view.getByRole('textbox', { name: 'Motivo de cancelación', exact: true }).fill('Ya no lo necesito');
  await view.getByRole('button', { name: 'Confirmar cancelación', exact: true }).click();
  await page.locator('ion-alert').getByRole('button', { name: 'Confirmar', exact: true }).click();
  await expect(view.getByRole('status').filter({ hasText: 'Solicitud cancelada.' })).toHaveText('Solicitud cancelada.');
  await expect(view.locator('ion-badge')).toHaveText('Cancelada');
  expect(sends).toBe(1);
});
