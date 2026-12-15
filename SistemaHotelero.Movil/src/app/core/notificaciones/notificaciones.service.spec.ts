import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import type { HotelNotice } from '../../../../../ContratosFrontend/notificaciones.models';
import { noticeTarget } from '../../../../../ContratosFrontend/notificaciones.models';
import { ApiClientService } from '../api/api-client.service';
import { AuthSessionService } from '../auth/auth-session.service';
import { MobileSessionService } from '../session/mobile-session.service';

import { NotificacionesService } from './notificaciones.service';

/** Verifica lectura confirmada, aislamiento y rutas seguras; ningún contador se obtiene de la demostración. */
describe('Notificaciones reales', () => {
  const profile = signal<{ id: number } | null>({ id: 1 }),
    demoMode = signal(false);
  const api = { request: vi.fn() };
  const notice: HotelNotice = {
    clave: 'pedido:17:AA',
    categoria: 'pedido',
    referenciaId: 17,
    titulo: 'Pedido',
    detalle: 'Listo',
    fechaUtc: '2026-12-13T12:00:00Z',
    leida: false,
  };
  beforeEach(() => {
    profile.set({ id: 1 });
    demoMode.set(false);
    api.request.mockReset().mockResolvedValue({ consultadoUtc: notice.fechaUtc, notificaciones: [{ ...notice }] });
    TestBed.configureTestingModule({
      providers: [
        { provide: ApiClientService, useValue: api },
        { provide: AuthSessionService, useValue: { profile } },
        { provide: MobileSessionService, useValue: { demoMode } },
      ],
    });
  });
  function inbox() {
    const s = TestBed.inject(NotificacionesService);
    TestBed.tick();
    return s;
  }
  it('mantiene desconocido el contador antes de consultar y usa solo los avisos del servidor', async () => {
    const s = inbox();
    expect(s.loaded()).toBe(false);
    expect(api.request).not.toHaveBeenCalled();
    await s.refresh();
    expect(s.loaded()).toBe(true);
    expect(s.unread()).toBe(1);
  });
  it('evita dos escrituras simultáneas y refresca la lectura confirmada', async () => {
    const s = inbox();
    await s.refresh();
    let finish!: () => void;
    api.request.mockImplementation((method: string) =>
      method === 'PATCH'
        ? new Promise<void>((resolve) => {
            finish = resolve;
          })
        : Promise.resolve({ consultadoUtc: notice.fechaUtc, notificaciones: [{ ...notice, leida: true }] }),
    );
    const pending = s.mark([notice]);
    await s.mark([notice]);
    expect(api.request.mock.calls.filter((call) => call[0] === 'PATCH')).toHaveLength(1);
    finish();
    await pending;
    expect(s.unread()).toBe(0);
    expect(s.message()).toBe('Lectura guardada.');
  });
  it('no afirma lectura ni repite el envío cuando se pierde la respuesta', async () => {
    const s = inbox();
    await s.refresh();
    api.request.mockRejectedValue({ status: 0 });
    await s.mark([notice]);
    await s.mark([notice]);
    expect(s.uncertain()).toBe(true);
    expect(s.message()).toBe('');
    expect(s.items()[0].leida).toBe(false);
    expect(api.request.mock.calls.filter((call) => call[0] === 'PATCH')).toHaveLength(1);
  });
  it('descarta una respuesta tardía después de cerrar sesión', async () => {
    const s = inbox();
    let finish!: (value: unknown) => void;
    api.request.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const pending = s.refresh();
    profile.set(null);
    TestBed.tick();
    finish({ consultadoUtc: notice.fechaUtc, notificaciones: [notice] });
    await pending;
    expect(s.items()).toEqual([]);
    expect(s.loaded()).toBe(false);
  });
  it('la demostración no consulta ni conserva avisos de una identidad real', async () => {
    const s = inbox();
    await s.refresh();
    api.request.mockClear();
    demoMode.set(true);
    TestBed.tick();
    await s.refresh();
    expect(api.request).not.toHaveBeenCalled();
    expect(s.items()).toEqual([]);
  });
  it('solo permite destinos internos definidos y referencias válidas', () => {
    expect(noticeTarget(notice)).toBe('/app/orders/17');
    expect(noticeTarget({ ...notice, referenciaId: -1 })).toBeNull();
    expect(noticeTarget({ ...notice, categoria: 'https://example.invalid' } as unknown as HotelNotice)).toBeNull();
  });
});
