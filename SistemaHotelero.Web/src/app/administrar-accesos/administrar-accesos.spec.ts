import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthSessionService } from '../core/auth/auth-session.service';
import { AdminOperationStateService } from '../core/administracion/admin-operation-state.service';
import { AdministracionApiService } from '../core/administracion/administracion-api.service';
import { AdministrarAccesos } from './administrar-accesos';

describe('Cuentas administrativas reales', () => {
  const api = {
    users: vi.fn(),
    roles: vi.fn(),
    people: vi.fn(),
    createUser: vi.fn(),
    editUser: vi.fn(),
    permissions: vi.fn(),
  };
  beforeEach(() => {
    Object.values(api).forEach((fn) => fn.mockReset());
    api.users.mockResolvedValue({ pagina: 1, total: 0, usuarios: [] });
    api.roles.mockResolvedValue([{ id: 27, nombre: 'Camaristas', activo: true }]);
    api.people.mockResolvedValue({
      pagina: 1,
      total: 1,
      personas: [{ id: 59, nombres: 'Persona', apellidos: 'Existente' }],
    });
    api.createUser.mockResolvedValue({ id: 91 });
    api.permissions.mockResolvedValue([]);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        AdminOperationStateService,
        {
          provide: AuthSessionService,
          useValue: { profile: signal({ id: 1 }), administrator: () => true },
        },
        { provide: AdministracionApiService, useValue: api },
      ],
    });
  });
  async function page() {
    const p = TestBed.runInInjectionContext(() => new AdministrarAccesos());
    await p.load();
    p.editUser();
    p.form.patchValue({
      nombreUsuario: 'ensayo',
      email: 'ensayo@example.invalid',
      contrasena: 'contrasena-de-ensayo',
      nombres: 'Persona',
      apellidos: 'Nueva',
    });
    p.userRoles.set([27]);
    return p;
  }
  it('crea persona y cuenta juntas, conserva el ID y limpia la contraseña incluso si falla el refresco', async () => {
    const p = await page();
    api.users.mockRejectedValue({ status: 503 });
    await p.saveUser();
    await p.saveUser();
    expect(api.createUser).toHaveBeenCalledTimes(1);
    expect(p.userId()).toBe(91);
    expect(p.form.controls.contrasena.value).toBe('');
    expect(api.createUser.mock.calls[0][0]).toMatchObject({
      nuevaPersona: { nombres: 'Persona', apellidos: 'Nueva', telefono: null },
      rolIds: [27],
    });
    expect(api.createUser.mock.calls[0][0].personaId).toBeUndefined();
  });
  it('vincula una persona existente sin enviar datos de una persona nueva', async () => {
    const p = await page();
    p.personMode.set('existing');
    p.form.controls.personaId.setValue(59);
    await p.saveUser();
    expect(api.createUser.mock.calls[0][0].personaId).toBe(59);
    expect(api.createUser.mock.calls[0][0].nuevaPersona).toBeUndefined();
  });
  it('no crea una cuenta sin roles ni acepta identificadores de personas ausentes del selector', async () => {
    const p = await page();
    p.userRoles.set([]);
    await p.saveUser();
    expect(api.createUser).not.toHaveBeenCalled();
    p.userRoles.set([27]);
    p.personMode.set('existing');
    p.form.controls.personaId.setValue(999);
    await p.saveUser();
    expect(api.createUser).not.toHaveBeenCalled();
  });
});
