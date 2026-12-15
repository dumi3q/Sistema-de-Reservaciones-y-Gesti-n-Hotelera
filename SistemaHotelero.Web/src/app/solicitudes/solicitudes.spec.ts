import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { Solicitudes } from './solicitudes';
import { AuthSessionService } from '../core/auth/auth-session.service';
import { SolicitudesApiService } from '../core/solicitudes/solicitudes-api.service';

/** Comprueba seguridad de interacción: escritura única, incertidumbre y respuestas tardías. */
describe('Solicitudes conectadas', () => {
  const api = {
    rooms: vi.fn(),
    types: vi.fn(),
    list: vi.fn(),
    workers: vi.fn(),
    create: vi.fn(),
    detail: vi.fn(),
    assign: vi.fn(),
    cancel: vi.fn(),
  };
  beforeEach(() => {
    Object.values(api).forEach((mock) => mock.mockReset());
    api.rooms.mockResolvedValue([
      { habitacionId: 17, habitacion: 'A-101', edificio: 'A', estadoHabitacion: 3, ocupada: true },
    ]);
    api.types.mockResolvedValue([{ id: 29, nombre: 'Toallas', area: 1, activo: true }]);
    api.list.mockResolvedValue([]);
    api.workers.mockResolvedValue([]);
    api.create.mockResolvedValue({ id: 81 });
    TestBed.configureTestingModule({
      providers: [
        { provide: SolicitudesApiService, useValue: api },
        { provide: AuthSessionService, useValue: { profile: signal({ id: 7 }), can: () => true } },
        { provide: ActivatedRoute, useValue: { snapshot: { data: {} } } },
      ],
    });
  });

  async function page() {
    const page = TestBed.runInInjectionContext(() => new Solicitudes());
    await page.load();
    page.type.set('29');
    page.notes.set('Dos toallas, por favor');
    return page;
  }

  it('usa la habitación y el tipo reales y no permite dos envíos simultáneos', async () => {
    const p = await page();
    let finish!: () => void;
    api.create.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const pending = p.submit();
    await p.submit();
    expect(api.create).toHaveBeenCalledExactlyOnceWith(
      {
        habitacionId: 17,
        tipoSolicitudId: 29,
        descripcion: 'Dos toallas, por favor',
        prioridad: 2,
      },
      false,
    );
    finish();
    await pending;
  });

  it('bloquea el reintento si se pierde la respuesta y vuelve a habilitarlo tras consultar', async () => {
    const p = await page();
    api.create.mockRejectedValue({ status: 0 });
    await p.submit();
    await p.submit();
    expect(api.create).toHaveBeenCalledTimes(1);
    expect(p.uncertain()).toBe(true);
    await p.load();
    expect(p.uncertain()).toBe(false);
  });

  it('conserva el éxito y bloquea otro envío si falla la recarga después de guardar', async () => {
    const p = await page();
    api.list.mockRejectedValue({ status: 503 });
    await p.submit();
    expect(p.message()).toContain('registrada');
    expect(p.uncertain()).toBe(true);
    p.notes.set('Otro intento');
    await p.submit();
    expect(api.create).toHaveBeenCalledTimes(1);
  });

  it('descarta respuestas pendientes después de abandonar la página', async () => {
    const p = await page();
    let finish!: (items: unknown[]) => void;
    api.list.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const loading = p.load();
    p.ngOnDestroy();
    finish([{ id: 99 }]);
    await loading;
    expect(p.requests()).toEqual([]);
  });
});
