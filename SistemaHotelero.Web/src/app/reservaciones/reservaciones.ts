import { normalizeReceptionSearch } from '../core/recepcion/recepcion-search';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { apiFailure } from '../../../../ContratosFrontend/api-error';
import { bookingStatus } from '../../../../ContratosFrontend/hospedaje.models';
import type { HotelBooking } from '../../../../ContratosFrontend/hospedaje.models';
import type { BookingHistory, HotelClient } from '../../../../ContratosFrontend/recepcion.models';
import { AuthSessionService } from '../core/auth/auth-session.service';
import { RecepcionApiService } from '../core/recepcion/recepcion-api.service';
import { RecepcionOperationsFacade } from '../core/recepcion/recepcion-operations.facade';
import { ContactoCliente } from '../shared/contacto-cliente/contacto-cliente';
import { RecepcionOperacion } from '../shared/recepcion-operacion/recepcion-operacion';
import { Skeleton } from '../shared/skeleton/skeleton';

/** Listado operativo y detalle de reservas reales; coordina las operaciones de recepción con su fachada. */
@Component({
  selector: 'app-reservaciones',
  providers: [RecepcionOperationsFacade],
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    RouterLink,
    ContactoCliente,
    RecepcionOperacion,
    Skeleton,
  ],
  templateUrl: './reservaciones.html',
  styleUrls: [
    '../shared/explorer.css',
    '../shared/recepcion.css',
    '../shared/recepcion-layout.css',
  ],
})
export class Reservaciones {
  readonly ops = inject(RecepcionOperationsFacade);
  readonly auth = inject(AuthSessionService);
  private readonly api = inject(RecepcionApiService);
  private readonly route = inject(ActivatedRoute);
  readonly query = signal(this.route.snapshot.queryParamMap.get('buscar') ?? '');
  readonly statusFilter = signal('active');
  readonly status = bookingStatus;
  readonly selected = signal<HotelBooking | null>(null);
  readonly client = signal<HotelClient | null>(null);
  readonly history = signal<BookingHistory[]>([]);
  readonly detailLoading = signal(false);
  readonly page = signal(1);
  private selectionGeneration = 0;
  readonly filtered = computed(() =>
    this.ops.bookings().filter((b) => {
      const filter = this.statusFilter();
      return (
        (filter === 'all' || (filter === 'active' ? b.estado <= 3 : b.estado === Number(filter))) &&
        normalizeReceptionSearch(
          [b.codigo, b.clienteNombre, ...b.habitaciones.map((h) => h.habitacion)].join(' '),
        ).includes(normalizeReceptionSearch(this.query()))
      );
    }),
  );
  readonly rows = computed(() => this.filtered().slice((this.page() - 1) * 15, this.page() * 15));
  readonly pages = computed(() => Math.max(1, Math.ceil(this.filtered().length / 15)));

  /** Recarga el detalle tras una operación sin volver a ejecutar la acción registrada. */
  constructor() {
    effect(() => {
      this.ops.revision();
      untracked(() => {
        this.page.set(Math.min(this.page(), this.pages()));
        const id = this.selected()?.id;
        if (id) void this.open(id);
      });
    });
  }

  /** Carga el listado y recupera una selección procedente de la ficha de cliente. */
  async ngOnInit(): Promise<void> {
    await this.ops.load();
    const id = Number(this.route.snapshot.queryParamMap.get('reserva'));
    if (id) await this.open(id);
  }

  /** Recupera detalle, contacto e historial; descarta respuestas de una selección anterior. */
  async open(id: number): Promise<void> {
    const generation = ++this.selectionGeneration;
    this.detailLoading.set(true);
    this.selected.set(null);
    this.client.set(null);
    this.history.set([]);
    this.ops.error.set('');
    try {
      const [booking, history] = await Promise.all([this.api.booking(id), this.api.history(id)]);
      if (generation !== this.selectionGeneration) return;
      this.selected.set(booking);
      this.history.set(history);
      if (this.auth.can('Clientes.Gestionar')) {
        const client = await this.api.client(booking.clienteId);
        if (generation === this.selectionGeneration) this.client.set(client);
      }
    } catch (error) {
      if (generation === this.selectionGeneration) this.ops.error.set(apiFailure(error).message);
    } finally {
      if (generation === this.selectionGeneration) this.detailLoading.set(false);
    }
  }

  /** Vuelve a consultar estados después de una operación o una respuesta perdida. */
  async refresh(): Promise<void> {
    await this.ops.load();
  }

  /** Aplica un filtro sin conservar una página fuera de su nuevo resultado. */
  filter(status: string): void {
    this.statusFilter.set(status);
    this.page.set(1);
  }
}
