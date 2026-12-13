import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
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

import { HotelMobileService } from '../core/hotel-mobile.service';

/** Consulta avisos de reservas, pedidos y solicitudes publicados por el servicio compartido. */
@Component({
  selector: 'app-notifications',
  imports: [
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
  ],
  templateUrl: './notifications.page.html',
  styleUrl: './notifications.page.scss',
})
export class NotificationsPage {
  readonly demo = inject(HotelMobileService);
  readonly onlyUnread = signal(false);
  readonly visible = computed(() => this.demo.notices().filter((item) => !this.onlyUnread() || !item.read));
}
