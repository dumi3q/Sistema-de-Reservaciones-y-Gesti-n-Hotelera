import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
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
  IonInput,
  IonSelect,
  IonSelectOption,
} from '@ionic/angular';

import type { MobilePayment } from '../core/hotel-mobile.service';
import { HotelMobileService } from '../core/hotel-mobile.service';

/** Muestra el detalle económico de las reservas y permite probar pagos sin datos bancarios. */
@Component({
  selector: 'app-payments',
  imports: [
    CurrencyPipe,
    DatePipe,
    RouterLink,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonButtons,
    IonBackButton,
    IonButton,
    IonCard,
    IonCardContent,
    IonInput,
    IonSelect,
    IonSelectOption,
  ],
  templateUrl: './payments.page.html',
  styleUrl: './payments.page.scss',
})
export class PaymentsPage {
  readonly demo = inject(HotelMobileService);
  private readonly route = inject(ActivatedRoute);
  private readonly query = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  readonly bookingId = computed(() => this.query().get('booking'));
  readonly visible = computed(() =>
    this.demo.bookings().filter((item) => !this.bookingId() || item.id === this.bookingId()),
  );
  /** Consulta los pagos de la reserva para presentar también el historial vacío. */
  history(id: string): MobilePayment[] {
    return this.demo.payments().filter((item) => item.bookingId === id);
  }
  readonly amount = signal(0);
  readonly method = signal('Tarjeta');
  readonly message = signal('');
  /** Valida y anuncia el resultado del pago ficticio mediante el servicio compartido. */
  pay(id: string): void {
    this.message.set(
      this.demo.pay(id, this.amount(), this.method())
        ? 'Pago de prueba registrado. No se ha realizado ningún cobro.'
        : 'Revisa el importe, el saldo, la conexión y el estado de la reserva.',
    );
  }
}
