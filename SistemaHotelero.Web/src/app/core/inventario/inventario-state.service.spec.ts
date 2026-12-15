import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthSessionService } from '../auth/auth-session.service';
import { InventarioApiService } from './inventario-api.service';
import { InventarioStateService } from './inventario-state.service';

/** Comprueba aislamiento, fallos de refresco y prevención de escrituras duplicadas. */
describe('Inventario administrativo conectado', () => {
  const profile = signal<{ id: number } | null>({ id: 1 });
  const api = {
    types: vi.fn(),
    buildings: vi.fn(),
    rooms: vi.fn(),
    amenities: vi.fn(),
    rules: vi.fn(),
    room: vi.fn(),
    blocks: vi.fn(),
    history: vi.fn(),
  };
  beforeEach(() => {
    profile.set({ id: 1 });
    Object.values(api).forEach((fn) => fn.mockReset().mockResolvedValue([]));
    TestBed.configureTestingModule({
      providers: [
        InventarioStateService,
        { provide: AuthSessionService, useValue: { profile, can: () => !!profile() } },
        { provide: InventarioApiService, useValue: api },
      ],
    });
  });
  async function state() {
    const s = TestBed.inject(InventarioStateService);
    TestBed.tick();
    await s.load('rooms');
    return s;
  }
  it('no permite escrituras antes de haber consultado inventario autorizado', async () => {
    const s = TestBed.inject(InventarioStateService),
      write = vi.fn();
    await s.write(write, 'Guardado');
    expect(write).not.toHaveBeenCalled();
  });
  it('envía una sola escritura ante dos intentos simultáneos', async () => {
    const s = await state();
    let finish!: () => void;
    const write = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const pending = s.write(write, 'Guardado');
    await s.write(write, 'Guardado');
    expect(write).toHaveBeenCalledTimes(1);
    finish();
    await pending;
    expect(s.notice()).toBe('Guardado');
    expect(s.uncertain()).toBe(true);
  });
  it('conserva el éxito si falla la recarga y no permite repetir una creación confirmada', async () => {
    const s = await state();
    await s.write(() => Promise.resolve({ id: 42 }), 'Habitación creada');
    api.rooms.mockRejectedValue({ status: 503 });
    await s.load('rooms');
    expect(s.notice()).toBe('Habitación creada');
    expect(s.ready()).toBe(false);
    const write = vi.fn();
    await s.write(write, 'Otra creación');
    expect(write).not.toHaveBeenCalled();
  });
  it('exige actualizar después de un conflicto o de perder la respuesta', async () => {
    const s = await state(),
      write = vi.fn().mockRejectedValue({ status: 409, error: { mensaje: 'Datos cambiados' } });
    await s.write(write, 'Guardado');
    await s.write(write, 'Guardado');
    expect(write).toHaveBeenCalledTimes(1);
    expect(s.error()).toContain('Datos cambiados');
    await s.load('rooms');
    expect(s.uncertain()).toBe(false);
  });
  it('descarta lecturas de otra cuenta y elimina datos previamente visibles', async () => {
    const s = await state();
    let finish!: (rooms: unknown[]) => void;
    api.rooms.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const pending = s.load('rooms');
    profile.set({ id: 2 });
    TestBed.tick();
    finish([{ id: 88 }]);
    await pending;
    expect(s.rooms()).toEqual([]);
    expect(s.ready()).toBe(false);
  });
  it('no muestra éxito después de abandonar la pantalla', async () => {
    const s = await state();
    let finish!: () => void;
    const pending = s.write(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
      'Guardado',
    );
    s.ngOnDestroy();
    finish();
    expect(await pending).toBeNull();
    expect(s.notice()).toBe('');
  });
});
