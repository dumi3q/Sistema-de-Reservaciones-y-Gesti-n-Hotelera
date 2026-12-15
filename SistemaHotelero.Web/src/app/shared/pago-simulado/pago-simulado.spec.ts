import { TestBed } from '@angular/core/testing';
import { ApiFailure } from '../../../../../ContratosFrontend/api-error';
import { cardBrand, testCardAlias } from '../../../../../ContratosFrontend/pago-simulado.models';
import { ApiClientService } from '../../core/api/api-client.service';
import { PagoSimuladoComponent } from './pago-simulado';

describe('Pago académico seguro', () => {
  const request = vi.fn();
  beforeEach(() => {
    request.mockReset();
    TestBed.configureTestingModule({
      providers: [{ provide: ApiClientService, useValue: { request } }],
    });
  });

  it('detecta marcas y rechaza cualquier número ajeno al catálogo ficticio', () => {
    expect(cardBrand('4242 4242')).toBe('Visa');
    expect(cardBrand('5555')).toBe('Mastercard');
    expect(cardBrand('3782')).toBe('American Express');
    expect(() => testCardAlias('4111111111111111', '12/99', '123', 'Prueba')).toThrow(
      'No ingresés una tarjeta real',
    );
  });

  it('conserva la clave tras perder la respuesta y nunca transmite PAN, CVV o titular', async () => {
    const view = TestBed.runInInjectionContext(() => new PagoSimuladoComponent());
    // Sustituye solo las entradas del componente; el comportamiento HTTP sigue siendo el real del formulario.
    Object.defineProperty(view, 'bookingId', { value: () => 73 });
    view.enabled.set(true);
    view.useCard(0);
    request.mockRejectedValueOnce(new ApiFailure(0, 'Sin conexión'));
    await view.pay();
    const original = request.mock.calls[0][2];
    expect(original.reservacionId).toBe(73);
    expect(original.tarjetaPrueba).toBe('visa-aprobada');
    expect(Object.keys(original).sort()).toEqual([
      'alcance',
      'claveIdempotencia',
      'reservacionId',
      'tarjetaPrueba',
    ]);
    expect(view.number()).toBe('');
    expect(view.cvv).toBe('');
    expect(view.uncertain()).toBe(true);
    request.mockResolvedValueOnce({ estadoReserva: 2, simulado: true });
    await view.pay();
    expect(request.mock.calls[1][2]).toEqual(original);
    expect(view.uncertain()).toBe(false);
  });

  it('permite otra tarjeta después de un rechazo definitivo sin duplicar una operación desconocida', async () => {
    const view = TestBed.runInInjectionContext(() => new PagoSimuladoComponent());
    Object.defineProperty(view, 'bookingId', { value: () => 73 });
    view.enabled.set(true);
    view.useCard(3);
    request.mockRejectedValueOnce(new ApiFailure(402, 'Pago rechazado'));
    await view.pay();
    const first = request.mock.calls[0][2];
    expect(view.uncertain()).toBe(false);
    view.useCard(1);
    request.mockResolvedValueOnce({ estadoReserva: 2, simulado: true });
    await view.pay();
    expect(request.mock.calls[1][2].claveIdempotencia).not.toBe(first.claveIdempotencia);
  });
});
