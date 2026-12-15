import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import type {
  RestaurantDish,
  RoomOrderStay,
  RestaurantOrderDetail,
} from '../../../../../ContratosFrontend/restaurante.models';
import { AuthSessionService } from '../auth/auth-session.service';

import { GuestRoomCartService } from './guest-room-cart.service';
import { RestaurantApiService } from './restaurant-api.service';

describe('Carrito real de habitación', () => {
  const profile = signal<{ id: number } | null>({ id: 1 });
  const dish = { id: 8, nombre: 'Sopa', precio: 10, disponible: true } as RestaurantDish;
  const stay = {
    estadiaId: 3,
    clienteId: 7,
    cuentaId: 9,
    habitacion: '101',
    edificio: 'Jardín',
  } as RoomOrderStay;
  const quote = { subtotal: 10, impuestos: 1.3, total: 11.3, detalles: [] };
  const api = { menu: vi.fn(), quote: vi.fn(), createRoom: vi.fn(), edit: vi.fn(), cancel: vi.fn() };
  beforeEach(() => {
    Object.values(api).forEach((method) => method.mockReset());
    profile.set({ id: 1 });
    api.quote.mockResolvedValue(quote);
    api.createRoom.mockResolvedValue({ id: 11, total: 11.3 });
    TestBed.configureTestingModule({
      providers: [
        GuestRoomCartService,
        { provide: AuthSessionService, useValue: { profile } },
        { provide: RestaurantApiService, useValue: api },
      ],
    });
  });
  function cart(): GuestRoomCartService {
    const service = TestBed.inject(GuestRoomCartService);
    TestBed.tick();
    service.menu.set([dish]);
    service.adjust(8, 1);
    service.stayId.set(3);
    return service;
  }
  it('no envía sin cotizar y exige recotizar al cambiar cantidades, notas o precios', async () => {
    const service = cart();
    expect(await service.submit([stay])).toBe(false);
    await service.price();
    expect(service.quote()?.total).toBe(11.3);
    service.note(8, 'Sin sal');
    expect(service.quote()).toBeNull();
    await service.price();
    service.menu.set([{ ...dish, precio: 12 }]);
    expect(service.quote()).toBeNull();
    expect(api.createRoom).not.toHaveBeenCalled();
  });
  it('usa los identificadores del destino autorizado y el importe cotizado por el servidor', async () => {
    const service = cart();
    await service.price();
    expect(await service.submit([stay])).toBe(true);
    expect(api.createRoom).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        clienteId: 7,
        cuentaId: 9,
        estadiaId: 3,
        modalidad: 1,
        totalEsperado: 11.3,
        detalles: [{ platilloId: 8, cantidad: 1, instrucciones: null }],
      }),
    );
    expect(service.count()).toBe(0);
    expect(service.message()).toContain('#11');
  });
  it('bloquea nuevos envíos cuando se pierde la respuesta y conserva el borrador para revisión', async () => {
    api.createRoom.mockRejectedValue({ status: 0 });
    const service = cart();
    await service.price();
    await service.submit([stay]);
    await service.price();
    await service.submit([stay]);
    expect(api.createRoom).toHaveBeenCalledTimes(1);
    expect(service.uncertain()).toBe(true);
    expect(service.count()).toBe(1);
    service.adjust(8, 1);
    expect(service.count()).toBe(1);
  });
  it('conserva platillos agotados para quitarlos y no permite enviarlos', async () => {
    const service = cart();
    service.menu.set([]);
    expect(service.rows()).toHaveLength(1);
    expect(service.unavailable()).toBe(true);
    await service.price();
    expect(api.quote).not.toHaveBeenCalled();
    service.adjust(8, -1);
    expect(service.count()).toBe(0);
  });
  it('edita el pedido original sin crear uno nuevo', async () => {
    const service = cart();
    service.reset();
    service.beginEdit({
      id: 12,
      modalidad: 1,
      estadoPedido: 2,
      instrucciones: 'Tocar puerta',
      detalles: [{ platilloId: 8, platillo: 'Sopa', cantidad: 1, instrucciones: 'Sin sal' }],
    } as RestaurantOrderDetail);
    await service.price();
    expect(api.quote).toHaveBeenCalledWith([{ platilloId: 8, cantidad: 1, instrucciones: 'Sin sal' }], 12);
    expect(await service.submit([])).toBe(true);
    expect(api.edit).toHaveBeenCalledWith(12, expect.any(Array), 'Tocar puerta', 11.3);
    expect(api.createRoom).not.toHaveBeenCalled();
  });
  it('elimina el borrador al salir y descarta respuestas de una sesión anterior', async () => {
    let finish!: (value: { id: number; total: number }) => void;
    api.createRoom.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const service = cart();
    await service.price();
    const submitting = service.submit([stay]);
    profile.set(null);
    TestBed.tick();
    expect(service.count()).toBe(0);
    finish({ id: 99, total: 11.3 });
    await submitting;
    expect(service.message()).toBe('');
    expect(service.count()).toBe(0);
  });
  it('permite conservar la selección anónima al iniciar sesión', () => {
    profile.set(null);
    const service = cart();
    profile.set({ id: 2 });
    TestBed.tick();
    expect(service.count()).toBe(1);
  });
  it('rechaza el total cambiado sin repetir la escritura ni vaciar el carrito', async () => {
    api.createRoom.mockRejectedValue({ status: 409, error: { mensaje: 'El precio cambió.' } });
    const service = cart();
    await service.price();
    await service.submit([stay]);
    expect(service.quote()).toBeNull();
    expect(service.count()).toBe(1);
    expect(service.error()).toContain('precio cambió');
  });
  it('cancela con motivo y bloquea reintentos si su respuesta se pierde', async () => {
    const service = cart();
    expect(await service.cancel(12, '  ')).toBe(false);
    expect(api.cancel).not.toHaveBeenCalled();
    api.cancel.mockRejectedValue({ status: 0 });
    await service.cancel(12, 'Cambio de planes');
    await service.cancel(12, 'Cambio de planes');
    expect(api.cancel).toHaveBeenCalledExactlyOnceWith(12, 'Cambio de planes');
    expect(service.uncertain()).toBe(true);
  });
  it('no muestra una cancelación de la sesión anterior después de salir', async () => {
    let finish!: () => void;
    api.cancel.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const service = cart();
    const cancelling = service.cancel(12, 'Cambio de planes');
    profile.set(null);
    TestBed.tick();
    finish();
    await cancelling;
    expect(service.message()).toBe('');
    expect(service.uncertain()).toBe(false);
  });
});
