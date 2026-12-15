import { hotelDay } from '../../../../ContratosFrontend/hospedaje.models';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RecepcionApiService } from '../core/recepcion/recepcion-api.service';
import { HospedajeApiService } from '../core/hospedaje/hospedaje-api.service';
import { EditarReserva } from './editar-reserva';

describe('Formulario de reserva administrativa', () => {
  const api = { quote: vi.fn(), create: vi.fn(), update: vi.fn() };
  beforeEach(() => {
    Object.values(api).forEach((method) => method.mockReset());
    TestBed.configureTestingModule({
      imports: [EditarReserva],
      providers: [
        provideRouter([]),
        { provide: RecepcionApiService, useValue: api },
        { provide: HospedajeApiService, useValue: {} },
      ],
    });
  });

  it('conserva acompañantes y cliente al construir la modificación', () => {
    const page = TestBed.createComponent(EditarReserva).componentInstance;
    page.draft = {
      clienteId: 42,
      fechaInicio: hotelDay(1),
      fechaFin: hotelDay(3),
      observaciones: ' Prueba ',
      habitaciones: [
        {
          habitacionId: 12,
          adultos: 2,
          ninos: 0,
          huespedes: [
            {
              nombres: 'Nombre de prueba',
              apellidos: 'Apellido de prueba',
              tipoDocumentoId: null,
              numeroDocumento: null,
              fechaNacimiento: null,
              esTitular: true,
            },
          ],
        },
      ],
    };
    const body = page.request();
    expect(body.clienteId).toBe(42);
    expect(body.observaciones).toBe('Prueba');
    expect(body.habitaciones[0].huespedes?.[0].nombres).toBe('Nombre de prueba');
  });

  it('no guarda si la selección cambió después de cotizar', async () => {
    const page = TestBed.createComponent(EditarReserva).componentInstance;
    page.draft = {
      clienteId: 42,
      fechaInicio: hotelDay(1),
      fechaFin: hotelDay(3),
      observaciones: null,
      habitaciones: [{ habitacionId: 12, adultos: 1, ninos: 0 }],
    };
    api.quote.mockResolvedValue({ total: 100, anticipoRequerido: 50, habitaciones: [] });
    await page.calculate();
    page.draft.habitaciones[0].adultos = 2;
    await page.save();
    expect(api.create).not.toHaveBeenCalled();
    expect(api.update).not.toHaveBeenCalled();
    expect(page.error()).toContain('cotización');
  });

  it('quita solo la habitación indicada y evita duplicar una selección', () => {
    const page = TestBed.createComponent(EditarReserva).componentInstance;
    page.draft.habitaciones = [
      { habitacionId: 1, adultos: 1, ninos: 0 },
      { habitacionId: 2, adultos: 2, ninos: 1 },
    ];
    page.roomId = 1;
    page.addRoom();
    expect(page.draft.habitaciones).toHaveLength(2);
    page.removeRoom(1);
    expect(page.draft.habitaciones).toEqual([{ habitacionId: 2, adultos: 2, ninos: 1 }]);
  });
});
