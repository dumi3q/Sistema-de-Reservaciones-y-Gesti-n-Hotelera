import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { ColaPedidos } from './cola-pedidos';
import { RestauranteApiService } from '../core/restaurante/restaurante-api.service';
import {
  nextOrderState,
  type RestaurantOrderDetail,
} from '../../../../ContratosFrontend/restaurante.models';

describe('Colas reales de pedidos', () => {
  const order = {
    id: 31,
    modalidad: 1,
    estadoPedido: 5,
    detalles: [],
    historial: [],
  } as unknown as RestaurantOrderDetail;
  const api = { orders: vi.fn(), detail: vi.fn(), advance: vi.fn(), cancel: vi.fn() };
  beforeEach(() => {
    Object.values(api).forEach((method) => method.mockReset());
    api.orders.mockResolvedValue([]);
    api.advance.mockResolvedValue({});
    TestBed.configureTestingModule({
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { data: { modality: 1 } } } },
        { provide: RestauranteApiService, useValue: api },
      ],
    });
  });
  function page(): ColaPedidos {
    return TestBed.runInInjectionContext(() => new ColaPedidos());
  }
  it('pagina la modalidad en el servidor y no mezcla mesas con habitaciones', async () => {
    const component = page();
    await component.load();
    expect(api.orders).toHaveBeenCalledWith(1, 1, undefined, false, undefined);
  });
  it('no entrega hasta confirmar y comunica el estado observado', async () => {
    const component = page();
    component.selected.set(order);
    component.prepare('advance');
    expect(api.advance).not.toHaveBeenCalled();
    await component.perform();
    expect(api.advance).toHaveBeenCalledExactlyOnceWith(order, 6);
    expect(component.message()).toContain('Entregado');
  });
  it('impide reintentar a ciegas si se pierde la respuesta', async () => {
    api.advance.mockRejectedValue({ status: 0 });
    const component = page();
    component.selected.set(order);
    component.prepare('advance');
    await component.perform();
    component.prepare('advance');
    await component.perform();
    expect(api.advance).toHaveBeenCalledTimes(1);
    expect(component.uncertain()).toBe(true);
    await component.load();
    expect(component.uncertain()).toBe(false);
  });
  it('exige un motivo y no permite cancelar durante preparación', async () => {
    const component = page();
    component.selected.set({ ...order, estadoPedido: 1 });
    component.prepare('cancel');
    await component.perform();
    expect(api.cancel).not.toHaveBeenCalled();
    expect(component.error()).toContain('motivo');
    component.pending.set(null);
    component.selected.set({ ...order, estadoPedido: 3 });
    component.prepare('cancel');
    expect(component.pending()).toBeNull();
  });
  it('mantiene el éxito aunque falle la actualización posterior', async () => {
    api.orders.mockRejectedValue({ status: 0 });
    const component = page();
    component.selected.set(order);
    component.prepare('advance');
    await component.perform();
    expect(component.message()).toContain('Entregado');
    expect(component.selected()).toBeNull();
    expect(api.advance).toHaveBeenCalledTimes(1);
  });
  it('respeta la secuencia de cocina y distingue entrega en mesa de envío a habitación', () => {
    expect(nextOrderState({ ...order, estadoPedido: 3 })).toBe(4);
    expect(nextOrderState({ ...order, estadoPedido: 4 })).toBe(5);
    expect(nextOrderState({ ...order, modalidad: 2, estadoPedido: 4 })).toBe(6);
    expect(nextOrderState({ ...order, estadoPedido: 6 })).toBeNull();
  });
});
