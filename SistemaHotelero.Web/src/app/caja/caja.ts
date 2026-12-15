import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { apiFailure } from '../../../../ContratosFrontend/api-error';
import { accountAmountDue, paymentMethod } from '../../../../ContratosFrontend/pagos.models';
import type {
  CashAccount,
  CashDesk,
  PaymentEntry,
  PaymentReceipt,
  PaymentRequest,
} from '../../../../ContratosFrontend/pagos.models';
import { AuthSessionService } from '../core/auth/auth-session.service';
import { PaymentsApiService } from '../core/payments/payments-api.service';
import { Skeleton } from '../shared/skeleton/skeleton';

/** Gestiona pagos recibidos y comprobantes reales; el servidor confirma el anticipo en la misma transacción. */
@Component({
  selector: 'app-caja',
  imports: [CurrencyPipe, DatePipe, FormsModule, RouterLink, Skeleton],
  templateUrl: './caja.html',
  styleUrls: ['../shared/explorer.css', '../shared/recepcion.css', './caja-real.css'],
})
export class Caja {
  readonly auth = inject(AuthSessionService);
  private readonly api = inject(PaymentsApiService);
  private readonly requested = Number(inject(ActivatedRoute).snapshot.queryParamMap.get('cuenta'));
  readonly data = signal<CashDesk | null>(null);
  readonly selected = signal<CashAccount | null>(null);
  readonly history = signal<PaymentEntry[]>([]);
  readonly receipt = signal<PaymentReceipt | null>(null);
  readonly loading = signal(true);
  readonly detailLoading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly query = signal('');
  readonly tab = signal<'cuentas' | 'comprobantes'>('cuentas');
  readonly methodLabel = paymentMethod;
  readonly due = accountAmountDue;
  /** Oculta reservas canceladas y conciliadas; sus comprobantes siguen disponibles en el archivo. */
  readonly filtered = computed(() =>
    (this.data()?.cuentas ?? [])
      .filter(
        (c) => !(c.reservaEstado === 5 && c.totalCargos === 0 && c.totalPagos === c.totalReversos),
      )
      .filter((c) =>
        (c.huesped + ' ' + c.id + ' ' + (c.reservaCodigo ?? ''))
          .toLocaleLowerCase()
          .includes(this.query().trim().toLocaleLowerCase()),
      ),
  );
  amount = 0;
  method = 1;
  reference = '';
  lastFour = '';
  stayId = 0;
  private detailGeneration = 0;
  private attempt: { accountId: number; fingerprint: string; request: PaymentRequest } | null =
    null;

  /** Carga caja únicamente para la identidad administrativa admitida por la API. */
  async ngOnInit(): Promise<void> {
    await this.load();
  }

  /** Refresca cuentas; conserva la seleccionada después de registrar un pago. */
  async load(): Promise<boolean> {
    this.loading.set(true);
    this.error.set('');
    try {
      const selectedId = this.selected()?.id || this.requested;
      const data = await this.api.cashDesk();
      this.data.set(data);
      const account = data.cuentas.find((c) => c.id === selectedId) ?? this.filtered()[0];
      if (account) await this.select(account);
      else this.selected.set(null);
      return !this.error();
    } catch (error) {
      this.error.set(apiFailure(error).message);
      return false;
    } finally {
      this.loading.set(false);
    }
  }

  /** Abre el historial y sugiere el anticipo o saldo exigible, sin atribuir un pago al huésped equivocado. */
  async select(account: CashAccount): Promise<void> {
    if (this.busy()) return;
    if (this.attempt && this.attempt.accountId !== account.id) {
      this.error.set('Primero revisa o reintenta el registro pendiente de la cuenta actual.');
      return;
    }
    const generation = ++this.detailGeneration;
    this.selected.set(account);
    this.receipt.set(null);
    this.history.set([]);
    this.detailLoading.set(true);
    this.amount = this.due(account);
    this.reference = '';
    this.lastFour = '';
    this.stayId = 0;
    try {
      const history = await this.api.payments(account.id);
      if (generation === this.detailGeneration) this.history.set(history);
    } catch (error) {
      this.error.set(apiFailure(error).message);
    } finally {
      if (generation === this.detailGeneration) this.detailLoading.set(false);
    }
  }

