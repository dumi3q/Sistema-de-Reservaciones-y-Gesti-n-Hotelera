import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonButtons,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonTextarea,
  IonButton,
  IonCard,
  IonCardContent,
  IonBadge,
} from '@ionic/angular';

import { SolicitudesStateService } from '../core/solicitudes/solicitudes-state.service';
import { ViewStateComponent } from '../shared/view-state/view-state.component';
/** Vista de servicio conectada con la API, aislada por identidad y sin estados operativos ficticios. */
@Component({
  selector: 'app-housekeeping-task',
  imports: [
    DatePipe,
    RouterLink,
    IonBackButton,
    IonButtons,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonTextarea,
    IonButton,
    IonCard,
    IonCardContent,
    IonBadge,
    ViewStateComponent,
  ],
  providers: [SolicitudesStateService],
  templateUrl: './housekeeping-task.page.html',
  styleUrl: './housekeeping-task.page.scss',
})
export class HousekeepingTaskPage {
  readonly state = inject(SolicitudesStateService);
  private readonly route = inject(ActivatedRoute);
  readonly note = signal('');
  readonly released = signal(false);
  /** Carga el detalle cada vez que Ionic activa esta ruta. */
  ionViewWillEnter(): void {
    void this.load();
  }
  /** La API comprueba la asignación, incluso si se escribe manualmente otro identificador en la ruta. */
  load(): Promise<void> {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isSafeInteger(id) || id <= 0) {
      this.state.error.set('La solicitud no es válida.');
      return Promise.resolve();
    }
    return this.state.load('detail', id);
  }
  /** Inicia una tarea asignada, usando la versión que se revisó en pantalla. */
  async start(): Promise<void> {
    const task = this.state.detail();
    if (!task || task.estado !== 2) return;
    if (await this.state.write(() => this.state.api.start(task), 'Tarea iniciada.')) await this.load();
  }
  /** Completa el servicio con revisión explícita; todavía no libera la habitación. */
  async complete(): Promise<void> {
    const task = this.state.detail();
    if (
      !task ||
      task.estado !== 3 ||
      !this.note().trim() ||
      !(await this.state.confirm(
        '¿Completar el servicio?',
        'Confirmá que el trabajo se realizó. La habitación todavía no cambiará a disponible.',
      ))
    )
      return;
    if (await this.state.write(() => this.state.api.complete(task, this.note().trim()), 'Servicio completado.')) {
      this.note.set('');
      await this.load();
    }
  }
  /** Separa la inspección final de la terminación del servicio; la API decide si es seguro liberar. */
  async release(): Promise<void> {
    const task = this.state.detail();
    if (
      !task ||
      this.note().trim().length < 10 ||
      !(await this.state.confirm(
        '¿Dejar la habitación lista?',
        'Confirmá la limpieza y revisión de la habitación vacía. El servidor verificará ocupación, bloqueos y otros trabajos pendientes.',
      ))
    )
      return;
    if (
      await this.state.write(
        () => this.state.api.releaseRoom(task, this.note().trim()),
        'Habitación lista y disponible.',
      )
    ) {
      this.released.set(true);
      this.note.set('');
      await this.load();
    }
  }
}
