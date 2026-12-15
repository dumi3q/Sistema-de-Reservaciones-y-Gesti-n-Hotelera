import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import type { BookingRequest, HotelQuote } from '../../../../ContratosFrontend/hospedaje.models';
import { apiFailure } from '../../../../ContratosFrontend/api-error';
import { HospedajeApiService } from '../core/hospedaje/hospedaje-api.service';
import { readReservationDraft, reservationParams } from '../core/demo/reservation-selection';
import { Skeleton } from '../shared/skeleton/skeleton';

/** Cotiza con el servidor y crea una reserva pendiente; permite elegir el pago simulado o conservarlo pendiente. */
@Component({
  selector: 'app-confirmar-reserva',
  imports: [CurrencyPipe, DatePipe, RouterLink, Skeleton],
  templateUrl: './confirmar-reserva.html',
  styleUrls: ['../shared/explorer.css', '../shared/recepcion.css', './confirmar-reserva.css'],
})
export class ConfirmarReserva {
  private readonly api = inject(HospedajeApiService);
  private readonly router = inject(Router);
  readonly draft = readReservationDraft(inject(ActivatedRoute).snapshot.queryParamMap);
  readonly params = this.draft ? reservationParams(this.draft) : {};
  // Conserva el contacto de muestra hasta integrar los datos públicos de recepción.
  readonly advisorLink =
    'mailto:reservas@hotelhub.example?subject=' +
    encodeURIComponent('Consulta de reservación') +
    '&body=' +
    encodeURIComponent(
      'Quisiera ayuda con la habitación ' +
        (this.draft?.roomId ?? '') +
        ', del ' +
        (this.draft?.start ?? '') +
        ' al ' +
        (this.draft?.end ?? '') +
        '.',
    );
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly quote = signal<HotelQuote | null>(null);
  private request: BookingRequest | null = null;

  /** Revalida disponibilidad y obtiene precios, descuento, impuestos y anticipo de SQL Server. */
  async ngOnInit(): Promise<void> {
    try {
      if (!this.draft) throw new Error('Selecciona una habitación y unas fechas válidas.');
      this.request = this.api.request(Number(this.draft.roomId), this.draft);
      this.quote.set(await this.api.quote(this.request));
    } catch (error) {
      this.error.set(
        error instanceof Error && !('status' in error) ? error.message : apiFailure(error).message,
      );
    } finally {
      this.loading.set(false);
    }
  }

  /** Guarda una sola vez; la API vuelve a comprobar disponibilidad dentro de su transacción. */
  async create(): Promise<void> {
    if (!this.request || !this.quote() || this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      const reservation = await this.api.create(this.request);
      await this.router.navigate(['/visitar/pago-reserva'], {
        queryParams: { reserva: reservation.id, nueva: true },
      });
    } catch (error) {
      this.error.set(apiFailure(error).message);
    } finally {
      this.saving.set(false);
    }
  }
}
