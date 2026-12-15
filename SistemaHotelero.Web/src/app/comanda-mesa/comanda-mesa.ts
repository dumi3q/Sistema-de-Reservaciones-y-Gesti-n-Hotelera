import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { apiFailure } from '../../../../ContratosFrontend/api-error';
import {
  type RestaurantDish,
  type RestaurantOrder,
  type OrderQuote,
  orderStates,
} from '../../../../ContratosFrontend/restaurante.models';
import type { SalonTable } from '../../../../ContratosFrontend/salon.models';
import { RestauranteApiService } from '../core/restaurante/restaurante-api.service';
import { SalonApiService } from '../core/restaurante/salon-api.service';
import { Skeleton } from '../shared/skeleton/skeleton';
/** Comanda del personal separada del carrito del huésped; nunca solicita IDs de cuenta o cliente. */
@Component({
  selector: 'app-comanda-mesa',
  imports: [CurrencyPipe, FormsModule, RouterLink, Skeleton],
  templateUrl: './comanda-mesa.html',
  styleUrls: [
    '../shared/explorer.css',
    '../shared/recepcion.css',
    '../shared/recepcion-layout.css',
    './comanda-mesa.css',
  ],
})
export class ComandaMesa {
  private readonly api = inject(RestauranteApiService);
  private readonly salon = inject(SalonApiService);
  readonly reservationId = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  readonly table = signal<SalonTable | null>(null);
  readonly menu = signal<RestaurantDish[]>([]);
  readonly orders = signal<RestaurantOrder[]>([]);
  readonly quantities = signal<Record<number, number>>({});
  readonly notes = signal('');
  readonly lineNotes = signal<Record<number, string>>({});
  readonly query = signal('');
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly uncertain = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly states = orderStates;
  readonly page = signal(1);
  private readonly priced = signal<{ key: string; quote: OrderQuote } | null>(null);
  readonly dishes = computed(() =>
    this.menu().filter((d) =>
      (d.nombre + ' ' + d.categoriaNombre)
        .toLocaleLowerCase()
        .includes(this.query().toLocaleLowerCase()),
    ),
  );
  readonly details = computed(() =>
    Object.entries(this.quantities())
      .filter(([, n]) => n > 0)
      .map(([id, n]) => ({
        platilloId: +id,
        cantidad: n,
        instrucciones: this.lineNotes()[+id]?.trim() || null,
      })),
  );
  readonly key = computed(() =>
    JSON.stringify([
      this.details(),
      this.notes(),
      this.menu().map((d) => [d.id, d.precio, d.disponible]),
    ]),
  );
  readonly quote = computed(() =>
    this.priced()?.key === this.key() ? this.priced()!.quote : null,
  );
  readonly unavailable = computed(() =>
    this.details().some(
      (l) => !this.menu().some((d) => d.id === l.platilloId && d.disponible && d.precio > 0),
    ),
  );
  /** Carga la visita, la carta y el bloque de pedidos de esa reserva. */
  ngOnInit(): void {
    void this.load();
  }
  async load(): Promise<void> {
    if (this.loading() || this.busy()) return;
    this.loading.set(true);
    this.error.set('');
    try {
      const [map, menu, orders] = await Promise.all([
        this.salon.map(),
        this.api.menu(),
        this.api.orders(2, this.page(), undefined, false, this.reservationId),
      ]);
      this.table.set(
        map.mesas.find(
          (t) => t.reservacionMesaId === this.reservationId && t.estado !== 'Reservada',
        ) ?? null,
      );
      this.menu.set(menu);
      this.orders.set(orders);
    } catch (error) {
      this.table.set(null);
      this.error.set(apiFailure(error).message);
    } finally {
      this.loading.set(false);
    }
  }
  /** Cambia cantidades sin tocar los pedidos ya enviados. */
  adjust(dish: RestaurantDish, delta: number): void {
    if (this.busy() || this.uncertain() || (delta > 0 && (!dish.disponible || dish.precio <= 0)))
      return;
    this.quantities.update((q) => ({
      ...q,
      [dish.id]: Math.max(0, Math.min(99, (q[dish.id] ?? 0) + delta)),
    }));
  }
  /** Conserva las indicaciones de cocina por platillo dentro del límite del contrato. */
  note(id: number, text: string): void {
    this.lineNotes.update((n) => ({ ...n, [id]: text.slice(0, 300) }));
  }
  /** La cotización no crea una cuenta ni envía una orden a cocina. */
  async price(): Promise<void> {
    if (this.busy() || this.uncertain() || !this.details().length || this.unavailable()) return;
    const key = this.key();
    this.busy.set(true);
    this.error.set('');
    try {
      const quote = await this.api.quote(this.details());
      if (key === this.key()) this.priced.set({ key, quote });
    } catch (error) {
      this.error.set(apiFailure(error).message);
    } finally {
      this.busy.set(false);
    }
  }
  /** Confirma una escritura, sin reintentos automáticos si su respuesta se pierde. */
  async submit(): Promise<void> {
    const quote = this.quote();
    if (!quote || !this.table() || this.busy() || this.uncertain()) return;
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      const order = await this.api.createTable(
        this.reservationId,
        this.details(),
        this.notes().trim() || null,
        quote.total,
      );
      this.message.set(
        'Comanda #' +
          order.id +
          ' enviada. Cuenta #' +
          order.cuentaId +
          '. El cargo se registra al entregar.',
      );
      this.clear();
    } catch (error) {
      const failure = apiFailure(error);
      this.error.set(failure.message);
      this.priced.set(null);
      if (failure.status === 0 || failure.status >= 500) this.uncertain.set(true);
      return;
    } finally {
      this.busy.set(false);
    }
    await this.load();
  }
  /** Descarta el borrador después de revisar el resultado desconocido en el listado real. */
  clear(): void {
    this.quantities.set({});
    this.lineNotes.set({});
    this.notes.set('');
    this.priced.set(null);
    this.uncertain.set(false);
  }
  /** Consulta más pedidos de esta visita sin cambiar de mesa. */
  paginate(delta: number): void {
    this.page.update((p) => Math.max(1, p + delta));
    void this.load();
  }
}
