import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { CashAccount } from '../../../../ContratosFrontend/pagos.models';
import { AuthSessionService } from '../core/auth/auth-session.service';
import { PaymentsApiService } from '../core/payments/payments-api.service';
import { Caja } from './caja';

describe('Registro de pagos desde caja', () => {
  const api = { register: vi.fn(), cashDesk: vi.fn(), payments: vi.fn(), receipt: vi.fn() };
  const account = {
    id: 10,
    reservaEstado: 1,
    anticipoRequerido: 50,
    totalCargos: 0,
    totalPagos: 0,
    totalReversos: 0,
  } as CashAccount;
  beforeEach(() => {
    Object.values(api).forEach((method) => method.mockReset());
    TestBed.configureTestingModule({
      imports: [Caja],
      providers: [
        provideRouter([]),
        { provide: AuthSessionService, useValue: { administrator: () => true } },
        { provide: PaymentsApiService, useValue: api },
      ],
    });
  });

  it('reutiliza la misma clave al perder la respuesta del registro', async () => {
    const page = TestBed.createComponent(Caja).componentInstance;
    page.selected.set(account);
    page.amount = 25.77;
    api.register.mockRejectedValue({ status: 0 });
    await page.pay();
    await page.pay();
    expect(api.register).toHaveBeenCalledTimes(2);
    expect(api.register.mock.calls[0][1]).toEqual(api.register.mock.calls[1][1]);
    expect(api.register.mock.calls[0][1].claveIdempotencia).toBeTruthy();
  });

  it('impide cambiar el importe de una operación incierta antes de conciliarla', async () => {
    const page = TestBed.createComponent(Caja).componentInstance;
    page.selected.set(account);
    page.amount = 20;
    api.register.mockRejectedValue({ status: 0 });
    await page.pay();
    page.amount = 30;
    await page.pay();
    expect(api.register).toHaveBeenCalledTimes(1);
    expect(page.error()).toContain('sin respuesta definitiva');
  });

  it('no transmite números completos ni códigos de seguridad de tarjeta', async () => {
    const page = TestBed.createComponent(Caja).componentInstance;
    page.selected.set(account);
    page.amount = 20;
    page.method = 2;
    page.reference = 'TERMINAL-LOCAL';
    page.lastFour = '4242';
    api.register.mockRejectedValue({ status: 400, error: { mensaje: 'Error controlado' } });
    await page.pay();
    expect(Object.keys(api.register.mock.calls[0][1]).sort()).toEqual(
      ['monto', 'metodoPago', 'referencia', 'ultimosCuatro', 'claveIdempotencia'].sort(),
    );
  });
});
