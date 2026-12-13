import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonButtons,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonCard,
  IonCardContent,
  IonButton,
  IonBadge,
  AlertController,
} from '@ionic/angular';

import { HotelMobileService } from '../core/hotel-mobile.service';

/** Muestra las reservas de la sesión y confirma su cancelación con una alerta de Ionic. */
@Component({
  selector: 'app-bookings',
  imports: [
    DatePipe,
    RouterLink,
    IonBackButton,
    IonButtons,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonCard,
    IonCardContent,
    IonButton,
    IonBadge,
  ],
  templateUrl: './bookings.page.html',
  styleUrl: './bookings.page.scss',
})
export class BookingsPage {
  readonly demo = inject(HotelMobileService);
  private readonly alerts = inject(AlertController);

  /** Pide confirmación antes de liberar una reserva en la demo. */
  async cancel(id: string): Promise<void> {
    const alert = await this.alerts.create({
      header: '¿Cancelar la reserva?',
      message: 'La habitación volverá a estar disponible para esas fechas.',
      buttons: [
        { text: 'Conservar', role: 'cancel' },
        { text: 'Cancelar reserva', role: 'destructive', handler: () => this.demo.cancel(id) },
      ],
    });
    await alert.present();
  }
}
