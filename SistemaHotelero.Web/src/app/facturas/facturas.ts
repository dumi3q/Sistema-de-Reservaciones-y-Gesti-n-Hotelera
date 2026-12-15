import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import type { HotelInvoice, InvoiceSummary } from '../../../../ContratosFrontend/pagos.models';
import { apiFailure } from '../../../../ContratosFrontend/api-error';
import { PaymentsApiService } from '../core/payments/payments-api.service';
import { Skeleton } from '../shared/skeleton/skeleton';

/** Presenta las facturas reales autorizadas por el servidor y su detalle imprimible. */
@Component({
  selector: 'app-facturas',
  imports: [CurrencyPipe, DatePipe, RouterLink, Skeleton],
  templateUrl: './facturas.html',
  styleUrls: ['../shared/explorer.css', '../shared/recepcion.css', './facturas.css'],
})
export class Facturas {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(PaymentsApiService);
  private readonly params = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });
  readonly staff = this.route.snapshot.data['staff'] === true;
  readonly invoices = signal<InvoiceSummary[]>([]);
  readonly invoice = signal<HotelInvoice | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly page = signal(1);
  private generation = 0;

  /** Reacciona al número de documento incluso cuando el enrutador reutiliza el componente. */
  constructor() {
    effect(() => {
      const id = this.params().get('id');
      void this.load(id);
    });
  }

  /** Obtiene una página de documentos o el detalle sin conservar la factura anterior. */
  async load(id: string | null = this.params().get('id'), page = 1): Promise<void> {
    const generation = ++this.generation;
    this.loading.set(true);
    this.error.set('');
    this.invoice.set(null);
    this.invoices.set([]);
    try {
      if (id) {
        const number = Number(id);
        if (!Number.isInteger(number) || number < 1) {
          this.error.set('El identificador de factura no es válido.');
          return;
        }
        const invoice = await this.api.invoice(number);
        if (generation === this.generation) this.invoice.set(invoice);
      } else {
        const invoices = await this.api.invoices(undefined, page);
        if (generation === this.generation) {
          this.invoices.set(invoices);
          this.page.set(page);
        }
      }
    } catch (error) {
      if (generation === this.generation) this.error.set(apiFailure(error).message);
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }

  /** Abre la impresión del documento consultado; no crea un nuevo movimiento. */
  print(): void {
    window.print();
  }
}
