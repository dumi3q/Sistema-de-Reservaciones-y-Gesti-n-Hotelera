import { bookingStatus } from '../../../../ContratosFrontend/hospedaje.models';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import type { HotelBooking } from '../../../../ContratosFrontend/hospedaje.models';
import { apiFailure } from '../../../../ContratosFrontend/api-error';
import { HospedajeApiService } from '../core/hospedaje/hospedaje-api.service';
import { Skeleton } from '../shared/skeleton/skeleton';

/** Lista reservas del servidor y solicita su cancelación con un motivo explícito. */
@Component({
  selector: 'app-mis-reservaciones',
  imports: [CurrencyPipe, DatePipe, FormsModule, RouterLink, Skeleton],
  templateUrl: './mis-reservaciones.html',
  styleUrls: [
    '../shared/explorer.css',
    '../shared/recepcion.css',
    '../shared/operacion.css',
    './mis-reservaciones.css',
  ],
})
export class MisReservaciones {
  readonly statusLabel = bookingStatus;
  private readonly api = inject(HospedajeApiService);
  readonly reservations = signal<HotelBooking[]>([]);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly pending = signal<HotelBooking | null>(null);
  reason = '';

  /** Actualiza la lista sin conservar datos ficticios cuando falla la red. */
  async ngOnInit(): Promise<void> {
    await this.load();
  }

  /** Recupera únicamente las reservas que autorice la identidad del servidor. */
  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.reservations.set(await this.api.list());
    } catch (error) {
      this.error.set(apiFailure(error).message);
    } finally {
      this.loading.set(false);
    }
  }

  /** Abre la confirmación accesible junto a la reserva, sin cancelar todavía. */
  askCancel(reservation: HotelBooking): void {
    this.reason = '';
    this.pending.set(reservation);
  }

  /** Envía el motivo y refresca desde SQL; los importes y estados no se calculan localmente. */
  async cancel(): Promise<void> {
    const reservation = this.pending();
    if (!reservation || this.busy() || !this.reason.trim()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await this.api.cancel(reservation.id, this.reason.trim());
      this.pending.set(null);
      this.message.set('La reserva se canceló correctamente.');
      await this.load();
    } catch (error) {
      this.error.set(apiFailure(error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
