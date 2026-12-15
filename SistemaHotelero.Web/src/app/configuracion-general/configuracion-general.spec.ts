import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { settingError } from '../../../../ContratosFrontend/administracion.models';
import { AuthSessionService } from '../core/auth/auth-session.service';
import { AdminOperationStateService } from '../core/administracion/admin-operation-state.service';
import { AdministracionApiService } from '../core/administracion/administracion-api.service';
import { ConfiguracionGeneral } from './configuracion-general';

describe('Configuración operativa real', () => {
  const api = { settings: vi.fn(), taxes: vi.fn(), saveSettings: vi.fn() };
  beforeEach(() => {
    Object.values(api).forEach((fn) => fn.mockReset());
    api.settings.mockResolvedValue([
      { clave: 'AnticipoTipo', valor: 'Porcentaje', editable: true },
      { clave: 'AnticipoValor', valor: '30', editable: true },
      { clave: 'Moneda', valor: 'USD', editable: false },
    ]);
    api.taxes.mockResolvedValue([]);
    api.saveSettings.mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [
        AdminOperationStateService,
        {
          provide: AuthSessionService,
          useValue: { profile: signal({ id: 1 }), administrator: () => true },
        },
        { provide: AdministracionApiService, useValue: api },
      ],
    });
  });
  async function page() {
    const p = TestBed.runInInjectionContext(() => new ConfiguracionGeneral());
    await p.load();
    return p;
  }
  it('manda solo diferencias editables con sus valores anteriores en una sola operación', async () => {
    const p = await page();
    p.change('AnticipoTipo', 'PrimeraNoche');
    p.change('AnticipoValor', '50');
    p.change('Moneda', 'CRC');
    await p.save();
    expect(api.saveSettings).toHaveBeenCalledExactlyOnceWith([
      { clave: 'AnticipoTipo', valor: 'PrimeraNoche', valorEsperado: 'Porcentaje' },
      { clave: 'AnticipoValor', valor: '50', valorEsperado: '30' },
    ]);
  });
  it('descartar recupera datos del servidor, no valores fijos de demostración', async () => {
    const p = await page();
    p.change('AnticipoValor', '70');
    p.reset();
    expect(p.draft()['AnticipoValor']).toBe('30');
    expect(api.saveSettings).not.toHaveBeenCalled();
  });
  it('rechaza horas inválidas, montos imprecisos, prefijos extraños y porcentajes fuera de rango', () => {
    expect(settingError('HoraCheckOut', '25:00')).toBeTruthy();
    expect(settingError('RecargoLateCheckOutPorHora', '10.001')).toBeTruthy();
    expect(settingError('PrefijoReserva', 'HOT/')).toBeTruthy();
    expect(settingError('AnticipoValor', '101')).toBeTruthy();
    expect(settingError('HorasExpiracionPendiente', '0')).toBeTruthy();
    expect(settingError('AnticipoTipo', 'PrimeraNoche')).toBeNull();
  });
});
