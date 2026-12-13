import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonTitle, IonToolbar } from '@ionic/angular';

import { MobileSessionService } from '../core/session/mobile-session.service';

/** Informa de una ruta inexistente sin redirigir silenciosamente al usuario. */
@Component({
  selector: 'app-not-found',
  imports: [RouterLink, IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonTitle, IonToolbar],
  templateUrl: './not-found.page.html',
  styleUrl: './not-found.page.scss',
})
export class NotFoundPage {
  readonly session = inject(MobileSessionService);
}
