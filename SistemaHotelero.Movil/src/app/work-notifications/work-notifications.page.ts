import { Component, inject } from '@angular/core';

import { NotificacionesService } from '../core/notificaciones/notificaciones.service';
import { NoticesViewComponent } from '../shared/notices-view/notices-view.component';

/** Consulta avisos reales al activar la página conservada por la navegación de Ionic. */
@Component({
  selector: 'app-work-notifications',
  imports: [NoticesViewComponent],
  templateUrl: './work-notifications.page.html',
  styleUrl: './work-notifications.page.scss',
})
export class WorkNotificationsPage {
  private readonly inbox = inject(NotificacionesService);
  /** Refresca al entrar o volver del detalle; no usa mensajes locales de demostración. */
  ionViewWillEnter(): void {
    void this.inbox.refresh(true);
  }
}
