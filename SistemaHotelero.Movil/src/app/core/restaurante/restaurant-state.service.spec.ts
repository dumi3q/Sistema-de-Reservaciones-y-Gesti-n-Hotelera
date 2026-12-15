import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { AuthSessionService } from '../auth/auth-session.service';

import { RestaurantStateService } from './restaurant-state.service';

describe('Estado real del restaurante móvil', () => {
  const profile = signal<{ id: number } | null>({ id: 1 });
  beforeEach(() => {
    profile.set({ id: 1 });
    TestBed.configureTestingModule({
      providers: [RestaurantStateService, { provide: AuthSessionService, useValue: { profile } }],
    });
  });
  function state() {
    const s = TestBed.inject(RestaurantStateService);
    TestBed.tick();
    return s;
  }
  it('no envía una segunda escritura mientras la primera está pendiente', async () => {
    const s = state();
    let finish!: (v: number) => void;
    const request = vi.fn(
      () =>
        new Promise<number>((resolve) => {
          finish = resolve;
        }),
    );
    const first = s.write(request, 'Entregado');
    await s.write(request, 'Entregado');
    expect(request).toHaveBeenCalledTimes(1);
    finish(1);
    await first;
    expect(s.message()).toBe('Entregado');
  });
  it('bloquea reintentos ciegos si la respuesta se pierde o el estado cambió', async () => {
    const s = state();
    const request = vi.fn().mockRejectedValue({ status: 409, error: { mensaje: 'Estado cambiado' } });
    await s.write(request, 'Entrega');
    await s.write(request, 'Entrega');
    expect(request).toHaveBeenCalledTimes(1);
    expect(s.uncertain()).toBe(true);
    expect(s.error()).toContain('Estado cambiado');
  });
  it('no borra un éxito confirmado cuando falla únicamente el refresco', async () => {
    const s = state();
    await s.write(() => Promise.resolve(1), 'Entrega registrada');
    await s.read(() => Promise.reject({ status: 0 }));
    expect(s.message()).toBe('Entrega registrada');
    expect(s.error()).toContain('conectar');
  });
  it('descarta respuestas y mensajes de otra cuenta después de salir', async () => {
    const s = state();
    let finish!: (v: number) => void;
    const pending = s.write(
      () =>
        new Promise<number>((r) => {
          finish = r;
        }),
      'Pedido creado',
    );
    profile.set(null);
    TestBed.tick();
    finish(1);
    expect(await pending).toBeNull();
    expect(s.message()).toBe('');
    expect(s.busy()).toBe(false);
  });
  it('descarta lecturas de otra cuenta y limpia sus datos visibles', async () => {
    const s = state();
    let finish!: (v: string[]) => void;
    const pending = s.read(
      () =>
        new Promise<string[]>((r) => {
          finish = r;
        }),
    );
    profile.set({ id: 2 });
    TestBed.tick();
    finish(['datos anteriores']);
    expect(await pending).toBeNull();
    expect(s.orders()).toEqual([]);
  });
});
