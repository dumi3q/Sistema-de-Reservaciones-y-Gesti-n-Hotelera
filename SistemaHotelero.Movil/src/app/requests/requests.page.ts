import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonButtons,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonSelect,
  IonSelectOption,
  IonTextarea,
  IonButton,
  IonCard,
  IonCardContent,
  IonBadge,
} from '@ionic/angular';

import type { ServiceRequest } from '../../../../ContratosFrontend/solicitudes.models';
import { SolicitudesStateService } from '../core/solicitudes/solicitudes-state.service';
import { ViewStateComponent } from '../shared/view-state/view-state.component';
/** Vista de servicio conectada con la API, aislada por identidad y sin estados operativos ficticios. */
@Component({
  selector: 'app-requests',
  imports: [
    DatePipe,
    RouterLink,
    IonBackButton,
    IonButtons,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonSelect,
    IonSelectOption,
    IonTextarea,
    IonButton,
    IonCard,
    IonCardContent,
    IonBadge,
    ViewStateComponent,
  ],
  providers: [SolicitudesStateService],
  templateUrl: './requests.page.html',
  styleUrl: './requests.page.scss',
})
export class RequestsPage {
  readonly state = inject(SolicitudesStateService);
  readonly room = signal('');
  readonly type = signal('');
  readonly notes = signal('');
  readonly cancelId = signal<number | null>(null);
  readonly reason = signal('');
  /** Ionic vuelve a consultar al regresar a una página que conserva en memoria. */
  ionViewWillEnter(): void {
    void this.load();
  }
  /** Trae destinos y tipos reales de las estadías del huésped. */
  async load(): Promise<void> {
    await this.state.load('guest');
    if (!this.state.rooms().some((r) => String(r.habitacionId) === this.room()))
      this.room.set(String(this.state.rooms()[0]?.habitacionId ?? ''));
  }
  /** Envía una única solicitud sin sustituir datos por ejemplos locales. */
  async submit(): Promise<void> {
    if (
      !this.state.rooms().some((r) => r.habitacionId === Number(this.room())) ||
      !this.state.types().some((t) => t.id === Number(this.type())) ||
      !this.notes().trim()
    )
      return;
    if (
      await this.state.write(
        () =>
          this.state.api.create({
            habitacionId: Number(this.room()),
            tipoSolicitudId: Number(this.type()),
            descripcion: this.notes().trim(),
            prioridad: 2,
          }),
        'Solicitud enviada. Podés consultar su avance abajo.',
      )
    ) {
      this.notes.set('');
      await this.load();
    }
  }
  /** Solicita confirmación antes de cancelar una solicitud pendiente o asignada. */
  async cancel(task: ServiceRequest): Promise<void> {
    if (
      !this.reason().trim() ||
      !(await this.state.confirm('¿Cancelar solicitud?', 'Se enviará el motivo a recepción.'))
    )
      return;
    if (await this.state.write(() => this.state.api.cancel(task, this.reason().trim()), 'Solicitud cancelada.')) {
      this.cancelId.set(null);
      this.reason.set('');
      await this.load();
    }
  }
}
