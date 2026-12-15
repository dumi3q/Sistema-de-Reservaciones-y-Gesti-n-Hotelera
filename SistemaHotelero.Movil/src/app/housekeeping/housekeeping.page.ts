import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonButtons,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonButton,
  IonCard,
  IonCardContent,
  IonBadge,
  IonSearchbar,
} from '@ionic/angular';

import { SolicitudesStateService } from '../core/solicitudes/solicitudes-state.service';
import { ViewStateComponent } from '../shared/view-state/view-state.component';
/** Vista de servicio conectada con la API, aislada por identidad y sin estados operativos ficticios. */
@Component({
  selector: 'app-housekeeping',
  imports: [
    DatePipe,
    RouterLink,
    IonBackButton,
    IonButtons,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonButton,
    IonCard,
    IonCardContent,
    IonBadge,
    IonSearchbar,
    ViewStateComponent,
  ],
  providers: [SolicitudesStateService],
  templateUrl: './housekeeping.page.html',
  styleUrl: './housekeeping.page.scss',
})
export class HousekeepingPage {
  readonly state = inject(SolicitudesStateService);
  readonly history = inject(ActivatedRoute).snapshot.data['history'] === true;
  readonly search = signal('');
  readonly tasks = computed(() =>
    this.state
      .requests()
      .filter(
        (t) =>
          (this.history ? t.estado >= 4 : t.estado < 4) &&
          (t.habitacion + ' ' + t.tipoSolicitudNombre + ' ' + t.descripcion)
            .toLocaleLowerCase()
            .includes(this.search().trim().toLocaleLowerCase()),
      ),
  );
  readonly inProgress = computed(() => this.state.requests().filter((t) => t.estado === 3).length);
  /** Las tareas se refrescan al volver de su detalle, aunque Ionic conserve la página. */
  ionViewWillEnter(): void {
    void this.load();
  }
  /** El servidor limita el listado al trabajador autenticado. */
  load(): Promise<void> {
    return this.state.load('worker');
  }
}
