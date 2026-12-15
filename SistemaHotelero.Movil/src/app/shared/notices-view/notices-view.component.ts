import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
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
  IonBadge,
  IonSegment,
  IonSegmentButton,
  IonLabel,
  IonRefresher,
  IonRefresherContent,
} from '@ionic/angular';

import { noticeTarget } from '../../../../../ContratosFrontend/notificaciones.models';
import { NotificacionesService } from '../../core/notificaciones/notificaciones.service';
import { ViewStateComponent } from '../view-state/view-state.component';

/** Vista Ionic reutilizada por avisos propios y del turno, con lectura explícita y enlaces internos seguros. */
@Component({
  selector: 'app-notices-view',
  imports: [
    DatePipe,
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
    IonBadge,
    IonSegment,
    IonSegmentButton,
    IonLabel,
    IonRefresher,
    IonRefresherContent,
    ViewStateComponent,
  ],
  templateUrl: './notices-view.component.html',
  styleUrl: './notices-view.component.scss',
})
export class NoticesViewComponent {
  readonly inbox = inject(NotificacionesService);
  readonly personal = input(false);
  readonly onlyUnread = signal(false);
  readonly target = noticeTarget;
  readonly visible = computed(() => this.inbox.items().filter((n) => !this.onlyUnread() || !n.leida));
  /** Completa el gesto nativo de refresco incluso si la API no responde correctamente. */
  async refresh(event?: { target: { complete(): Promise<void> } }): Promise<void> {
    try {
      await this.inbox.refresh(this.personal());
    } finally {
      await event?.target.complete();
    }
  }
}
