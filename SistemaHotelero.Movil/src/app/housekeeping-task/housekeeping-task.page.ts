import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonBadge,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCheckbox,
  IonContent,
  IonFooter,
  IonHeader,
  IonItem,
  IonList,
  IonProgressBar,
  IonTextarea,
  IonTitle,
  IonToolbar,
  AlertController,
} from '@ionic/angular';

import { StaffOperationsService } from '../core/work/staff-operations.service';

/** Guía el trabajo con checklist e incidencias sin cambiar la disponibilidad real del hotel. */
@Component({
  selector: 'app-housekeeping-task',
  imports: [
    DatePipe,
    RouterLink,
    IonBackButton,
    IonBadge,
    IonButton,
    IonButtons,
    IonCard,
    IonCardContent,
    IonCheckbox,
    IonContent,
    IonFooter,
    IonHeader,
    IonItem,
    IonList,
    IonProgressBar,
    IonTextarea,
    IonTitle,
    IonToolbar,
  ],
  templateUrl: './housekeeping-task.page.html',
  styleUrl: './housekeeping-task.page.scss',
})
export class HousekeepingTaskPage {
  private readonly route = inject(ActivatedRoute);
  private readonly parameters = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  readonly id = computed(() => this.parameters().get('id') ?? '');
  readonly work = inject(StaffOperationsService);
  readonly task = computed(() => this.work.tasks().find((item) => item.id === this.id()));
  readonly done = computed(() => this.task()?.checklist.filter((item) => item.done).length ?? 0);
  readonly note = signal('');
  readonly message = signal('');
  private readonly alerts = inject(AlertController);
  /** Valida el cambio de etapa y conserva el texto si no se pudo registrar. */
  act(action: 'start' | 'block' | 'resume' | 'finish'): void {
    const success = this.work.taskAction(this.id(), action, this.note());
    const feedback = {
      start: 'Tarea iniciada. Marca cada paso cuando lo termines.',
      block: 'Tarea pausada por un problema. El motivo quedó registrado.',
      resume: 'Tarea reanudada. Continúa con los pasos pendientes.',
      finish: 'Tarea completada. Puedes continuar con otra habitación.',
    };
    this.message.set(
      success
        ? feedback[action]
        : !this.work.hotel.online()
          ? 'No hay conexión. Podrás guardar el cambio cuando vuelva.'
          : ['block', 'resume'].includes(action) && this.note().trim().length < 5
            ? 'Escribe un motivo de al menos 5 caracteres antes de guardar.'
            : 'No se puede cambiar esta tarea todavía. Revisa el permiso de entrada y los pasos pendientes.',
    );
    if (success) {
      this.note.set('');
    }
  }
  /** Pide confirmar que el servicio y su revisión se completaron. */
  async finish(): Promise<void> {
    const alert = await this.alerts.create({
      header: '¿Completar esta tarea?',
      message:
        'Confirma que revisaste todos los puntos. Una habitación libre quedará lista para revisión, sin cambiar la disponibilidad real del hotel.',
      buttons: [
        { text: 'Revisar', role: 'cancel' },
        { text: 'Completar tarea', handler: () => this.act('finish') },
      ],
    });
    await alert.present();
  }
  /** Registra una incidencia local independiente del avance del checklist. */
  report(): void {
    if (this.work.report(this.id(), this.note())) {
      this.note.set('');
      this.message.set('Incidencia de prueba registrada.');
    } else {
      this.message.set('Describe la incidencia con al menos 5 caracteres y revisa la conexión.');
    }
  }
}
