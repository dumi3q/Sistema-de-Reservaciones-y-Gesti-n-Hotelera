import { normalizeReceptionSearch } from '../core/recepcion/recepcion-search';
import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import type {
  BookingRequest,
  CatalogRoom,
  HotelQuote,
} from '../../../../ContratosFrontend/hospedaje.models';
import { hotelDay } from '../../../../ContratosFrontend/hospedaje.models';
import type { HotelClient } from '../../../../ContratosFrontend/recepcion.models';
import { apiFailure } from '../../../../ContratosFrontend/api-error';
import { HospedajeApiService } from '../core/hospedaje/hospedaje-api.service';
import { RecepcionApiService } from '../core/recepcion/recepcion-api.service';
import { Skeleton } from '../shared/skeleton/skeleton';

/** Formulario de alta y edición administrativa, con cotización real antes de guardar. */
@Component({
  selector: 'app-editar-reserva',
  imports: [CurrencyPipe, FormsModule, RouterLink, Skeleton],
  templateUrl: './editar-reserva.html',
  styleUrls: [
    '../shared/explorer.css',
    '../shared/recepcion.css',
    '../shared/recepcion-layout.css',
    './editar-reserva.css',
  ],
})
export class EditarReserva {
  private readonly api = inject(RecepcionApiService);
  private readonly hotel = inject(HospedajeApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly id = Number(this.route.snapshot.paramMap.get('id'));
  readonly clients = signal<HotelClient[]>([]);
  readonly rooms = signal<CatalogRoom[]>([]);
  readonly loading = signal(true);
  readonly searching = signal(false);
  readonly quoting = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly quote = signal<HotelQuote | null>(null);
  readonly quoteKey = signal('');
  readonly availableIds = signal<Set<number>>(new Set());
  readonly originalIds = signal<Set<number>>(new Set());
  readonly searched = signal(false);
  readonly editable = signal(true);
  readonly today = hotelDay();
  clientFilter = '';
  roomId = 0;
  adults = 1;
  children = 0;
  draft: BookingRequest = {
    clienteId: Number(this.route.snapshot.queryParamMap.get('cliente')) || 0,
    fechaInicio: hotelDay(1),
    fechaFin: hotelDay(3),
    observaciones: null,
    habitaciones: [],
  };
  readonly candidates = computed(() =>
    this.rooms().filter(
      (r) =>
        (this.availableIds().has(r.id) || this.originalIds().has(r.id)) &&
        !this.draft.habitaciones.some((h) => h.habitacionId === r.id),
    ),
  );

  /** Carga catálogos y recupera la reserva; conserva los acompañantes registrados. */
  async ngOnInit(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const [clients, catalog] = await Promise.all([this.api.clients(), this.hotel.catalog()]);
      this.clients.set(clients);
      this.rooms.set(catalog.habitaciones);
      if (this.id) {
        const booking = await this.api.booking(this.id);
        this.editable.set(booking.estado === 1 || booking.estado === 2);
        this.draft = {
          clienteId: booking.clienteId,
          fechaInicio: booking.fechaInicio,
          fechaFin: booking.fechaFin,
          observaciones: booking.observaciones ?? null,
          habitaciones: booking.habitaciones.map((h) => ({
            habitacionId: h.habitacionId,
            adultos: h.adultos,
            ninos: h.ninos,
            huespedes: h.huespedes?.map((g) => ({ ...g })),
          })),
        };
        this.originalIds.set(new Set(booking.habitaciones.map((h) => h.habitacionId)));
      } else {
        const params = this.route.snapshot.queryParamMap;
        if (params.get('entrada')) this.draft.fechaInicio = params.get('entrada')!;
        if (params.get('salida')) this.draft.fechaFin = params.get('salida')!;
        const room = this.rooms().find((h) => h.id === Number(params.get('habitacion')));
        if (room)
          this.draft.habitaciones = [
            { habitacionId: room.id, adultos: Number(params.get('adultos')) || 1, ninos: 0 },
          ];
      }
    } catch (error) {
      this.error.set(apiFailure(error).message);
    } finally {
      this.loading.set(false);
    }
  }

  /** Devuelve un cuerpo nuevo para no enviar datos auxiliares ni resultados de cotización. */
  request(): BookingRequest {
    return {
      clienteId: Number(this.draft.clienteId),
      fechaInicio: this.draft.fechaInicio,
      fechaFin: this.draft.fechaFin,
      observaciones: this.draft.observaciones?.trim() || null,
      habitaciones: this.draft.habitaciones.map((h) => ({
        ...h,
        adultos: Number(h.adultos),
        ninos: Number(h.ninos),
      })),
    };
  }

  /** Invalida la cotización después de cambiar los datos que se guardarán. */
  changed(): void {
    this.quote.set(null);
    this.quoteKey.set('');
  }

