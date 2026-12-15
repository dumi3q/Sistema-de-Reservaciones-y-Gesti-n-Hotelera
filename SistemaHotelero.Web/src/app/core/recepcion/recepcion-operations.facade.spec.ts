import { TestBed } from '@angular/core/testing';
import type { HotelBooking } from '../../../../../ContratosFrontend/hospedaje.models';
import { RecepcionApiService } from './recepcion-api.service';
import { RecepcionOperationsFacade } from './recepcion-operations.facade';

describe('Operaciones de recepción', () => {
  const booking = { id: 9001, codigo: 'RES-PRUEBA', estado: 2 } as HotelBooking;
  const api = {
    bookings: vi.fn(),
    stays: vi.fn(),
    checkIn: vi.fn(),
    checkOut: vi.fn(),
    confirm: vi.fn(),
    cancel: vi.fn(),
  };
  beforeEach(() => {
    Object.values(api).forEach((method) => method.mockReset());
    api.bookings.mockResolvedValue([{ ...booking, estado: 3 }]);
    api.stays.mockResolvedValue([]);
    TestBed.configureTestingModule({
      providers: [RecepcionOperationsFacade, { provide: RecepcionApiService, useValue: api }],
    });
  });

  it('no registra al preparar y conserva los accesos únicamente hasta cerrar el aviso', async () => {
    const ops = TestBed.inject(RecepcionOperationsFacade);
    api.checkIn.mockResolvedValue({
      reservacionId: booking.id,
      codigo: booking.codigo,
      accesos: [
        {
          estadiaId: 1,
          habitacion: 'A-101',
          codigoAcceso: '000000',
          expiraUtc: '2027-01-01T12:00:00Z',
        },
      ],
    });
    ops.prepare('checkIn', booking);
    expect(api.checkIn).not.toHaveBeenCalled();
    await ops.perform();
    expect(api.checkIn).toHaveBeenCalledExactlyOnceWith(9001);
    expect(ops.pending()).toBeNull();
    expect(ops.access()?.accesos).toHaveLength(1);
    ops.prepare('checkOut', booking);
    expect(ops.pending()).toBeNull();
    ops.dismissAccess();
    expect(ops.access()).toBeNull();
  });

  it('mantiene el check-out sin registrar cuando el servidor informa saldo pendiente', async () => {
    const ops = TestBed.inject(RecepcionOperationsFacade);
    api.checkOut.mockRejectedValue({
      status: 409,
      error: { mensaje: 'Saldo pendiente: registra el pago antes de salir.' },
    });
    ops.prepare('checkOut', { ...booking, estado: 3 });
    await ops.perform();
    expect(ops.error()).toContain('Saldo pendiente');
    expect(ops.pending()?.kind).toBe('checkOut');
    expect(api.bookings).not.toHaveBeenCalled();
  });

  it('conserva el éxito y los códigos si falla el refresco posterior', async () => {
    const ops = TestBed.inject(RecepcionOperationsFacade);
    api.checkIn.mockResolvedValue({ reservacionId: 9001, codigo: 'RES-PRUEBA', accesos: [] });
    api.bookings.mockRejectedValue({ status: 0 });
    ops.prepare('checkIn', booking);
    await ops.perform();
    expect(ops.message()).toContain('Check-in registrado');
    expect(ops.access()).not.toBeNull();
    expect(ops.pending()).toBeNull();
    expect(api.checkIn).toHaveBeenCalledTimes(1);
  });

  it('impide repetir a ciegas una operación cuya respuesta se perdió', async () => {
    const ops = TestBed.inject(RecepcionOperationsFacade);
    api.checkIn.mockRejectedValue({ status: 0 });
    ops.prepare('checkIn', booking);
    await ops.perform();
    ops.prepare('checkIn', booking);
    await ops.perform();
    expect(api.checkIn).toHaveBeenCalledTimes(1);
    expect(ops.uncertain()).toBe(true);
    await ops.load();
    expect(ops.uncertain()).toBe(false);
  });

  it('exige motivo de cancelación antes de enviar cambios al servidor', async () => {
    const ops = TestBed.inject(RecepcionOperationsFacade);
    ops.prepare('cancel', booking);
    await ops.perform(' ');
    expect(api.cancel).not.toHaveBeenCalled();
    expect(ops.error()).toContain('motivo');
  });
});
