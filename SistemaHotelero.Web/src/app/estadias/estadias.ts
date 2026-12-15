import { normalizeReceptionSearch } from '../core/recepcion/recepcion-search';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { bookingStatus, hotelDay } from '../../../../ContratosFrontend/hospedaje.models';
import type { HotelBooking } from '../../../../ContratosFrontend/hospedaje.models';
import { RecepcionOperationsFacade } from '../core/recepcion/recepcion-operations.facade';
import { RecepcionOperacion } from '../shared/recepcion-operacion/recepcion-operacion';
import { Skeleton } from '../shared/skeleton/skeleton';

/** Recepción diaria basada en reservas y estadías reales, con confirmación explícita de ingresos y salidas. */
@Component({
  selector: 'app-estadias',
  providers: [RecepcionOperationsFacade],
  imports: [CurrencyPipe, DatePipe, FormsModule, RouterLink, RecepcionOperacion, Skeleton],
  templateUrl: './estadias.html',
  styleUrls: [
    '../shared/explorer.css',
    '../shared/recepcion.css',
    '../shared/recepcion-layout.css',
  ],
})
export class Estadias {
  readonly ops = inject(RecepcionOperationsFacade);
  private readonly params = inject(ActivatedRoute).snapshot.queryParamMap;
  readonly date = signal(this.params.get('fecha') ?? hotelDay());
  readonly tab = signal<'llegadas' | 'alojados' | 'salidas'>(
    this.params.get('vista') === 'salidas' ? 'salidas' : 'llegadas',
  );
  readonly query = signal('');
  readonly page = signal(1);
  readonly status = bookingStatus;
  readonly groups = computed(() => {
    const date = this.date(),
      bookings = this.ops.bookings();
    return {
      llegadas: bookings.filter(
        (b) => (b.estado === 1 || b.estado === 2) && b.fechaInicio <= date && date < b.fechaFin,
      ),
      alojados: bookings.filter((b) => b.estado === 3),
      salidas: bookings.filter((b) => b.estado === 3 && b.fechaFin <= date),
    };
  });
  readonly filtered = computed(() =>
    this.groups()[this.tab()].filter((b) =>
      normalizeReceptionSearch(
        [b.codigo, b.clienteNombre, ...b.habitaciones.map((h) => h.habitacion)].join(' '),
      ).includes(normalizeReceptionSearch(this.query())),
    ),
  );
  readonly rows = computed(() => this.filtered().slice((this.page() - 1) * 12, this.page() * 12));
  readonly pages = computed(() => Math.max(1, Math.ceil(this.filtered().length / 12)));

  /** Conserva una página válida cuando una salida reduce el número de registros. */
  constructor() {
    effect(() => {
      this.ops.revision();
      untracked(() => this.page.set(Math.min(this.page(), this.pages())));
    });
  }

  /** Consulta ambos conjuntos sin reconstruir estados a partir de datos de prueba. */
  async ngOnInit(): Promise<void> {
    await this.ops.load(true);
  }

  /** Cambia el tablero diario sin provocar navegación ni reiniciar el tamaño del contenedor. */
  select(tab: 'llegadas' | 'alojados' | 'salidas'): void {
    this.tab.set(tab);
    this.page.set(1);
  }

  /** Obtiene la hora real de ingreso registrada para esa reserva, cuando existe una estadía activa. */
  checkInDate(booking: HotelBooking): string | null {
    return this.ops.stays().find((s) => s.reservacionId === booking.id)?.checkInRealUtc ?? null;
  }
}
