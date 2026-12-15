import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal, viewChild, ElementRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { apiFailure } from '../../../../ContratosFrontend/api-error';
import {
  tableAreas,
  tableBookingStates,
  tableInterval,
  type AvailableTable,
  type TableBooking,
} from '../../../../ContratosFrontend/salon.models';
import { AuthSessionService } from '../core/auth/auth-session.service';
import { SalonApiService } from '../core/restaurante/salon-api.service';
import { Skeleton } from '../shared/skeleton/skeleton';
/** Reserva pública e historial propio, o agenda operativa del personal, con horarios de Costa Rica. */
@Component({
  selector: 'app-reservas-mesa',
  imports: [DatePipe, FormsModule, RouterLink, Skeleton],
  templateUrl: './reservas-mesa.html',
  styleUrls: [
    '../shared/explorer.css',
    '../shared/recepcion.css',
    '../shared/recepcion-layout.css',
    './reservas-mesa.css',
  ],
})
export class ReservasMesa {
  readonly operationDialog = viewChild<ElementRef<HTMLDialogElement>>('operationDialog');
  readonly auth = inject(AuthSessionService);
  private readonly api = inject(SalonApiService);
  readonly staff = inject(ActivatedRoute).snapshot.data['staff'] === true;
  readonly today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Costa_Rica' });
  readonly date = signal(this.today);
  readonly time = signal('18:00');
  readonly duration = signal(90);
  readonly people = signal(2);
  readonly notes = signal('');
  readonly selected = signal(0);
  readonly available = signal<AvailableTable[]>([]);
  readonly bookings = signal<TableBooking[]>([]);
  readonly searched = signal(false);
  readonly loading = signal(false);
  readonly searching = signal(false);
  readonly busy = signal(false);
  readonly uncertain = signal(false);
  readonly message = signal('');
  readonly error = signal('');
  readonly page = signal(1);
  readonly pending = signal<{ booking: TableBooking; kind: 'cancel' | 'arrive' | 'finish' } | null>(
    null,
  );
  readonly areas = tableAreas;
  readonly states = tableBookingStates;
  readonly interval = computed(() => tableInterval(this.date(), this.time(), this.duration()));
  /** Restaura la sesión antes de decidir si puede consultar el historial privado. */
  async ngOnInit(): Promise<void> {
    await this.auth.restore();
    if (this.auth.authenticated()) await this.load();
  }
  /** Invalida la selección al cambiar cualquier condición de disponibilidad. */
  resetSearch(): void {
    this.selected.set(0);
    this.available.set([]);
    this.searched.set(false);
  }
  /** Consulta disponibilidad sin descargar reservas privadas; la confirmación vuelve a verificarla. */
  async search(): Promise<void> {
    if (this.searching() || this.busy() || this.uncertain()) return;
    const interval = this.interval();
    this.error.set('');
    this.resetSearch();
    if (
      !interval ||
      new Date(interval.start).getTime() <= Date.now() ||
      !Number.isInteger(this.people()) ||
      this.people() < 1 ||
      this.people() > 255
    ) {
      this.error.set('Revisá la fecha futura, la hora y la cantidad de personas.');
      return;
    }
    this.searching.set(true);
    try {
      this.available.set(await this.api.available(interval.start, interval.end, this.people()));
      this.searched.set(true);
    } catch (error) {
      this.error.set(apiFailure(error).message);
    } finally {
      this.searching.set(false);
    }
  }
  /** Carga un bloque propio o la agenda del día usando límites UTC del horario de Costa Rica. */
  async load(): Promise<void> {
    if (this.loading() || this.busy() || !this.auth.authenticated()) return;
    this.loading.set(true);
    this.error.set('');
    this.pending.set(null);
    const start = this.staff && this.date() ? new Date(this.date() + 'T00:00:00-06:00') : null;
    try {
      this.bookings.set(
        await this.api.bookings(
          this.page(),
          !this.staff,
          start?.toISOString(),
          start ? new Date(start.getTime() + 86400000).toISOString() : undefined,
        ),
      );
    } catch (error) {
      this.bookings.set([]);
      this.error.set(apiFailure(error).message);
    } finally {
      this.loading.set(false);
    }
  }
  /** Confirma la mesa elegida con el cliente de la sesión; no pide IDs al visitante. */
  async reserve(): Promise<void> {
    const interval = this.interval(),
      client = this.auth.profile()?.clienteId;
    if (
      this.busy() ||
      this.uncertain() ||
      !client ||
      !interval ||
      !this.available().some((t) => t.id === this.selected())
    )
      return;
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      const result = await this.api.reserve({
        mesaId: this.selected(),
        clienteId: client,
        fechaInicioUtc: interval.start,
        fechaFinUtc: interval.end,
        cantidadPersonas: this.people(),
        observaciones: this.notes().trim() || null,
      });
      this.message.set('Mesa reservada. Reserva #' + result.reservacionMesaId + '.');
      this.resetSearch();
      this.notes.set('');
    } catch (error) {
      const failure = apiFailure(error);
      this.error.set(failure.message);
      if (failure.status === 0 || failure.status >= 500) this.uncertain.set(true);
      else this.resetSearch();
      return;
    } finally {
      this.busy.set(false);
    }
    await this.load();
  }
  /** Prepara una acción visible sin escribir hasta que el usuario la confirme. */
  prepare(booking: TableBooking, kind: 'cancel' | 'arrive' | 'finish'): void {
    if (!this.busy() && !this.uncertain()) {
      this.pending.set({ booking, kind });
      this.operationDialog()?.nativeElement.showModal?.();
    }
  }
  /** Aplica llegada, cancelación o finalización y conserva los errores de negocio del servidor. */
  async perform(): Promise<void> {
    const pending = this.pending();
    if (!pending || this.busy() || this.uncertain()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      if (pending.kind === 'cancel') await this.api.cancel(pending.booking.reservacionMesaId);
      else
        await this.api.service(
          pending.booking.reservacionMesaId,
          pending.kind === 'arrive' ? 2 : 4,
          pending.booking.estado,
        );
      this.message.set(
        pending.kind === 'cancel'
          ? 'Reserva cancelada.'
          : pending.kind === 'arrive'
            ? 'Llegada registrada. Ya podés tomar la comanda.'
            : 'Visita finalizada. Mesa liberada.',
      );
      this.pending.set(null);
      this.operationDialog()?.nativeElement.close?.();
    } catch (error) {
      const failure = apiFailure(error);
      this.error.set(failure.message);
      if (failure.status === 0 || failure.status >= 500) this.uncertain.set(true);
      return;
    } finally {
      this.busy.set(false);
    }
    await this.load();
  }
  /** Comprueba la posibilidad temporal sin sustituir las validaciones del servidor. */
  future(booking: TableBooking): boolean {
    return new Date(booking.fechaInicioUtc).getTime() > Date.now();
  }
  /** La llegada se ofrece solamente durante la ventana reservada. */
  current(booking: TableBooking): boolean {
    return !this.future(booking) && new Date(booking.fechaFinUtc).getTime() > Date.now();
  }
  /** Navega entre bloques de veinte reservas. */
  paginate(delta: number): void {
    this.page.update((p) => Math.max(1, p + delta));
    void this.load();
  }
}
