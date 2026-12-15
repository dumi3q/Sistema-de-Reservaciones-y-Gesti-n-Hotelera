import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonCard,
  IonCardContent,
  IonButton,
  IonBadge,
} from '@ionic/angular';

import { apiFailure } from '../../../../ContratosFrontend/api-error';
import { bookingStatus } from '../../../../ContratosFrontend/hospedaje.models';
import type { HotelBooking } from '../../../../ContratosFrontend/hospedaje.models';
import { HospedajeApiService } from '../core/hospedaje/hospedaje-api.service';
import { ViewStateComponent } from '../shared/view-state/view-state.component';

/** Consulta reservas reales y abre el detalle autorizado por la API. */
@Component({
  selector: 'app-bookings',
  imports: [
    DatePipe,
    RouterLink,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonCard,
    IonCardContent,
    IonButton,
    IonBadge,
    ViewStateComponent,
  ],
  templateUrl: './bookings.page.html',
  styleUrl: './bookings.page.scss',
})
export class BookingsPage {
  readonly statusLabel = bookingStatus;
  private readonly api = inject(HospedajeApiService);
  readonly bookings = signal<HotelBooking[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');

  /** Ionic vuelve a consultar al regresar de crear o cancelar una reserva. */
  async ionViewWillEnter(): Promise<void> {
    await this.load();
  }

  /** Recupera estados y fechas desde el servidor; un error se muestra con reintento. */
  async load(): Promise<void> {
    this.loading.set(true);
    this.bookings.set([]);
    this.error.set('');
    try {
      this.bookings.set(await this.api.list());
    } catch (error) {
      this.error.set(apiFailure(error).message);
    } finally {
      this.loading.set(false);
    }
  }
}
