import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SalonApiService } from '../core/restaurante/salon-api.service';
import type { SalonTable } from '../../../../ContratosFrontend/salon.models';
import { Restaurante } from './restaurante';

describe('Mapa real del salón', () => {
  const waiting = {
    id: 31,
    numero: 'R1',
    capacidad: 4,
    ubicacion: 1,
    estado: 'Por tomar orden',
    personas: 3,
    minutos: 8,
    cuentaIds: [],
    saldo: 0,
    reservacionMesaId: 80,
    clienteNombre: 'Titular',
  } as SalonTable;
  const api = { map: vi.fn() };
  beforeEach(() => {
    api.map.mockReset();
    TestBed.configureTestingModule({
      imports: [Restaurante],
      providers: [provideRouter([]), { provide: SalonApiService, useValue: api }],
    });
  });
  it('cuenta atención y comensales sin sumar reservas que aún no llegaron', () => {
    const page = TestBed.createComponent(Restaurante).componentInstance;
    page.tables.set([
      waiting,
      { ...waiting, id: 32, estado: 'Reservada', personas: 4 },
      { ...waiting, id: 33, estado: 'Listo para servir' },
      { ...waiting, id: 34, estado: 'Libre', personas: 0 },
    ]);
    expect(page.needsAttention()).toBe(2);
    expect(page.people()).toBe(6);
    expect(page.count('Libre')).toBe(1);
  });
  it('los avisos filtran globalmente y vuelven a mostrar todos al pulsar de nuevo', () => {
    const page = TestBed.createComponent(Restaurante).componentInstance;
    page.tables.set([waiting]);
    page.chooseArea('Piscina');
    page.showStatus('Por tomar orden');
    expect(page.area()).toBe('Todas las áreas');
    expect(page.filteredTables()).toHaveLength(1);
    page.showStatus('Por tomar orden');
    expect(page.statusFilter()).toBe('Todos');
  });
  it('limpia selección y mesas si falla una lectura para no mostrar disponibilidad falsa', async () => {
    const page = TestBed.createComponent(Restaurante).componentInstance;
    page.tables.set([waiting]);
    page.selectedId.set(31);
    api.map.mockRejectedValue({ status: 0 });
    await page.load();
    expect(page.tables()).toEqual([]);
    expect(page.selected()).toBeNull();
    expect(page.error()).toContain('conectar');
  });
});
