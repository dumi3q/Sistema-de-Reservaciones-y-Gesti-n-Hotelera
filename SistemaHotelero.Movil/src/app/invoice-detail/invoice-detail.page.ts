import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonButtons,
  IonBackButton,
  IonButton,
  IonCard,
  IonCardContent,
} from '@ionic/angular';

import { apiFailure } from '../../../../ContratosFrontend/api-error';
import type { HotelInvoice } from '../../../../ContratosFrontend/pagos.models';
import { PaymentsApiService } from '../core/payments/payments-api.service';
import { ViewStateComponent } from '../shared/view-state/view-state.component';

/** Presenta el documento emitido por el hotel que la API autoriza para la cuenta actual. */
@Component({
  selector: 'app-invoice-detail',
  imports: [
    CurrencyPipe,
    DatePipe,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonButtons,
    IonBackButton,
    IonButton,
    IonCard,
    IonCardContent,
    ViewStateComponent,
  ],
  templateUrl: './invoice-detail.page.html',
  styleUrl: './invoice-detail.page.scss',
})
export class InvoiceDetailPage {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(PaymentsApiService);
  readonly invoice = signal<HotelInvoice | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  private generation = 0;

  /** Recarga el documento vigente cuando Ionic vuelve a mostrar esta página. */
  async ionViewWillEnter(): Promise<void> {
    await this.load();
  }

  /** Descarta el detalle anterior antes de consultar; el servidor comprueba la propiedad. */
  async load(): Promise<void> {
    const generation = ++this.generation;
    this.loading.set(true);
    this.error.set('');
    this.invoice.set(null);
    try {
      const id = Number(this.route.snapshot.paramMap.get('id'));
      if (!Number.isInteger(id) || id < 1) {
        this.error.set('La factura no es válida.');
        return;
      }
      const invoice = await this.api.invoice(id);
      if (generation === this.generation) this.invoice.set(invoice);
    } catch (error) {
      if (generation === this.generation) this.error.set(apiFailure(error).message);
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }
}
