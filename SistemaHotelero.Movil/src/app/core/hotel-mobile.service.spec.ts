import { TestBed } from '@angular/core/testing';

import { HotelMobileService } from './hotel-mobile.service';

describe('HotelMobileService: recorridos de demostración', () => {
  let service: HotelMobileService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(HotelMobileService);
  });

  it('rechaza fechas pasadas y capacidad insuficiente para niños', () => {
    expect(service.validDates(service.today(-1), service.today(2))).toBe(false);
    expect(service.available(service.rooms[0], service.today(), service.today(2), 1, 1)).toBe(false);
    expect(service.available(service.rooms[1], service.today(), service.today(2), 2, 1)).toBe(true);
  });

  it('impide reservas que se solapan y libera fechas después de cancelar', () => {
    const room = service.rooms[1];
    const id = service.reserve(room, service.today(), service.today(2), 2, 1)!;
    expect(service.available(room, service.today(), service.today(1), 1)).toBe(false);
    service.cancel(id);
    expect(service.available(room, service.today(), service.today(1), 1)).toBe(true);
  });

  it('acepta abonos de centavos completos y evita superar el saldo', () => {
    const id = service.reserve(service.rooms[0], service.today(), service.today(2), 1)!;
    expect(service.pay(id, 0.001, 'Tarjeta')).toBe(false);
    expect(service.pay(id, 150, 'Tarjeta')).toBe(false);
    expect(service.pay(id, 10, 'Tarjeta')).toBe(true);
    expect(service.balance(id)).toBe(110);
  });

  it('conserva el carrito si no hay una reserva válida o no hay conexión', () => {
    service.adjust(1, 1);
    expect(service.sendOrder('', '', 'inexistente')).toBe(false);
    const id = service.reserve(service.rooms[0], service.today(), service.today(2), 1)!;
    service.online.set(false);
    expect(service.sendOrder('', '', id)).toBe(false);
    expect(service.cartCount()).toBe(1);
    expect(service.orders()).toHaveLength(0);
  });

  it('registra la hora y permite cancelar solo antes de preparar', () => {
    const id = service.reserve(service.rooms[0], service.today(), service.today(2), 1)!;
    service.adjust(1, 1);
    expect(service.sendOrder('Sin natilla', '12:30', id)).toBe(true);
    const order = service.orders()[0];
    expect(order.desired).toBe('12:30');
    expect(order.roomId).toBe(service.rooms[0].id);
    service.previewOrder(order.id);
    service.previewOrder(order.id);
    expect(service.orders()[0].status).toBe('Preparando');
    service.cancelOrder(order.id);
    expect(service.orders()[0].status).toBe('Preparando');
  });

  it('marca avisos individuales y mantiene el destino de cada ficha', () => {
    const id = service.reserve(service.rooms[0], service.today(), service.today(2), 1)!;
    service.notify('Otro aviso');
    service.readNotice(service.notices()[0].id);
    expect(service.unread()).toBe(1);
    expect(service.notices()[1].target).toBe('/app/bookings/' + id);
  });
});
