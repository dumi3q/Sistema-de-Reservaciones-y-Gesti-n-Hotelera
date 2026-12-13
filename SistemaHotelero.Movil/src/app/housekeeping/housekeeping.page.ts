import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonBadge,
  IonButton,
  IonCard,
  IonCardContent,
  IonContent,
  IonHeader,
  IonSearchbar,
  IonSelect,
  IonSelectOption,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';

import { StaffOperationsService } from '../core/work/staff-operations.service';

/** Organiza las tareas de muestra por prioridad, habitación y estado. */
@Component({
  selector: 'app-housekeeping',
  imports: [
    RouterLink,
    IonBadge,
    IonButton,
    IonCard,
    IonCardContent,
    IonContent,
    IonHeader,
    IonSearchbar,
    IonSelect,
    IonSelectOption,
    IonTitle,
    IonToolbar,
  ],
  templateUrl: './housekeeping.page.html',
  styleUrl: './housekeeping.page.scss',
})
export class HousekeepingPage {
  readonly work = inject(StaffOperationsService);
  readonly filter = signal('Activas');
  readonly search = signal('');
  readonly tasks = computed(() =>
    this.work
      .tasks()
      .filter(
        (item) =>
          (this.filter() === 'Todas' ||
            (this.filter() === 'Con restricciones' && (item.privacy || item.status === 'Bloqueada')) ||
            (this.filter() === 'Activas' ? item.status !== 'Completada' : item.status === this.filter())) &&
          item.room.toLowerCase().includes(this.search().trim().toLowerCase()),
      )
      .sort((a, b) => Number(b.priority === 'Alta') - Number(a.priority === 'Alta') || a.due.localeCompare(b.due)),
  );
  readonly inProgress = computed(() => this.work.tasks().filter((item) => item.status === 'En curso').length);
  readonly completed = computed(() => this.work.tasks().filter((item) => item.status === 'Completada').length);
  readonly blocked = computed(
    () => this.work.tasks().filter((item) => item.status === 'Bloqueada' || item.privacy).length,
  );
}
