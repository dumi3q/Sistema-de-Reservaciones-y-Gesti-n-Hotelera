import { computed, inject, Injectable, signal } from '@angular/core';
import { apiFailure } from '../../../../../ContratosFrontend/api-error';
import type { HotelBooking } from '../../../../../ContratosFrontend/hospedaje.models';
import type {
  AccountBalance,
  InvoiceSummary,
  PaymentEntry,
  PaymentReceipt,
} from '../../../../../ContratosFrontend/pagos.models';
import { HospedajeApiService } from '../hospedaje/hospedaje-api.service';
import { PaymentsApiService } from './payments-api.service';

/** Estado de una sola pantalla de pagos; cada componente recibe su instancia para separar cuentas. */
@Injectable()
export class AccountPaymentsFacade {
  private readonly hotel = inject(HospedajeApiService);
  private readonly api = inject(PaymentsApiService);
  private generation = 0;
  readonly booking = signal<HotelBooking | null>(null);
  readonly balance = signal<AccountBalance | null>(null);
  readonly payments = signal<PaymentEntry[]>([]);
  readonly invoices = signal<InvoiceSummary[]>([]);
  readonly receipt = signal<PaymentReceipt | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly page = signal(1);
  readonly receiptLoading = signal(false);
  readonly confirming = signal(false);
  readonly depositDue = computed(() =>
    Math.max(
      0,
      Math.round(
        ((this.booking()?.anticipoRequerido ?? 0) - (this.balance()?.pagosNetos ?? 0)) * 100,
      ) / 100,
    ),
  );
  readonly estimatedRemaining = computed(() =>
    Math.max(
      0,
      Math.round(((this.booking()?.total ?? 0) - (this.balance()?.pagosNetos ?? 0)) * 100) / 100,
    ),
  );

  /** Invalida respuestas pendientes y retira los datos al cambiar de cuenta. */
  clear(): void {
    ++this.generation;
    this.booking.set(null);
    this.balance.set(null);
    this.payments.set([]);
    this.invoices.set([]);
    this.receipt.set(null);
    this.error.set('');
    this.loading.set(false);
    this.receiptLoading.set(false);
    this.page.set(1);
  }

  /** Recupera la reserva y sus movimientos; una respuesta anterior no puede reemplazar otra cuenta. */
  async load(id: number): Promise<void> {
    const generation = ++this.generation;
    this.loading.set(true);
    this.error.set('');
    this.booking.set(null);
    this.balance.set(null);
    this.payments.set([]);
    this.invoices.set([]);
    this.receipt.set(null);
    this.page.set(1);
    try {
      if (!Number.isInteger(id) || id < 1) {
        this.error.set('Selecciona una reserva para consultar sus pagos.');
        return;
      }
      const booking = await this.hotel.get(id);
      if (!booking.cuentaId) {
        this.error.set('La reserva todavía no tiene cuenta de hospedaje.');
        return;
      }
      const [balance, payments, invoices] = await Promise.all([
        this.api.balance(booking.cuentaId),
        this.api.payments(booking.cuentaId),
        this.api.invoices(booking.cuentaId),
      ]);
      if (generation !== this.generation) return;
      this.booking.set(booking);
      this.balance.set(balance);
      this.payments.set(payments);
      this.invoices.set(invoices);
    } catch (error) {
      if (generation === this.generation) this.error.set(apiFailure(error).message);
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }

  /** Permite confirmar cuando no se exige anticipo o el importe ya estaba acreditado. */
  async confirmCovered(): Promise<void> {
    const booking = this.booking(),
      generation = this.generation;
    if (!booking || this.confirming() || this.loading()) return;
    this.confirming.set(true);
    this.error.set('');
    try {
      await this.hotel.confirm(booking.id);
      if (generation === this.generation) await this.load(booking.id);
    } catch (error) {
      if (generation === this.generation) this.error.set(apiFailure(error).message);
    } finally {
      this.confirming.set(false);
    }
  }

  /** Cambia la página del historial sin modificar movimientos. */
  async historyPage(page: number): Promise<void> {
    const booking = this.booking(),
      generation = this.generation;
    if (!booking?.cuentaId || page < 1 || this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    try {
      const payments = await this.api.payments(booking.cuentaId, page);
      if (generation === this.generation) {
        this.payments.set(payments);
        this.page.set(page);
      }
    } catch (error) {
      if (generation === this.generation) this.error.set(apiFailure(error).message);
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }

  /** Recupera el comprobante solicitado sin exponer recibos de una cuenta anterior. */
  async showReceipt(id: number): Promise<void> {
    const accountId = this.booking()?.cuentaId,
      generation = this.generation;
    if (!accountId || this.receiptLoading()) return;
    this.receiptLoading.set(true);
    this.error.set('');
    this.receipt.set(null);
    try {
      const receipt = await this.api.receipt(accountId, id);
      if (generation === this.generation) this.receipt.set(receipt);
    } catch (error) {
      if (generation === this.generation) this.error.set(apiFailure(error).message);
    } finally {
      this.receiptLoading.set(false);
    }
  }
}
