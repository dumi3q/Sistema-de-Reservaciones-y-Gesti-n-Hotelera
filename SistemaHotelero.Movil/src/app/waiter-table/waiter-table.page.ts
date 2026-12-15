import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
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

import { orderStates } from '../../../../ContratosFrontend/restaurante.models';
import { tableAreas } from '../../../../ContratosFrontend/salon.models';
import { RestaurantApiService } from '../core/restaurante/restaurant-api.service';
import { RestaurantStateService } from '../core/restaurante/restaurant-state.service';
import { ViewStateComponent } from '../shared/view-state/view-state.component';
/** Ficha real de la mesa; registra llegada o cierre sin declarar pagada una cuenta desde el teléfono. */
@Component({
  selector: 'app-waiter-table',
  providers: [RestaurantStateService],
  imports: [
    CurrencyPipe,
    RouterLink,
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
  templateUrl: './waiter-table.page.html',
  styleUrl: './waiter-table.page.scss',
})
export class WaiterTablePage {
  readonly state = inject(RestaurantStateService);
  private readonly api = inject(RestaurantApiService);
  private readonly alerts = inject(AlertController);
  private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  readonly id = computed(() => Number(this.params().get('id')));
  readonly table = computed(() => this.state.map()?.mesas.find((t) => t.id === this.id()));
  readonly areas = tableAreas;
  readonly statuses = orderStates;
  private alertOpen = false;
  /** Recupera el estado actual al volver desde una comanda o la cola de cocina. */
  ionViewWillEnter(): void {
    void this.load();
  }
  /** Consulta únicamente pedidos de la visita real asociada a la mesa seleccionada. */
  async load(): Promise<void> {
    if (this.state.busy() || this.state.loading()) return;
    this.state.map.set(null);
    this.state.orders.set([]);
    const result = await this.state.read(async () => {
      const map = await this.api.map();
      const table = map.mesas.find((t) => t.id === this.id());
      const orders = table?.reservacionMesaId ? await this.api.orders(2, 1, undefined, table.reservacionMesaId) : [];
      return { map, orders };
    });
    if (result) {
      this.state.map.set(result.map);
      this.state.orders.set(result.orders);
      this.state.uncertain.set(false);
    }
  }
  /** Pide confirmación antes de escribir y conserva el estado esperado para detectar otra operación. */
  async confirm(kind: 'arrive' | 'finish'): Promise<void> {
    const table = this.table();
    if (!table?.reservacionMesaId || this.alertOpen || this.state.busy() || this.state.uncertain()) return;
    this.alertOpen = true;
    try {
      const alert = await this.alerts.create({
        header: kind === 'arrive' ? 'Registrar llegada' : 'Finalizar visita',
        message:
          kind === 'arrive'
            ? 'Se habilitará la comanda de esta reserva.'
            : 'La mesa solo se libera sin pedidos pendientes ni deuda. El pago se registra en caja.',
        buttons: [
          { text: 'Volver', role: 'cancel' },
          { text: 'Confirmar', role: 'confirm' },
        ],
      });
      await alert.present();
      const result = await alert.onDidDismiss();
      if (result.role !== 'confirm') return;
      const done = await this.state.write(
        () => this.api.service(table.reservacionMesaId!, kind === 'arrive' ? 2 : 4, kind === 'arrive' ? 1 : 2),
        kind === 'arrive' ? 'Llegada registrada.' : 'Visita finalizada. Mesa liberada.',
      );
      if (done) await this.load();
    } finally {
      this.alertOpen = false;
    }
  }
}
