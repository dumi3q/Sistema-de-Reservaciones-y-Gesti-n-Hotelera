import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonContent,
  IonHeader,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';

import { MobileSessionService } from '../core/session/mobile-session.service';
import type { MobileRole } from '../core/session/mobile-session.service';

/** Permite revisar los recorridos de muestra sin autenticar identidades ni conceder permisos reales. */
@Component({
  selector: 'app-demo-access',
  imports: [IonBackButton, IonButton, IonButtons, IonCard, IonCardContent, IonContent, IonHeader, IonTitle, IonToolbar],
  templateUrl: './demo-access.page.html',
  styleUrl: './demo-access.page.scss',
})
export class DemoAccessPage {
  readonly session = inject(MobileSessionService);
  private readonly router = inject(Router);
  /** Abre el inicio del rol ficticio elegido explícitamente por la persona. */
  open(role: MobileRole): void {
    this.session.enter(role);
    void this.router.navigateByUrl(this.session.home());
  }
}
