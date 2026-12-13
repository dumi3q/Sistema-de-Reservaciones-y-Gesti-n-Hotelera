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

import { HotelMobileService } from '../core/hotel-mobile.service';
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
  readonly demo = inject(HotelMobileService);
}
