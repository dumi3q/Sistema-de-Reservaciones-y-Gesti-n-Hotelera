import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  hotelToday,
  validReportRange,
  shiftDate,
  csvCell,
} from '../../../../../ContratosFrontend/informacion.models';
import { AuthSessionService } from '../auth/auth-session.service';
import { InformacionStateService } from './informacion-state.service';

/** Cubre concurrencia de lecturas, cambio de cuenta y formatos de fecha/exportación. */
describe('Información consultada', () => {
  const profile = signal<{ id: number } | null>({ id: 1 });
  beforeEach(() => {
    profile.set({ id: 1 });
    TestBed.configureTestingModule({
      providers: [
        InformacionStateService,
        {
          provide: AuthSessionService,
          useValue: { profile, administrator: () => true, can: () => true },
        },
      ],
    });
  });
  it('aplica únicamente la última consulta aunque la anterior termine después', async () => {
    const s = TestBed.inject(InformacionStateService);
    TestBed.tick();
    let finish!: (n: number) => void;
    const apply = vi.fn();
    const first = s.read(
      () =>
        new Promise<number>((resolve) => {
          finish = resolve;
        }),
      apply,
      () => {},
    );
    await s.read(
      () => Promise.resolve(2),
      apply,
      () => {},
    );
    finish(1);
    await first;
    expect(apply).toHaveBeenCalledExactlyOnceWith(2);
  });
  it('descarta respuestas de otra cuenta y cancela lecturas de un filtro inválido', async () => {
    const s = TestBed.inject(InformacionStateService);
    TestBed.tick();
    let finish!: (n: number) => void;
    const apply = vi.fn();
    const first = s.read(
      () =>
        new Promise<number>((resolve) => {
          finish = resolve;
        }),
      apply,
      () => {},
    );
    profile.set({ id: 2 });
    TestBed.tick();
    finish(1);
    await first;
    expect(apply).not.toHaveBeenCalled();
    const second = s.read(
      () =>
        new Promise<number>((resolve) => {
          finish = resolve;
        }),
      apply,
      () => {},
    );
    s.invalidate();
    finish(2);
    await second;
    expect(apply).not.toHaveBeenCalled();
    expect(s.ready()).toBe(false);
  });
  it('usa el día de Costa Rica al cruzar medianoche UTC y valida fechas reales', () => {
    expect(hotelToday(new Date('2026-12-14T02:00:00Z'))).toBe('2026-12-13');
    expect(validReportRange('2026-02-30', '2026-03-03')).toBe(false);
    expect(validReportRange('2026-12-13', '2026-12-14')).toBe(true);
    expect(validReportRange('2026-01-01', '2028-01-01')).toBe(false);
    expect(shiftDate('2027-01-01', -1)).toBe('2026-12-31');
  });
  it('escapa comillas y neutraliza fórmulas en campos de texto del CSV', () => {
    expect(csvCell('Usuario, "Ensayo"')).toBe('"Usuario, ""Ensayo"""');
    expect(csvCell('=HYPERLINK(1)')).toBe('"\'=HYPERLINK(1)"');
    expect(csvCell('  +SUM(1)')).toBe('"\'  +SUM(1)"');
    expect(csvCell(-12.5)).toBe('"-12.5"');
  });
});
