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

import { tableAreas } from '../../../../ContratosFrontend/salon.models';
import { RestaurantApiService } from '../core/restaurante/restaurant-api.service';
import { RestaurantStateService } from '../core/restaurante/restaurant-state.service';
import { ViewStateComponent } from '../shared/view-state/view-state.component';

/** Mesas reales del salón, con avisos de atención y filtros que no alteran la ocupación. */
@Component({
  selector: 'app-waiter',
  providers: [RestaurantStateService],
  imports: [
    RouterLink,
    ViewStateComponent,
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
  readonly state = inject(RestaurantStateService);
  private readonly api = inject(RestaurantApiService);
  readonly zone = signal('Todas');
  readonly filter = signal('Todas');
  readonly areas = tableAreas;
  readonly states = [
    'Todas',
    'Libre',
    'Reservada',
    'Por tomar orden',
    'En preparación',
    'Listo para servir',
    'Atendida',
    'Por cobrar',
  ];
  readonly tables = computed(
    () =>
      this.state
        .map()
        ?.mesas.filter(
          (t) =>
            (this.zone() === 'Todas' || this.areas[t.ubicacion] === this.zone()) &&
            (this.filter() === 'Todas' || t.estado === this.filter()),
        ) ?? [],
  );
  readonly waiting = computed(() => this.state.map()?.mesas.filter((t) => t.estado === 'Por tomar orden').length ?? 0);
  readonly ready = computed(() => this.state.map()?.mesas.filter((t) => t.estado === 'Listo para servir').length ?? 0);
  /** Ionic conserva vistas; al volver se consulta un corte nuevo en vez de reutilizar ocupación vieja. */
  ionViewWillEnter(): void {
    void this.load();
  }
  /** Si falla la lectura no se muestran mesas ficticiamente libres. */
  async load(): Promise<void> {
    this.state.map.set(null);
    const map = await this.state.read(() => this.api.map());
    if (map) this.state.map.set(map);
  }
}