  /** Valida el registro; los reintentos conservan la clave para evitar duplicar movimientos. */
  async pay(): Promise<void> {
    const account = this.selected();
    if (!account || this.busy()) return;
    const fingerprint = JSON.stringify([
      this.amount,
      this.method,
      this.reference.trim(),
      this.lastFour.trim(),
    ]);
    if (
      this.attempt &&
      (this.attempt.accountId !== account.id || this.attempt.fingerprint !== fingerprint)
    ) {
      this.error.set(
        'Hay un registro sin respuesta definitiva. Reintenta sus mismos datos o consulta el historial antes de iniciar otro.',
      );
      return;
    }
    if (
      !Number.isFinite(this.amount) ||
      this.amount <= 0 ||
      Math.round(this.amount * 100) / 100 !== this.amount ||
      this.amount > this.due(account)
    ) {
      this.error.set('Indica un importe positivo, con hasta dos decimales y dentro del pendiente.');
      return;
    }
    if (
      (this.method !== 1 && !this.reference.trim()) ||
      (this.method === 2 && this.lastFour && !/^\d{4}$/.test(this.lastFour))
    ) {
      this.error.set('Revisa la referencia y los últimos cuatro dígitos.');
      return;
    }
    this.attempt ??= {
      accountId: account.id,
      fingerprint,
      request: {
        monto: this.amount,
        metodoPago: this.method,
        referencia: this.reference.trim() || null,
        ultimosCuatro: this.method === 2 ? this.lastFour.trim() || null : null,
        claveIdempotencia: crypto.randomUUID(),
      },
    };
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      const result = await this.api.register(account.id, this.attempt.request);
      this.attempt = null;
      this.message.set(
        'Pago registrado. El anticipo completo confirma la reserva automáticamente.',
      );
      this.busy.set(false);
      if (!(await this.load())) this.selected.set(null);
      this.receipt.set(await this.api.receipt(account.id, result.pagoId));
    } catch (error) {
      const failure = apiFailure(error);
      if (failure.status >= 400 && failure.status < 500 && failure.status !== 408)
        this.attempt = null;
      this.error.set(failure.message);
    } finally {
      this.busy.set(false);
    }
  }

  /** Permite conciliar un registro cuya respuesta se perdió antes de abrir una operación nueva. */
  async reconcile(): Promise<void> {
    if (!(await this.load())) return;
    this.attempt = null;
    this.message.set(
      'Historial actualizado. Verifica importe y referencia antes de registrar otro pago.',
    );
  }

  /** Consulta un comprobante; no crea facturas ni altera el movimiento. */
  async showReceipt(paymentId: number): Promise<void> {
    const account = this.selected(),
      generation = this.detailGeneration;
    if (!account) return;
    try {
      const receipt = await this.api.receipt(account.id, paymentId);
      if (generation === this.detailGeneration) this.receipt.set(receipt);
    } catch (error) {
      this.error.set(apiFailure(error).message);
    }
  }

  /** Abre un comprobante de los movimientos recientes, incluso si la cuenta ya se cerró. */
  async archivedReceipt(accountId: number, paymentId: number): Promise<void> {
    this.error.set('');
    this.receipt.set(null);
    try {
      this.receipt.set(await this.api.receipt(accountId, paymentId));
    } catch (error) {
      this.error.set(apiFailure(error).message);
    }
  }

  /** Solicita emisión; el backend comprueba saldo, datos fiscales y cierre de la estadía. */
  async issue(): Promise<void> {
    const account = this.selected();
    if (!account || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const invoice = await this.api.issue(account.id);
      this.message.set('Factura emitida: ' + invoice.numero);
      this.busy.set(false);
      await this.load();
    } catch (error) {
      this.error.set(apiFailure(error).message);
    } finally {
      this.busy.set(false);
    }
  }

  /** Envía el traslado a una estadía seleccionada del mismo cliente. */
  async transfer(): Promise<void> {
    const account = this.selected();
    if (!account || !this.stayId || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await this.api.transfer(account.id, Number(this.stayId));
      this.message.set('Consumo trasladado a la estadía.');
      this.busy.set(false);
      await this.load();
    } catch (error) {
      this.error.set(apiFailure(error).message);
    } finally {
      this.busy.set(false);
    }
  }

  /** Abre la impresión del comprobante mostrado. */
  print(): void {
    window.print();
  }
}
