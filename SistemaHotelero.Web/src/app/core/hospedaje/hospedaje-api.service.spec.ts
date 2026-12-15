import { TestBed } from '@angular/core/testing';
import { ApiClientService } from '../api/api-client.service';
import { AuthSessionService } from '../auth/auth-session.service';
import { HospedajeApiService } from './hospedaje-api.service';

describe('Contrato de hospedaje', () => {
  let service: HospedajeApiService;
  const api = { request: vi.fn() };
  const profile = vi.fn();
  beforeEach(() => {
    api.request.mockReset();
    profile.mockReturnValue({ clienteId: 17 });
    TestBed.configureTestingModule({
      providers: [
        { provide: ApiClientService, useValue: api },
        { provide: AuthSessionService, useValue: { profile } },
      ],
    });
    service = TestBed.inject(HospedajeApiService);
  });

  it('vincula la solicitud al cliente autenticado y conserva adultos y niños', () => {
    const request = service.request(
      93,
      { start: '2027-02-10', end: '2027-02-12', guests: 2, children: 1 },
      ' Cerca del ascensor ',
    );
    expect(request).toEqual({
      clienteId: 17,
      fechaInicio: '2027-02-10',
      fechaFin: '2027-02-12',
      observaciones: 'Cerca del ascensor',
      habitaciones: [{ habitacionId: 93, adultos: 2, ninos: 1 }],
    });
    profile.mockReturnValue(null);
    expect(() =>
      service.request(93, { start: '2027-02-10', end: '2027-02-12', guests: 1 }),
    ).toThrow('huésped');
  });

  it('consulta fechas y capacidad en la API sin usar disponibilidad local', async () => {
    api.request.mockResolvedValue([]);
    await service.search({ start: '2027-02-10', end: '2027-02-12', guests: 2, children: 1 });
    expect(api.request).toHaveBeenCalledWith(
      'GET',
      'Disponibilidad/Buscar?fechaInicio=2027-02-10&fechaFin=2027-02-12&adultos=2&ninos=1',
    );
  });

  it('crear una reserva no invoca confirmación ni registra un pago', async () => {
    const request = service.request(93, { start: '2027-02-10', end: '2027-02-12', guests: 1 });
    api.request.mockResolvedValue({ id: 4, estado: 1 });
    await service.create(request);
    expect(api.request).toHaveBeenCalledExactlyOnceWith('POST', 'Reservacion/Crear', request);
  });
});
