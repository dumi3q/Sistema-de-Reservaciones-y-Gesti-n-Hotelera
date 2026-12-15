import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AlertController } from '@ionic/angular';

import { AuthSessionService } from '../auth/auth-session.service';

import { SolicitudesApiService } from './solicitudes-api.service';
import { SolicitudesStateService } from './solicitudes-state.service';

/** Verifica escritura única y aislamiento de identidad, no detalles visuales del componente. */
describe('Servicios móviles conectados', () => {
  const profile = signal<{ id: number } | null>({ id: 1 });
  const api = { list: vi.fn(), rooms: vi.fn(), types: vi.fn(), detail: vi.fn() };
  beforeEach(() => {
    profile.set({ id: 1 });
    Object.values(api).forEach((mock) => mock.mockReset());
    api.list.mockResolvedValue([]);
    api.rooms.mockResolvedValue([]);
    api.types.mockResolvedValue([]);
    TestBed.configureTestingModule({
      providers: [
        SolicitudesStateService,
        { provide: AuthSessionService, useValue: { profile } },
        { provide: SolicitudesApiService, useValue: api },
        { provide: AlertController, useValue: {} },
      ],
    });
  });
  function state() {
    const state = TestBed.inject(SolicitudesStateService);
    TestBed.tick();
    return state;
  }
  it('envía una sola escritura aunque se toque dos veces', async () => {
    const s = state();
    let finish!: () => void;
    const request = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const first = s.write(request, 'Guardado');
    await s.write(request, 'Guardado');
    expect(request).toHaveBeenCalledTimes(1);
    finish();
    await first;
    expect(s.message()).toBe('Guardado');
  });
  it('exige actualizar tras una respuesta incierta y conserva el éxito si falla la recarga', async () => {
    const s = state();
    await s.write(() => Promise.resolve(), 'Servicio completado');
    api.list.mockRejectedValue({ status: 0 });
    await s.load('worker');
    expect(s.message()).toBe('Servicio completado');
    expect(s.uncertain()).toBe(true);
    const request = vi.fn();
    await s.write(request, 'Otra vez');
    expect(request).not.toHaveBeenCalled();
    api.list.mockResolvedValue([]);
    await s.load('worker');
    expect(s.uncertain()).toBe(false);
  });
  it('descarta una lectura tardía de otra identidad', async () => {
    const s = state();
    let finish!: (data: unknown[]) => void;
    api.list.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const pending = s.load('worker');
    profile.set({ id: 2 });
    TestBed.tick();
    finish([{ id: 81 }]);
    await pending;
    expect(s.requests()).toEqual([]);
  });
  it('no anuncia una escritura después de cerrar sesión', async () => {
    const s = state();
    let finish!: () => void;
    const pending = s.write(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
      'Completada',
    );
    profile.set(null);
    TestBed.tick();
    finish();
    expect(await pending).toBe(false);
    expect(s.message()).toBe('');
  });
});
