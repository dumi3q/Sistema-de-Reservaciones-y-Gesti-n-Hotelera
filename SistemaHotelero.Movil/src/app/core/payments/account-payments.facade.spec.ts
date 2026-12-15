import { TestBed } from '@angular/core/testing';

import type { CashAccount } from '../../../../../ContratosFrontend/pagos.models';
import { accountAmountDue } from '../../../../../ContratosFrontend/pagos.models';
import { HospedajeApiService } from '../hospedaje/hospedaje-api.service';

import { AccountPaymentsFacade } from './account-payments.facade';
import { PaymentsApiService } from './payments-api.service';

describe('Pagos de la cuenta propia', () => {
  const hotel = { get: vi.fn(), confirm: vi.fn() };
  const api = { balance: vi.fn(), payments: vi.fn(), invoices: vi.fn(), receipt: vi.fn() };
  beforeEach(() => {
    for (const method of [...Object.values(hotel), ...Object.values(api)]) method.mockReset();
    hotel.get.mockResolvedValue({ id: 6, cuentaId: 10, total: 130, anticipoRequerido: 45.77 });
    api.balance.mockResolvedValue({ cuentaId: 10, saldo: -20, pagosNetos: 20, totalCargos: 0 });
    api.payments.mockResolvedValue([]);
    api.invoices.mockResolvedValue([]);
    TestBed.configureTestingModule({
      providers: [
        AccountPaymentsFacade,
        { provide: HospedajeApiService, useValue: hotel },
        { provide: PaymentsApiService, useValue: api },
      ],
    });
  });

  it('distingue anticipo, saldo a favor y presupuesto pendiente antes del check-in', async () => {
    const state = TestBed.inject(AccountPaymentsFacade);
    await state.load(6);
    expect(state.depositDue()).toBe(25.77);
    expect(state.estimatedRemaining()).toBe(110);
    expect(state.balance()?.saldo).toBe(-20);
  });

  it('retira los datos personales si una consulta nueva no está autorizada', async () => {
    const state = TestBed.inject(AccountPaymentsFacade);
    await state.load(6);
    hotel.get.mockRejectedValueOnce({ status: 403 });
    await state.load(999);
    expect(state.booking()).toBeNull();
    expect(state.payments()).toEqual([]);
    expect(state.error()).toContain('permiso');
  });

  it('descarta un comprobante que llega después de cambiar de cuenta', async () => {
    const state = TestBed.inject(AccountPaymentsFacade);
    await state.load(6);
    let deliver!: (value: unknown) => void;
    api.receipt.mockReturnValue(
      new Promise((resolve) => {
        deliver = resolve;
      }),
    );
    const pending = state.showReceipt(1);
    state.clear();
    deliver({ numero: 'PAGO-00000001' });
    await pending;
    expect(state.receipt()).toBeNull();
    expect(state.booking()).toBeNull();
  });

  it('no permite registrar presupuesto como saldo si todavía no se generaron cargos', () => {
    const account = {
      reservaEstado: 1,
      anticipoRequerido: 45.77,
      totalCargos: 0,
      totalPagos: 20,
      totalReversos: 0,
    } as CashAccount;
    expect(accountAmountDue(account)).toBe(25.77);
    expect(accountAmountDue({ ...account, reservaEstado: 2 })).toBe(0);
    expect(accountAmountDue({ ...account, reservaEstado: 3, totalCargos: 130 })).toBe(110);
    expect(accountAmountDue({ ...account, reservaEstado: 5 })).toBe(0);
  });
});
