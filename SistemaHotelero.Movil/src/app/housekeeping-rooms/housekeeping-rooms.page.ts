import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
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
  selector: 'app-housekeeping-rooms',
  imports: [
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
  templateUrl: './housekeeping-rooms.page.html',
  styleUrl: './housekeeping-rooms.page.scss',
})
export class HousekeepingRoomsPage {
  readonly state = inject(SolicitudesStateService);
  readonly search = signal('');
  readonly rooms = computed(() =>
    this.state
      .rooms()
      .filter((r) =>
        (r.habitacion + ' ' + r.edificio).toLocaleLowerCase().includes(this.search().trim().toLocaleLowerCase()),
      ),
  );
  /** Consulta solo habitaciones con trabajos abiertos asignados al trabajador actual. */
  ionViewWillEnter(): void {
    void this.load();
  }
  /** No descarga datos personales del huésped ni inventa permisos de entrada. */
  load(): Promise<void> {
    return this.state.load('rooms');
  }
}
