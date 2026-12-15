import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { ComandaMesa } from './comanda-mesa';
import { RestauranteApiService } from '../core/restaurante/restaurante-api.service';
import { SalonApiService } from '../core/restaurante/salon-api.service';
import type { RestaurantDish } from '../../../../ContratosFrontend/restaurante.models';
import type { SalonTable } from '../../../../ContratosFrontend/salon.models';
describe('Comanda de mesa real', () => {
  const dish = {
    id: 8,
    nombre: 'Sopa',
    categoriaNombre: 'Entradas',
    precio: 10,
    disponible: true,
  } as RestaurantDish;
  const api = { quote: vi.fn(), createTable: vi.fn(), orders: vi.fn(), menu: vi.fn() };
  const salon = { map: vi.fn() };
  beforeEach(() => {
    Object.values(api).forEach((m) => m.mockReset());
    salon.map.mockReset();
    api.quote.mockResolvedValue({ subtotal: 10, impuestos: 1.3, total: 11.3, detalles: [] });
    api.createTable.mockResolvedValue({ id: 31, cuentaId: 90 });
    api.orders.mockResolvedValue([]);
    api.menu.mockResolvedValue([dish]);
    salon.map.mockResolvedValue({ mesas: [{ reservacionMesaId: 70, estado: 'Por tomar orden' }] });
    TestBed.configureTestingModule({
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: new Map([['id', '70']]) } } },
        { provide: RestauranteApiService, useValue: api },
        { provide: SalonApiService, useValue: salon },
      ],
    });
  });
  function page() {
    const p = TestBed.runInInjectionContext(() => new ComandaMesa());
    p.menu.set([dish]);
    p.table.set({ reservacionMesaId: 70 } as SalonTable);
    p.adjust(dish, 1);
    return p;
  }
  it('no crea ni abre cuenta al seleccionar platillos o cotizar', async () => {
    const p = page();
    await p.price();
    expect(api.createTable).not.toHaveBeenCalled();
    expect(p.quote()?.total).toBe(11.3);
    p.note(8, 'Sin sal');
    expect(p.quote()).toBeNull();
  });
  it('solo envía el identificador de la visita, notas y el total confirmado', async () => {
    const p = page();
    await p.price();
    await p.submit();
    expect(api.createTable).toHaveBeenCalledExactlyOnceWith(
      70,
      [{ platilloId: 8, cantidad: 1, instrucciones: null }],
      null,
      11.3,
    );
    expect(p.details()).toEqual([]);
    expect(p.message()).toContain('#31');
  });
  it('bloquea reintentos si la respuesta se perdió', async () => {
    api.createTable.mockRejectedValue({ status: 0 });
    const p = page();
    await p.price();
    await p.submit();
    await p.price();
    await p.submit();
    expect(api.createTable).toHaveBeenCalledTimes(1);
    expect(p.uncertain()).toBe(true);
  });
  it('retira la mesa si falla el refresco en vez de permitir escribir con una visita falsa', async () => {
    const p = page();
    salon.map.mockRejectedValue({ status: 0 });
    await p.load();
    expect(p.table()).toBeNull();
  });
});
