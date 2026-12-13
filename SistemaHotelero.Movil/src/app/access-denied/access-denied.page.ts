import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonTitle, IonToolbar } from '@ionic/angular';

import { MobileSessionService } from '../core/session/mobile-session.service';

/** Explica una restricción de navegación y permite volver al inicio del rol de muestra. */
@Component({
  selector: 'app-access-denied',
  imports: [RouterLink, IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonTitle, IonToolbar],
  templateUrl: './access-denied.page.html',
  styleUrl: './access-denied.page.scss',
})
export class AccessDeniedPage {
  readonly session = inject(MobileSessionService);
}
