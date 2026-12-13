import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonTitle, IonToolbar } from '@ionic/angular';

import { MobileSessionService } from '../core/session/mobile-session.service';

/** Presenta una sesión vencida de muestra y ofrece acceso o exploración pública. */
@Component({
  selector: 'app-session-expired',
  imports: [IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonTitle, IonToolbar],
  templateUrl: './session-expired.page.html',
  styleUrl: './session-expired.page.scss',
})
export class SessionExpiredPage {
  readonly session = inject(MobileSessionService);
  private readonly router = inject(Router);
  /** Limpia el estado vencido y vuelve al acceso. */
  login(): void {
    this.session.logout();
    void this.router.navigateByUrl('/login');
  }
  /** Vuelve a la exploración pública después de cerrar la sesión de prueba. */
  guest(): void {
    this.session.logout();
    void this.router.navigateByUrl('/app/home');
  }
}
