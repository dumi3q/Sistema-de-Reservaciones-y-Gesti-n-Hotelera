import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonBadge,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonSelect,
  IonSelectOption,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';

import { StaffOperationsService } from '../core/work/staff-operations.service';

/** Organiza las mesas por zona y destaca las que necesitan atención inmediata. */
@Component({
  selector: 'app-waiter',
  imports: [
    RouterLink,
    IonBackButton,
    IonBadge,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonSelect,
    IonSelectOption,
    IonTitle,
    IonToolbar,
  ],
  templateUrl: './waiter.page.html',
  styleUrl: './waiter.page.scss',
})
export class WaiterPage {
  readonly work = inject(StaffOperationsService);
  readonly zone = signal('Todas');
  readonly filter = signal('Todas');
  readonly tables = computed(() =>
    this.work
      .tables()
      .filter(
        (item) =>
          (this.zone() === 'Todas' || item.zone === this.zone()) &&
          (this.filter() === 'Todas' || item.status === this.filter()),
      ),
  );
}
