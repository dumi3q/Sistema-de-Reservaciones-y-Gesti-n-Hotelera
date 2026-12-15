import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import {
  IonBackButton,
  IonBadge,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonTitle,
  IonToolbar,
  AlertController,
} from '@ionic/angular';

import { nextOrderState, orderStates } from '../../../../ContratosFrontend/restaurante.models';
import { RestaurantApiService } from '../core/restaurante/restaurant-api.service';
import { RestaurantStateService } from '../core/restaurante/restaurant-state.service';
import { ViewStateComponent } from '../shared/view-state/view-state.component';
/** Detalle real con confirmación y estado esperado; una entrega nunca se registra solo al abrir la pantalla. */
@Component({
  selector: 'app-waiter-order-detail',
  providers: [RestaurantStateService],
  imports: [
    CurrencyPipe,
    DatePipe,
    ViewStateComponent,
    IonBackButton,
    IonBadge,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonTitle,
    IonToolbar,
  ],
  templateUrl: './waiter-order-detail.page.html',
  styleUrl: './waiter-order-detail.page.scss',
})
export class WaiterOrderDetailPage {
  readonly state = inject(RestaurantStateService);
  private readonly api = inject(RestaurantApiService);
  private readonly alerts = inject(AlertController);
  private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  readonly id = computed(() => Number(this.params().get('id')));
  readonly next = computed(() => (this.state.detail() ? nextOrderState(this.state.detail()!) : null));
  readonly states = orderStates;
  private alertOpen = false;
  /** Refresca la ficha al volver de otra pestaña. */
  ionViewWillEnter(): void {
    void this.load();
  }
  /** Consultar de nuevo permite revisar el resultado antes de otra transición explícita. */
  async load(): Promise<void> {
    if (this.state.busy() || this.state.loading()) return;
    this.state.detail.set(null);
    const order = await this.state.read(() => this.api.detail(this.id()));
    if (order) {
      this.state.detail.set(order);
      this.state.uncertain.set(false);
    }
  }
  /** Usa el diálogo nativo de Ionic para revisar el cambio o escribir el motivo de cancelación. */
  async confirm(cancel = false): Promise<void> {
    const order = this.state.detail(),
      target = this.next();
    if (
      !order ||
      this.alertOpen ||
      this.state.busy() ||
      this.state.uncertain() ||
      (!cancel && !target) ||
      (cancel && order.estadoPedido > 2)
    )
      return;
    this.alertOpen = true;
    try {
      const alert = await this.alerts.create({
        header: cancel ? 'Cancelar pedido' : target === 6 ? 'Confirmar entrega' : 'Confirmar estado',
        message: cancel
          ? 'Solo se cancela antes de preparación. Indicá el motivo.'
          : target === 6
            ? 'Confirmá que el pedido llegó a su destino. Se registrará el cargo en la cuenta.'
            : 'El pedido pasará a ' + this.states[target!] + '.',
        inputs: cancel
          ? [{ name: 'motivo', type: 'textarea', placeholder: 'Motivo de cancelación', attributes: { maxlength: 250 } }]
          : [],
        buttons: [
          { text: 'Volver', role: 'cancel' },
          { text: 'Confirmar', role: 'confirm' },
        ],
      });
      await alert.present();
      const result = await alert.onDidDismiss<{ values?: { motivo?: string } }>();
      if (result.role !== 'confirm') return;
      const reason = result.data?.values?.motivo?.trim() ?? '';
      if (cancel && !reason) {
        this.state.error.set('Indicá el motivo de cancelación.');
        return;
      }
      const done = await this.state.write(
        () => (cancel ? this.api.cancel(order.id, reason) : this.api.advance(order, target!)),
        cancel ? 'Pedido cancelado.' : 'Pedido actualizado: ' + this.states[target!] + '.',
      );
      if (done) await this.load();
    } finally {
      this.alertOpen = false;
    }
  }
}
