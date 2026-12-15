import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthSessionService } from '../auth/auth-session.service';
import { AdminOperationStateService } from './admin-operation-state.service';

/** Verifica autorización, aislamiento de cuenta y resultado incierto sin simular permisos locales. */
describe('Operación administrativa', () => {
  const profile = signal<{ id: number } | null>({ id: 1 });
  beforeEach(() => {
    profile.set({ id: 1 });
    TestBed.configureTestingModule({
      providers: [
        AdminOperationStateService,
        { provide: AuthSessionService, useValue: { profile, administrator: () => !!profile() } },
      ],
    });
  });
  async function state() {
    const s = TestBed.inject(AdminOperationStateService);
    TestBed.tick();
    await s.read(
      () => Promise.resolve(),
      () => {},
      () => {},
    );
    return s;
  }
  it('no escribe sin una lectura válida y no duplica una escritura pendiente', async () => {
    const s = TestBed.inject(AdminOperationStateService),
      request = vi.fn();
    await s.write(request, 'Guardado');
    expect(request).not.toHaveBeenCalled();
    await s.read(
      () => Promise.resolve(),
      () => {},
      () => {},
    );
    let finish!: () => void;
    request.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const pending = s.write(request, 'Guardado');
    await s.write(request, 'Guardado');
    expect(request).toHaveBeenCalledTimes(1);
    finish();
    await pending;
  });
  it('mantiene el éxito si falla el refresco y exige actualizar antes de volver a escribir', async () => {
    const s = await state();
    await s.write(() => Promise.resolve(), 'Cuenta creada');
    const clear = vi.fn();
    await s.read(
      () => Promise.reject({ status: 503 }),
      () => {},
      clear,
    );
    expect(s.notice()).toBe('Cuenta creada');
    expect(s.ready()).toBe(false);
    expect(clear).toHaveBeenCalledOnce();
    const request = vi.fn();
    await s.write(request, 'Repetir');
    expect(request).not.toHaveBeenCalled();
  });
  it('descarta datos de otra identidad y no anuncia éxitos después de cerrar sesión', async () => {
    const s = await state();
    let finish!: (data: number) => void;
    const apply = vi.fn();
    const read = s.read(
      () =>
        new Promise<number>((resolve) => {
          finish = resolve;
        }),
      apply,
      () => {},
    );
    profile.set({ id: 2 });
    TestBed.tick();
    finish(7);
    await read;
    expect(apply).not.toHaveBeenCalled();
    await s.read(
      () => Promise.resolve(),
      () => {},
      () => {},
    );
    let done!: () => void;
    const write = s.write(
      () =>
        new Promise<void>((resolve) => {
          done = resolve;
        }),
      'Guardado',
    );
    profile.set(null);
    TestBed.tick();
    done();
    expect(await write).toBeNull();
    expect(s.notice()).toBe('');
  });
  it('rechaza reintentos de un conflicto hasta consultar otra vez', async () => {
    const s = await state(),
      request = vi.fn().mockRejectedValue({ status: 409 });
    await s.write(request, 'Guardado');
    await s.write(request, 'Guardado');
    expect(request).toHaveBeenCalledTimes(1);
    await s.read(
      () => Promise.resolve(),
      () => {},
      () => {},
    );
    expect(s.uncertain()).toBe(false);
  });
});
