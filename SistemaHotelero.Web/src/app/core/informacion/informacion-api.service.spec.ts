import { TestBed } from '@angular/core/testing';
import { ApiClientService } from '../api/api-client.service';
import { InformacionApiService } from './informacion-api.service';

/** Protege la diferencia de contratos: hospedaje es exclusivo y finanzas/auditoría incluyen el último día. */
describe('Períodos de información', () => {
  const api = { request: vi.fn().mockResolvedValue({}) };
  beforeEach(() => {
    api.request.mockClear();
    TestBed.configureTestingModule({ providers: [{ provide: ApiClientService, useValue: api }] });
  });
  it('conserva el fin exclusivo en hospedaje y lo transforma en fin incluido para caja', async () => {
    const service = TestBed.inject(InformacionApiService);
    await service.occupancy({ desde: '2026-12-13', hasta: '2026-12-14', edificioId: 91 });
    expect(api.request).toHaveBeenLastCalledWith(
      'GET',
      'Reporte/Ocupacion?desde=2026-12-13&hasta=2026-12-14&edificioId=91',
    );
    await service.financial({ desde: '2026-12-13', hasta: '2026-12-14' });
    expect(api.request).toHaveBeenLastCalledWith(
      'GET',
      'Reportes/Financiero?desde=2026-12-13&hasta=2026-12-13',
    );
  });
  it('codifica búsquedas y mantiene la paginación de auditoría en el servidor', async () => {
    const service = TestBed.inject(InformacionApiService);
    await service.audit(
      {
        desde: '2026-12-13',
        hasta: '2026-12-14',
        buscar: 'A&B',
        entidad: 'Usuario',
        accion: '',
        resultado: '1',
      },
      2,
    );
    const query = new URLSearchParams(api.request.mock.calls[0][1].split('?')[1]);
    expect(query.get('buscar')).toBe('A&B');
    expect(query.get('hasta')).toBe('2026-12-13');
    expect(query.get('pagina')).toBe('2');
  });
});
