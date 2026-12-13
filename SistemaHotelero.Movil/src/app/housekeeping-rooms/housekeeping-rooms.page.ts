import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonBadge,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonContent,
  IonHeader,
  IonSelect,
  IonSelectOption,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';

import { StaffOperationsService } from '../core/work/staff-operations.service';

/** Consulta las habitaciones asignadas al turno y sus restricciones sin exponer datos de huéspedes. */
@Component({
  selector: 'app-housekeeping-rooms',
  imports: [
    RouterLink,
    IonBackButton,
    IonBadge,
    IonButton,
    IonButtons,
    IonCard,
    IonCardContent,
    IonContent,
    IonHeader,
    IonSelect,
    IonSelectOption,
    IonTitle,
    IonToolbar,
  ],
  templateUrl: './housekeeping-rooms.page.html',
  styleUrl: './housekeeping-rooms.page.scss',
})
export class HousekeepingRoomsPage {
  readonly work = inject(StaffOperationsService);
  readonly building = signal('Todos');
  readonly filter = signal('Todas');
  readonly rooms = computed(() =>
    this.work
      .tasks()
      .filter(
        (item) =>
          (this.building() === 'Todos' || item.room.startsWith(this.building() + '-')) &&
          (this.filter() === 'Todas' ||
            (this.filter() === 'No molestar' ? item.privacy : item.occupancy === this.filter())),
      ),
  );
}
