import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonFooter,
  IonHeader,
  IonSelect,
  IonSelectOption,
  IonTextarea,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';

import type { RoomOrderStay } from '../../../../ContratosFrontend/restaurante.models';
import { orderStates } from '../../../../ContratosFrontend/restaurante.models';
import { GuestRoomCartService } from '../core/restaurante/guest-room-cart.service';
import { RestaurantApiService } from '../core/restaurante/restaurant-api.service';
import { RestaurantStateService } from '../core/restaurante/restaurant-state.service';
import { ViewStateComponent } from '../shared/view-state/view-state.component';
/** Carrito real e historial propio del huésped; no usa reservas confirmadas como sustituto del check-in. */
@Component({
  selector: 'app-cart',
  providers: [RestaurantStateService],
  imports: [
    CurrencyPipe,
    DatePipe,
    RouterLink,
    ViewStateComponent,
    IonBackButton,
    IonButton,
    IonButtons,
    IonContent,
    IonFooter,
    IonHeader,
    IonSelect,
    IonSelectOption,
    IonTextarea,
    IonTitle,
    IonToolbar,
  ],
  templateUrl: './cart.page.html',
  styleUrl: './cart.page.scss',
})
export class CartPage {
  readonly cart = inject(GuestRoomCartService);
  readonly state = inject(RestaurantStateService);
  private readonly api = inject(RestaurantApiService);
  private readonly content = viewChild(IonContent);
  readonly stays = signal<RoomOrderStay[]>([]);
  readonly page = signal(1);
  readonly states = orderStates;
  constructor() {
    effect(() => {
      this.state.revision();
      untracked(() => this.stays.set([]));
    });
  }
  /** Ionic refresca estadías y pedidos cada vez que el huésped vuelve a esta pantalla. */
  ionViewWillEnter(): void {
    void this.load();
  }
  /** Consulta destinos propios, historial paginado y disponibilidad actual de los platillos. */
  async load(): Promise<void> {
    if (this.cart.busy() || this.state.loading()) return;
    this.stays.set([]);
    this.state.orders.set([]);
    const result = await this.state.read(async () => {
      const [stays, orders] = await Promise.all([
        this.api.stays(),
        this.api.ownOrders(this.page()),
        this.cart.loadMenu(),
      ]);
      return { stays, orders };
    });
    if (result) {
      this.stays.set(result.stays);
      this.state.orders.set(result.orders);
      if (!result.stays.some((s) => s.estadiaId === this.cart.stayId()))
        this.cart.stayId.set(result.stays[0]?.estadiaId ?? 0);
    }
  }
  /** Sitúa la revisión del total al inicio sin obligar al cliente a buscarla tras cotizar. */
  async price(): Promise<void> {
    await this.cart.price();
    if (this.cart.quote())
      await this.content()?.scrollToTop(window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 250);
  }
  /** Envía o edita una sola vez y refresca el historial sin repetir una escritura desconocida. */
  async send(): Promise<void> {
    if (await this.cart.submit(this.stays())) await this.load();
  }
  /** Cambia el bloque del historial propio, separado de pedidos de restaurante en mesa. */
  paginate(delta: number): void {
    this.page.update((p) => Math.max(1, p + delta));
    void this.load();
  }
}
