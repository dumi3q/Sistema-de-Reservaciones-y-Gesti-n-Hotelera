import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthSessionService } from '../core/auth/auth-session.service';
import { InformacionApiService } from '../core/informacion/informacion-api.service';
import { InformacionStateService } from '../core/informacion/informacion-state.service';
import { Dashboard } from './dashboard';

/** Verifica que el calendario no invente estadísticas ni dependa de una cantidad fija de habitaciones. */
describe('Panel conectado', () => {
  const api = { panel: vi.fn() };
  const snapshot = {
    consultadoUtc: '2026-12-13T12:00:00Z',
    hoy: '2026-12-13',
    totalHabitaciones: 3,
    huespedesAlojados: 2,
    porEstado: [
      { estado: 1, cantidad: 2 },
      { estado: 3, cantidad: 1 },
    ],
    edificios: [{ id: 91, codigo: 'A', nombre: 'Edificio A', total: 3, disponibles: 2 }],
    movimientos: [
      {
        lineaId: 17,
        reservacionId: 9,
        codigoReserva: 'HOT-9',
        cliente: 'Persona de ensayo',
        habitacion: 'A-101',
        personas: 2,
        fecha: '2026-12-13',
        tipo: 'Llegada',
        registroUtc: null,
      },
    ],
  };
  beforeEach(() => {
    api.panel.mockReset().mockResolvedValue(snapshot);
    TestBed.configureTestingModule({
      providers: [
        InformacionStateService,
        {
          provide: AuthSessionService,
          useValue: { profile: signal({ id: 1 }), can: () => true, administrator: () => true },
        },
        { provide: InformacionApiService, useValue: api },
      ],
    });
  });
  async function page() {
    const p = TestBed.runInInjectionContext(() => new Dashboard());
    await p.load();
    return p;
  }
  it('conserva el inventario y huéspedes reales al consultar otra fecha', async () => {
    const p = await page();
    p.day.set('2026-12-13');
    expect(p.count('Llegada')).toBe(1);
    p.selectDay('2026-12-14');
    expect(p.dayEvents()).toHaveLength(0);
    expect(p.data()?.huespedesAlojados).toBe(2);
    expect(p.rooms(3)).toBe(1);
    expect(p.data()?.totalHabitaciones).toBe(3);
  });
  it('consulta una agenda de seis semanas al cambiar de mes', async () => {
    const p = await page();
    p.month.set(new Date('2026-12-01T12:00:00Z'));
    p.shiftMonth(1);
    expect(p.calendarDays()).toHaveLength(42);
    expect(p.day()).toBe('2027-01-01');
    expect(api.panel).toHaveBeenLastCalledWith('2026-12-28', '2027-02-08');
  });
  it('retira los indicadores si falla el refresco, sin mostrar ceros como si fueran datos confirmados', async () => {
    const p = await page();
    api.panel.mockRejectedValue({ status: 503 });
    await p.load();
    expect(p.data()).toBeNull();
    expect(p.state.ready()).toBe(false);
  });
});
