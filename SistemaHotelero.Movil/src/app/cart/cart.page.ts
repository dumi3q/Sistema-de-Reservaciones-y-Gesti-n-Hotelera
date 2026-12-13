import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonButtons,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonButton,
  IonCard,
  IonCardContent,
  IonInput,
  IonTextarea,
  IonSelect,
  IonSelectOption,
  IonNote,
} from '@ionic/angular';

import { HotelMobileService } from '../core/hotel-mobile.service';

/** Permite ajustar el carrito y ver el historial de pedidos ficticios de la sesión. */
@Component({
  selector: 'app-cart',
  imports: [
    CurrencyPipe,
    RouterLink,
    IonBackButton,
    IonButtons,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonButton,
    IonCard,
    IonCardContent,
    IonInput,
    IonTextarea,
    IonSelect,
    IonSelectOption,
    IonNote,
  ],
  templateUrl: './cart.page.html',
  styleUrl: './cart.page.scss',
})
export class CartPage {
  private readonly router = inject(Router);
  readonly demo = inject(HotelMobileService);
  readonly bookingId = signal('');
  readonly activeBookings = computed(() =>
    this.demo
      .bookings()
      .filter(
        (item) => item.status === 'Confirmada' && item.start <= this.demo.today() && item.end > this.demo.today(),
      ),
  );
  readonly instructions = signal('');
  readonly desired = signal('');
  readonly message = signal('');

  /** Simula el envío del carrito y anuncia el resultado en la pantalla. */
  send(): void {
    const sent = this.demo.sendOrder(
      this.instructions(),
      this.desired(),
      this.bookingId() || this.activeBookings()[0]?.id || '',
    );
    if (!sent) {
      this.message.set('Revisa la conexión, la habitación elegida y la hora solicitada antes de enviar.');
      return;
    }
    this.instructions.set('');
    this.desired.set('');
    this.message.set('Pedido de prueba recibido.');
    void this.router.navigate(['/app/orders', this.demo.orders()[0].id]);
  }
}
