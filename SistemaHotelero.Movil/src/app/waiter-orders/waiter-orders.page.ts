import { CurrencyPipe, DatePipe } from '@angular/common';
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
  IonContent,
  IonHeader,
  IonSelect,
  IonSelectOption,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';

import { StaffOperationsService } from '../core/work/staff-operations.service';

/** Filtra comandas y destaca los platos listos para servir. */
@Component({
  selector: 'app-waiter-orders',
  imports: [
    CurrencyPipe,
    DatePipe,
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
  templateUrl: './waiter-orders.page.html',
  styleUrl: './waiter-orders.page.scss',
})
export class WaiterOrdersPage {
  readonly work = inject(StaffOperationsService);
  private readonly route = inject(ActivatedRoute);
  private readonly query = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  readonly filter = signal('');
  readonly selectedFilter = computed(() => this.filter() || this.query().get('filter') || 'Activas');
  readonly visible = computed(() =>
    this.work
      .orders()
      .filter(
        (item) =>
          this.selectedFilter() === 'Todas' ||
          (this.selectedFilter() === 'Activas'
            ? !['Entregado', 'Cancelado'].includes(item.status)
            : item.status === this.selectedFilter()),
      ),
  );
  /** Respeta el filtro del enlace al volver a entrar desde el aviso de platos listos. */
  ionViewWillEnter(): void {
    this.filter.set('');
  }
}