  /** Filtra el selector de clientes sin solicitar de nuevo todo el directorio. */
  filteredClients(): HotelClient[] {
    const filter = normalizeReceptionSearch(this.clientFilter);
    return this.clients().filter(
      (c) =>
        (c.activo || (this.id > 0 && c.id === this.draft.clienteId)) &&
        normalizeReceptionSearch(
          c.nombres + ' ' + c.apellidos + ' ' + (c.numeroDocumento ?? ''),
        ).includes(filter),
    );
  }

  /** Muestra una identificación comercial, evitando exponer solo el id interno. */
  roomName(id: number): string {
    const room = this.rooms().find((r) => r.id === id);
    return room ? room.edificioCodigo + '-' + room.numero + ' · ' + room.tipo : 'Habitación ' + id;
  }

  /** Consulta habitaciones para las fechas y la capacidad de la habitación que se quiere añadir. */
  async search(): Promise<void> {
    if (this.searching()) return;
    this.searching.set(true);
    this.error.set('');
    this.availableIds.set(new Set());
    this.searched.set(false);
    this.roomId = 0;
    try {
      const results = await this.hotel.search({
        start: this.draft.fechaInicio,
        end: this.draft.fechaFin,
        guests: Number(this.adults),
        children: Number(this.children),
      });
      this.availableIds.set(new Set(results.map((h) => h.habitacionId)));
      this.searched.set(true);
    } catch (error) {
      this.error.set(apiFailure(error).message);
    } finally {
      this.searching.set(false);
    }
  }

  /** Añade una habitación sin repetirla; las capacidades se revalidan al cotizar. */
  addRoom(): void {
    if (!this.roomId || this.draft.habitaciones.some((h) => h.habitacionId === Number(this.roomId)))
      return;
    this.draft.habitaciones = [
      ...this.draft.habitaciones,
      {
        habitacionId: Number(this.roomId),
        adultos: Number(this.adults),
        ninos: Number(this.children),
      },
    ];
    this.roomId = 0;
    this.changed();
    this.availableIds.set(new Set(this.availableIds()));
  }

  /** Retira solo la habitación indicada y conserva la información de las restantes. */
  removeRoom(id: number): void {
    this.draft.habitaciones = this.draft.habitaciones.filter((h) => h.habitacionId !== id);
    this.changed();
    this.availableIds.set(new Set(this.availableIds()));
  }

  /** Revisa los campos básicos antes de enviar cantidades que el contrato exige como enteros. */
  private valid(request: BookingRequest): boolean {
    return (
      Number.isInteger(request.clienteId) &&
      request.clienteId > 0 &&
      /^\d{4}-\d{2}-\d{2}$/.test(request.fechaInicio) &&
      /^\d{4}-\d{2}-\d{2}$/.test(request.fechaFin) &&
      request.fechaInicio >= this.today &&
      request.fechaInicio < request.fechaFin &&
      request.habitaciones.length > 0 &&
      new Set(request.habitaciones.map((h) => h.habitacionId)).size ===
        request.habitaciones.length &&
      request.habitaciones.every(
        (h) =>
          Number.isInteger(h.habitacionId) &&
          h.habitacionId > 0 &&
          Number.isInteger(h.adultos) &&
          h.adultos >= 1 &&
          h.adultos <= 255 &&
          Number.isInteger(h.ninos) &&
          h.ninos >= 0 &&
          h.ninos <= 255,
      )
    );
  }

  /** Cotiza sin guardar; al editar excluye las noches propias mediante la ruta autorizada. */
  async calculate(): Promise<void> {
    if (this.quoting() || !this.editable()) return;
    const candidate = this.request();
    if (!this.valid(candidate)) {
      this.error.set(
        'Revisa el cliente, las fechas y las cantidades enteras de adultos y niños por habitación.',
      );
      return;
    }
    this.quoting.set(true);
    this.error.set('');
    this.quote.set(null);
    const request = candidate,
      key = JSON.stringify(request);
    try {
      const quote = await this.api.quote(request, this.id || undefined);
      if (key !== JSON.stringify(this.request())) {
        this.error.set('Los datos cambiaron. Vuelve a cotizar.');
        return;
      }
      this.quote.set(quote);
      this.quoteKey.set(key);
    } catch (error) {
      this.error.set(apiFailure(error).message);
    } finally {
      this.quoting.set(false);
    }
  }

  /** Guarda únicamente la selección cotizada; el backend vuelve a comprobar disponibilidad y tarifas. */
  async save(): Promise<void> {
    if (this.saving() || !this.editable()) return;
    const request = this.request();
    if (!this.quote() || this.quoteKey() !== JSON.stringify(request)) {
      this.error.set('Actualiza la cotización antes de guardar.');
      return;
    }
    this.saving.set(true);
    this.error.set('');
    try {
      const result = this.id
        ? await this.api.update(this.id, request)
        : await this.api.create(request);
      await this.router.navigate(['/explorar/reservaciones'], {
        queryParams: { reserva: result.id },
      });
    } catch (error) {
      this.error.set(apiFailure(error).message);
    } finally {
      this.saving.set(false);
    }
  }
}
