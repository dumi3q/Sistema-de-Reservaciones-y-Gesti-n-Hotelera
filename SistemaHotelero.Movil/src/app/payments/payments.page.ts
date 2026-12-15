import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonButtons,
  IonBackButton,
  IonButton,
  IonCard,
  IonCardContent,
} from '@ionic/angular';

import { apiFailure } from '../../../../ContratosFrontend/api-error';
import type { HotelBooking } from '../../../../ContratosFrontend/hospedaje.models';
import { bookingStatus } from '../../../../ContratosFrontend/hospedaje.models';
import { paymentMethod, paymentStatus } from '../../../../ContratosFrontend/pagos.models';
import { HospedajeApiService } from '../core/hospedaje/hospedaje-api.service';
import { AccountPaymentsFacade } from '../core/payments/account-payments.facade';
import { ViewStateComponent } from '../shared/view-state/view-state.component';

/** Muestra anticipos y pagos reales; el huésped no puede acreditar movimientos por su cuenta. */
@Component({
  selector: 'app-payments',
  providers: [AccountPaymentsFacade],
  imports: [
    CurrencyPipe,
    DatePipe,
    RouterLink,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonButtons,
    IonBackButton,
    IonButton,
    IonCard,
    IonCardContent,
    ViewStateComponent,
  ],
  templateUrl: './payments.page.html',
  styleUrl: './payments.page.scss',
})
export class PaymentsPage {
  readonly state = inject(AccountPaymentsFacade);
  private readonly route = inject(ActivatedRoute);
  private readonly hotel = inject(HospedajeApiService);
  readonly bookings = signal<HotelBooking[]>([]);
  readonly listLoading = signal(false);
  readonly listError = signal('');
  readonly method = paymentMethod;
  readonly paymentStatus = paymentStatus;
  readonly status = bookingStatus;

  /** Refresca al entrar para evitar mostrar datos de otra cuenta conservada por Ionic. */
  async ionViewWillEnter(): Promise<void> {
    this.state.clear();
    const id = Number(this.route.snapshot.queryParamMap.get('booking'));
    this.bookings.set([]);
    this.listError.set('');
    if (id) {
      await this.state.load(id);
      return;
    }
    await this.loadList();
  }

  /** Retira los formularios de tarjeta al salir de una página que Ionic puede conservar en memoria. */
  ionViewDidLeave(): void {
    this.state.clear();
  }

  /** Permite elegir una reserva cuando se abrió Pagos desde el perfil. */
  async loadList(): Promise<void> {
    this.listLoading.set(true);
    this.listError.set('');
    try {
      this.bookings.set(await this.hotel.list());
    } catch (error) {
      this.listError.set(apiFailure(error).message);
    } finally {
      this.listLoading.set(false);
    }
  }

  /** Solicita el estado actualizado del pago y de su reserva. */
  async refresh(): Promise<void> {
    const id = this.state.booking()?.id ?? Number(this.route.snapshot.queryParamMap.get('booking'));
    if (id) await this.state.load(id);
    else await this.loadList();
  }
}
