import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonBadge,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonSelect,
  IonSelectOption,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';

import { orderStates } from '../../../../ContratosFrontend/restaurante.models';
import { RestaurantApiService } from '../core/restaurante/restaurant-api.service';
import { RestaurantStateService } from '../core/restaurante/restaurant-state.service';
import { ViewStateComponent } from '../shared/view-state/view-state.component';
/** Cola paginada en SQL; mantiene separados los pedidos de mesas y los enviados a habitaciones. */
@Component({
  selector: 'app-waiter-orders',
  providers: [RestaurantStateService],
  imports: [
    CurrencyPipe,
    DatePipe,
    RouterLink,
    ViewStateComponent,
    IonBackButton,
    IonBadge,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonSelect,
    IonSelectOption,
    IonTitle,
    IonToolbar,
  ],
  templateUrl: './waiter-orders.page.html',
  styleUrl: './waiter-orders.page.scss',
})
export class WaiterOrdersPage {
  readonly state = inject(RestaurantStateService);
  private readonly api = inject(RestaurantApiService);
  private readonly route = inject(ActivatedRoute);
  readonly modality = signal(2);
  readonly filter = signal(0);
  readonly page = signal(1);
  readonly states = orderStates;
  readonly reservation = signal<number | undefined>(undefined);
  /** Recoge enlaces profundos y refresca la cola cuando Ionic vuelve a mostrarla. */
  ionViewWillEnter(): void {
    this.reservation.set(Number(this.route.snapshot.queryParamMap.get('reserva')) || undefined);
    void this.load();
  }
  /** No filtra un primer bloque local: envía modalidad y estado al servidor antes de paginar. */
  async load(): Promise<void> {
    if (this.state.busy() || this.state.loading()) return;
    this.state.orders.set([]);
    const orders = await this.state.read(() =>
      this.api.orders(this.modality(), this.page(), this.filter() || undefined, this.reservation()),
    );
    if (orders) this.state.orders.set(orders);
  }
  /** Al cambiar de modalidad se descarta cualquier filtro de una visita de mesa. */
  mode(value: number): void {
    this.modality.set(value);
    this.reservation.set(undefined);
    this.page.set(1);
    void this.load();
  }
  /** Cambia de estado desde el primer bloque. */
  status(value: number): void {
    this.filter.set(value);
    this.page.set(1);
    void this.load();
  }
  /** Navega bloques de veinte pedidos sin repetir escrituras. */
  paginate(delta: number): void {
    this.page.update((p) => Math.max(1, p + delta));
    void this.load();
  }
}
