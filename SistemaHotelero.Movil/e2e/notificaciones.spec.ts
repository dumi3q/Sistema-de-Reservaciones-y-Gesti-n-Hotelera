import { expect, test } from '@playwright/test';

/** API controlada: simula persistencia del contrato, sin crear lecturas ni alterar registros SQL. */
for (const worker of [false, true]) {
  test(
    worker ? 'trabajador consulta sus avisos y guarda lecturas' : 'huésped consulta sus avisos y guarda lecturas',
    async ({ page }) => {
      let read = false,
        writes = 0;
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.route('**/api/**', async (route) => {
        const request = route.request(),
          url = new URL(request.url()),
          endpoint = url.pathname.replace('/api/', '');
        const reply = (body: unknown, status = 200) =>
          route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
        if (endpoint === 'Auth/login')
          return reply({
            token: 'ensayo',
            refreshToken: 'ensayo',
            expiraUtc: new Date(Date.now() + 3600000).toISOString(),
            refreshExpiraUtc: new Date(Date.now() + 86400000).toISOString(),
          });
        if (endpoint === 'Auth/perfil')
          return reply({
            id: worker ? 9002 : 9003,
            nombres: 'Persona',
            apellidos: 'Ensayo',
            roles: [worker ? 'Servicios' : 'Cliente'],
            permisos: worker ? ['SOLICITUDES.ATENDER'] : ['SOLICITUDES.PROPIAS'],
          });
        if (endpoint === 'Notificacion/Listar') {
          expect(url.searchParams.get('personal')).toBe(String(worker));
          return reply({
            consultadoUtc: new Date().toISOString(),
            notificaciones: [
              {
                clave: 'ensayo:17:AA',
                categoria: worker ? 'tarea' : 'reserva',
                referenciaId: 17,
                titulo: 'Actualización de ensayo',
                detalle: worker ? 'Solicitud asignada' : 'Reserva confirmada',
                fechaUtc: new Date().toISOString(),
                leida: read,
              },
            ],
          });
        }
        if (endpoint === 'Notificacion/Leer') {
          expect(request.postDataJSON()).toEqual({ personal: worker, claves: ['ensayo:17:AA'] });
          writes++;
          read = true;
          return reply(true);
        }
        return reply({ mensaje: 'Ruta no prevista: ' + endpoint }, 404);
      });
      const target = worker ? '/app/work-notifications' : '/app/notifications';
      await page.goto('/login?returnUrl=' + target);
      await page.locator('ion-input[name=username] input').fill('persona.ensayo');
      await page.locator('ion-input[name=password] input').fill('solo-ensayo');
      await page.locator('ion-button[type=submit]').click();
      await expect(page).toHaveURL(new RegExp(target + '$'));
      const view = page.locator(worker ? 'app-work-notifications' : 'app-notifications');
      await expect(view.getByRole('heading', { name: 'Actualización de ensayo', exact: true })).toBeVisible();
      const expectedHref = worker ? '/app/housekeeping/tasks/17' : '/app/bookings/17';
      await expect(view.getByRole('link', { name: 'Ver detalle', exact: true })).toHaveAttribute('href', expectedHref);
      await view.getByRole('button', { name: 'Marcar todos como leídos', exact: true }).click();
      await expect(view.getByRole('status').filter({ hasText: 'Lectura guardada.' })).toBeVisible();
      await expect(view.locator('ion-badge')).toHaveText('Leída');
      await view.locator('ion-segment-button[value=unread]').click();
      await expect(view.getByText('No hay avisos sin leer en esta consulta.', { exact: true })).toBeVisible();
      await view.getByRole('button', { name: 'Actualizar avisos', exact: true }).click();
      await expect(view.getByRole('button', { name: 'Marcar todos como leídos', exact: true })).toBeDisabled();
      expect(writes).toBe(1);
      expect(errors).toEqual([]);
    },
  );
}
