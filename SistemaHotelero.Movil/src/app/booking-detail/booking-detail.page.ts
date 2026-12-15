import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  AlertController,
  IonBackButton,
  IonBadge,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonContent,
  IonHeader,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';

import { apiFailure } from '../../../../ContratosFrontend/api-error';
import { bookingStatus } from '../../../../ContratosFrontend/hospedaje.models';
import type { HotelBooking } from '../../../../ContratosFrontend/hospedaje.models';
import { HospedajeApiService } from '../core/hospedaje/hospedaje-api.service';
import { ViewStateComponent } from '../shared/view-state/view-state.component';

/** Muestra saldo, anticipo y plazo reales; la cancelación se delega a las reglas del servidor. */
@Component({
  selector: 'app-booking-detail',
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
    IonTitle,
    IonToolbar,
    ViewStateComponent,
  ],
  templateUrl: './booking-detail.page.html',
  styleUrl: './booking-detail.page.scss',
})
export class BookingDetailPage {
  readonly statusLabel = bookingStatus;
  private readonly api = inject(HospedajeApiService);
  private readonly alerts = inject(AlertController);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  readonly booking = signal<HotelBooking | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = signal('');

  /** Actualiza el detalle al entrar, incluso si Ionic conservó la página en memoria. */
  async ionViewWillEnter(): Promise<void> {
    await this.load();
  }

  /** Comprueba el identificador y consulta la reserva que autorice la cuenta del servidor. */
  async load(): Promise<void> {
    this.loading.set(true);
    this.booking.set(null);
    this.error.set('');
    try {
      if (!Number.isInteger(this.id) || this.id < 1) throw new Error('La reserva no es válida.');
      this.booking.set(await this.api.get(this.id));
    } catch (error) {
      this.error.set(error instanceof Error && !('status' in error) ? error.message : apiFailure(error).message);
    } finally {
      this.loading.set(false);
    }
  }

  /** Pide un motivo antes de enviar la cancelación; volver conserva la reserva. */
  async askCancel(): Promise<void> {
    const alert = await this.alerts.create({
      header: '¿Cancelar la reserva?',
      message: 'Indica el motivo para confirmar la cancelación.',
      inputs: [
        {
          name: 'reason',
          type: 'textarea',
          placeholder: 'Motivo de cancelación',
          attributes: { maxlength: 500, 'aria-label': 'Motivo de cancelación' },
        },
      ],
      buttons: [
        { text: 'Conservar', role: 'cancel' },
        {
          text: 'Cancelar reserva',
          role: 'destructive',
          handler: (data: { reason: string }) => {
            if (!data.reason?.trim()) {
              this.error.set('Escribe el motivo de cancelación.');
              return false;
            }
            void this.cancel(data.reason.trim());
            return true;
          },
        },
      ],
    });
    await alert.present();
  }

  /** Actualiza desde SQL después de cancelar; no altera pagos ni estados de forma local. */
  private async cancel(reason: string): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await this.api.cancel(this.id, reason);
      await this.load();
      this.message.set('La reserva se canceló correctamente.');
    } catch (error) {
      this.error.set(apiFailure(error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
