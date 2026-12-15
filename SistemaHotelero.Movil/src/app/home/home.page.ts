import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonButton,
  IonCard,
  IonCardContent,
  IonNote,
} from '@ionic/angular';

import { NotificacionesService } from '../core/notificaciones/notificaciones.service';
import { GuestRoomCartService } from '../core/restaurante/guest-room-cart.service';
import { MobileSessionService } from '../core/session/mobile-session.service';
import { HotelImageComponent } from '../shared/hotel-image/hotel-image.component';

/** Muestra la bienvenida y los accesos a reservar, comer y gestionar la estadía. */
@Component({
  selector: 'app-home',
  imports: [
    HotelImageComponent,
    RouterLink,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonButton,
    IonCard,
    IonCardContent,
    IonNote,
  ],
  templateUrl: './home.page.html',
  styleUrl: './home.page.scss',
})
export class HomePage {
  readonly session = inject(MobileSessionService);
  readonly notices = inject(NotificacionesService);
  readonly cart = inject(GuestRoomCartService);
}
