import { Component, inject } from '@angular/core';

import { NotificacionesService } from '../core/notificaciones/notificaciones.service';
import { NoticesViewComponent } from '../shared/notices-view/notices-view.component';

/** Consulta avisos reales al activar la página conservada por la navegación de Ionic. */
@Component({
  selector: 'app-notifications',
  imports: [NoticesViewComponent],
  templateUrl: './notifications.page.html',
  styleUrl: './notifications.page.scss',
})
export class NotificationsPage {
  private readonly inbox = inject(NotificacionesService);
  /** Refresca al entrar o volver del detalle; no usa mensajes locales de demostración. */
  ionViewWillEnter(): void {
    void this.inbox.refresh(false);
  }
}
