import { inject, Injectable, signal } from '@angular/core';
import { apiFailure } from '../../../../../ContratosFrontend/api-error';
import type { HotelBooking } from '../../../../../ContratosFrontend/hospedaje.models';
import type { ActiveStay, CheckInResult } from '../../../../../ContratosFrontend/recepcion.models';
import { RecepcionApiService } from './recepcion-api.service';

/** Operaciones del trabajador disponibles para la reserva seleccionada. */
export type ReceptionOperation = 'confirm' | 'cancel' | 'checkIn' | 'checkOut';

/** Estado por página de recepción, compartido con su diálogo y el resultado de ingreso. */
@Injectable()
export class RecepcionOperationsFacade {
  private readonly api = inject(RecepcionApiService);
  readonly bookings = signal<HotelBooking[]>([]);
  readonly stays = signal<ActiveStay[]>([]);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly uncertain = signal(false);
  readonly revision = signal(0);
  readonly error = signal('');
  readonly message = signal('');
  readonly pending = signal<{ kind: ReceptionOperation; booking: HotelBooking } | null>(null);
  readonly access = signal<CheckInResult | null>(null);
  private includeStays = false;
  private generation = 0;

  /** Consulta estados reales; incluye las estadías cuando se usa desde la pantalla de ingresos. */
  async load(includeStays = this.includeStays): Promise<void> {
    const generation = ++this.generation;
    this.includeStays = includeStays;
    this.loading.set(true);
    this.error.set('');
    try {
      const [bookings, stays] = await Promise.all([
        this.api.bookings(),
        includeStays ? this.api.stays() : Promise.resolve([]),
      ]);
      if (generation === this.generation) {
        this.bookings.set(bookings);
        this.stays.set(stays);
        this.uncertain.set(false);
        this.revision.update((v) => v + 1);
      }
    } catch (error) {
      if (generation === this.generation) this.error.set(apiFailure(error).message);
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }

  /** Prepara una confirmación explícita; nunca cambia un estado al abrir el detalle. */
  prepare(kind: ReceptionOperation, booking: HotelBooking): void {
    if (this.busy() || this.access() || this.uncertain()) return;
    this.error.set('');
    this.message.set('');
    this.pending.set({ kind, booking });
  }

  /** Ejecuta una sola operación y conserva el resultado confirmado aunque falle el refresco posterior. */
  async perform(reason = ''): Promise<void> {
    const pending = this.pending();
    if (!pending || this.busy()) return;
    if (pending.kind === 'cancel' && !reason.trim()) {
      this.error.set('Escribe el motivo de cancelación.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      const id = pending.booking.id;
      if (pending.kind === 'checkIn') {
        const result = await this.api.checkIn(id);
        this.access.set(result);
        this.message.set(
          'Check-in registrado. Entrega los códigos de acceso antes de cerrar esta pantalla.',
        );
      } else if (pending.kind === 'checkOut') {
        const result = await this.api.checkOut(id);
        this.message.set(
          'Check-out registrado. Habitaciones enviadas a limpieza: ' +
            result.habitacionesEnLimpieza.join(', ') +
            '.',
        );
      } else if (pending.kind === 'confirm') {
        await this.api.confirm(id);
        this.message.set('Reserva confirmada con el anticipo validado por el hotel.');
      } else {
        await this.api.cancel(id, reason.trim());
        this.message.set('Reserva cancelada. Su historial se conserva.');
      }
      this.pending.set(null);
    } catch (error) {
      const failure = apiFailure(error);
      this.error.set(
        failure.status === 0
          ? 'No se recibió la respuesta. Consulta el estado antes de repetir la operación. Los códigos de check-in se entregan una sola vez.'
          : failure.message,
      );
      if (failure.status === 0) {
        this.pending.set(null);
        this.uncertain.set(true);
      }
      return;
    } finally {
      this.busy.set(false);
    }
    await this.load();
  }

  /** Retira de la memoria visual los códigos entregados; no los escribe en almacenamiento. */
  dismissAccess(): void {
    this.access.set(null);
  }
}
