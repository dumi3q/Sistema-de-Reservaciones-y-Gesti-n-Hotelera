import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { validMoney, validPhotoUrl } from '../../../../ContratosFrontend/inventario.models';
import { AuthSessionService } from '../core/auth/auth-session.service';
import { InventarioApiService } from '../core/inventario/inventario-api.service';
import { InventarioStateService } from '../core/inventario/inventario-state.service';
import { AdministrarTarifas } from './administrar-tarifas';

/** Verifica que los formularios respetan capacidades y contratos de temporadas y días semanales. */
describe('Tipos y tarifas reales', () => {
  const api = { types: vi.fn(), rules: vi.fn(), saveType: vi.fn(), saveRule: vi.fn() };
  beforeEach(() => {
    Object.values(api).forEach((fn) => fn.mockReset());
    api.types.mockResolvedValue([]);
    api.rules.mockResolvedValue([]);
    api.saveRule.mockResolvedValue({ id: 70 });
    api.saveType.mockResolvedValue({ id: 80 });
    TestBed.configureTestingModule({
      providers: [
        InventarioStateService,
        { provide: AuthSessionService, useValue: { profile: signal({ id: 1 }), can: () => true } },
        { provide: InventarioApiService, useValue: api },
      ],
    });
  });
  async function page() {
    const page = TestBed.runInInjectionContext(() => new AdministrarTarifas());
    await page.load();
    return page;
  }
  it('envía fechas inclusivas y limpia el día semanal en una temporada', async () => {
    const p = await page();
    p.rule.setValue({
      nombre: 'Temporada',
      tipoHabitacionId: 41,
      tipo: 1,
      fechaInicio: '2027-01-01',
      fechaFin: '2027-01-01',
      diaSemana: 7,
      tipoAjuste: 1,
      valor: 15.5,
      prioridad: 10,
    });
    await p.saveRule();
    expect(api.saveRule).toHaveBeenCalledExactlyOnceWith(
      {
        nombre: 'Temporada',
        tipoHabitacionId: 41,
        tipo: 1,
        fechaInicio: '2027-01-01',
        fechaFin: '2027-01-01',
        diaSemana: null,
        tipoAjuste: 1,
        valor: 15.5,
        prioridad: 10,
      },
      undefined,
    );
    expect(p.ruleId()).toBe(70);
  });
  it('envía el día ISO y omite fechas al guardar un ajuste fijo semanal', async () => {
    const p = await page();
    p.rule.setValue({
      nombre: 'Sábado',
      tipoHabitacionId: 0,
      tipo: 2,
      fechaInicio: '2027-01-01',
      fechaFin: '2027-01-02',
      diaSemana: 6,
      tipoAjuste: 2,
      valor: -12.35,
      prioridad: 2,
    });
    await p.saveRule();
    expect(api.saveRule).toHaveBeenCalledExactlyOnceWith(
      {
        nombre: 'Sábado',
        tipoHabitacionId: null,
        tipo: 2,
        fechaInicio: null,
        fechaFin: null,
        diaSemana: 6,
        tipoAjuste: 2,
        valor: -12.35,
        prioridad: 2,
      },
      undefined,
    );
  });
  it('rechaza capacidades incompatibles e importes con fracciones de centavo', async () => {
    const p = await page();
    p.form.setValue({
      nombre: 'Suite',
      descripcion: 'Habitación de prueba',
      capacidadAdultos: 2,
      capacidadNinos: 0,
      capacidadMaxima: 3,
      ocupacionBase: 2,
      precioBasePorNoche: 100,
      precioPersonaAdicional: 10,
    });
    await p.saveType();
    expect(api.saveType).not.toHaveBeenCalled();
    p.form.patchValue({ capacidadMaxima: 2, precioBasePorNoche: 100.001 });
    await p.saveType();
    expect(api.saveType).not.toHaveBeenCalled();
  });
  it('conserva el ID creado aunque falle la recarga para no repetir el alta', async () => {
    const p = await page();
    p.form.setValue({
      nombre: 'Suite',
      descripcion: 'Habitación de prueba',
      capacidadAdultos: 2,
      capacidadNinos: 0,
      capacidadMaxima: 2,
      ocupacionBase: 2,
      precioBasePorNoche: 100,
      precioPersonaAdicional: 10,
    });
    api.types.mockRejectedValue({ status: 503 });
    await p.saveType();
    await p.saveType();
    expect(p.typeId()).toBe(80);
    expect(api.saveType).toHaveBeenCalledTimes(1);
  });
  it('solo permite importes finitos y enlaces de imagen HTTPS o locales seguros', () => {
    expect(validMoney(12.35)).toBe(true);
    expect(validMoney(12.345)).toBe(false);
    expect(validMoney(Number.NaN)).toBe(false);
    expect(validPhotoUrl('https://example.invalid/hotel.jpg')).toBe(true);
    expect(validPhotoUrl('/imagenes/hotel.jpg')).toBe(true);
    for (const url of [
      'javascript:alert(1)',
      '//example.invalid/a.jpg',
      '/\\example.invalid/a',
      'https://user:pass@example.invalid/a',
      'data:image/svg+xml,foo',
    ])
      expect(validPhotoUrl(url)).toBe(false);
  });
});
