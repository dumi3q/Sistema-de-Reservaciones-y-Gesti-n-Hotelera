import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonInput,
  IonTitle,
  IonToolbar,
  AlertController,
} from '@ionic/angular';

import { tableBookingStates, type TableBooking } from '../../../../ContratosFrontend/salon.models';
import { RestaurantApiService } from '../core/restaurante/restaurant-api.service';
import { RestaurantStateService } from '../core/restaurante/restaurant-state.service';
import { ViewStateComponent } from '../shared/view-state/view-state.component';
/** Agenda real del mesero con horarios de Costa Rica y confirmaciones nativas de Ionic. */
@Component({
  selector: 'app-waiter-reservations',
  providers: [RestaurantStateService],
  imports: [
    DatePipe,
    RouterLink,
    ViewStateComponent,
    IonBackButton,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonInput,
    IonTitle,
    IonToolbar,
  ],
  templateUrl: './waiter-reservations.page.html',
  styleUrl: './waiter-reservations.page.scss',
})
export class WaiterReservationsPage {
  readonly state = inject(RestaurantStateService);
  private readonly api = inject(RestaurantApiService);
  private readonly alerts = inject(AlertController);
  readonly day = signal(new Date().toLocaleDateString('en-CA', { timeZone: 'America/Costa_Rica' }));
  readonly page = signal(1);
  readonly states = tableBookingStates;
  private alertOpen = false;
  /** Refresca la agenda al entrar en su pestaña. */
  ionViewWillEnter(): void {
    void this.load();
  }
  /** Consulta el día de Costa Rica, aunque el teléfono esté en otra zona. */
  async load(): Promise<void> {
    if (this.state.busy() || this.state.loading()) return;
    const start = new Date(this.day() + 'T00:00:00-06:00');
    if (!Number.isFinite(start.getTime())) return;
    this.state.bookings.set([]);
    const bookings = await this.state.read(() =>
      this.api.bookings(start.toISOString(), new Date(start.getTime() + 86400000).toISOString(), this.page()),
    );
    if (bookings) {
      this.state.bookings.set(bookings);
      this.state.uncertain.set(false);
    }
  }
  /** Solo ofrece llegada durante la ventana reservada. */
  current(item: TableBooking): boolean {
    return new Date(item.fechaInicioUtc).getTime() <= Date.now() && new Date(item.fechaFinUtc).getTime() > Date.now();
  }
  /** Confirma una escritura; el servidor revalida estado, pedidos y deuda. */
  async confirm(item: TableBooking): Promise<void> {
    if (this.state.busy() || this.state.uncertain() || this.alertOpen) return;
    this.alertOpen = true;
    try {
      const alert = await this.alerts.create({
        header: item.estado === 1 ? 'Registrar llegada' : 'Finalizar visita',
        message:
          item.estado === 1
            ? 'Se habilitará la comanda de la reserva #' + item.reservacionMesaId + '.'
            : 'Solo se libera una mesa sin pedidos pendientes ni deuda.',
        buttons: [
          { text: 'Volver', role: 'cancel' },
          { text: 'Confirmar', role: 'confirm' },
        ],
      });
      await alert.present();
      const result = await alert.onDidDismiss();
      if (result.role !== 'confirm') return;
      const done = await this.state.write(
        () => this.api.service(item.reservacionMesaId, item.estado === 1 ? 2 : 4, item.estado),
        item.estado === 1 ? 'Llegada registrada.' : 'Visita finalizada.',
      );
      if (done) await this.load();
    } finally {
      this.alertOpen = false;
    }
  }
  /** Cambia de bloque sin alterar la fecha elegida. */
  paginate(delta: number): void {
    this.page.update((p) => Math.max(1, p + delta));
    void this.load();
  }
}
