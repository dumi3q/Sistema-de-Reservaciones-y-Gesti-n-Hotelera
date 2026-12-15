import { CurrencyPipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonFooter,
  IonTitle,
  IonToolbar,
  IonSearchbar,
  IonTextarea,
} from '@ionic/angular';

import type { OrderQuote, RestaurantDish } from '../../../../ContratosFrontend/restaurante.models';
import { RestaurantApiService } from '../core/restaurante/restaurant-api.service';
import { RestaurantStateService } from '../core/restaurante/restaurant-state.service';
import { ViewStateComponent } from '../shared/view-state/view-state.component';
/** Borrador de una visita real; el servidor resuelve cliente y cuenta después de confirmar. */
@Component({
  selector: 'app-waiter-compose',
  providers: [RestaurantStateService],
  imports: [
    CurrencyPipe,
    RouterLink,
    ViewStateComponent,
    IonBackButton,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonFooter,
    IonTitle,
    IonToolbar,
    IonSearchbar,
    IonTextarea,
  ],
  templateUrl: './waiter-compose.page.html',
  styleUrl: './waiter-compose.page.scss',
})
export class WaiterComposePage {
  readonly state = inject(RestaurantStateService);
  private readonly api = inject(RestaurantApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  readonly id = computed(() => Number(this.params().get('id')));
  readonly table = computed(() => this.state.map()?.mesas.find((t) => t.id === this.id()));
  readonly quantities = signal<Record<number, number>>({});
  readonly notes = signal('');
  readonly lineNotes = signal<Record<number, string>>({});
  readonly search = signal('');
  private active = true;
  private readonly priced = signal<{ key: string; quote: OrderQuote } | null>(null);
  readonly details = computed(() =>
    Object.entries(this.quantities())
      .filter(([, n]) => n > 0)
      .map(([id, n]) => ({ platilloId: +id, cantidad: n, instrucciones: this.lineNotes()[+id]?.trim() || null })),
  );
  readonly count = computed(() => this.details().reduce((s, l) => s + l.cantidad, 0));
  readonly key = computed(() =>
    JSON.stringify([
      this.id(),
      this.table()?.reservacionMesaId,
      this.details(),
      this.notes(),
      this.state.menu().map((d) => [d.id, d.precio, d.disponible]),
    ]),
  );
  readonly quote = computed(() => (this.priced()?.key === this.key() ? this.priced()!.quote : null));
  readonly dishes = computed(() =>
    this.state
      .menu()
      .filter((d) =>
        (d.nombre + ' ' + d.categoriaNombre).toLocaleLowerCase().includes(this.search().toLocaleLowerCase()),
      ),
  );
  readonly unavailable = computed(() =>
    this.details().some((l) => !this.state.menu().some((d) => d.id === l.platilloId && d.disponible && d.precio > 0)),
  );
  constructor() {
    effect(() => {
      this.state.revision();
      untracked(() => this.clear());
    });
  }
  /** Revalida la visita al volver, sin reutilizar una mesa cerrada. */
  ionViewWillEnter(): void {
    this.active = true;
    void this.load();
  }
  /** Evita cambiar de pantalla al completar un envío después de que el trabajador haya salido. */
  ionViewWillLeave(): void {
    this.active = false;
  }
  /** Actualiza carta y visita conservando el borrador en memoria de esta pantalla. */
  async load(): Promise<void> {
    if (this.state.busy() || this.state.loading()) return;
    this.state.map.set(null);
    const result = await this.state.read(async () => {
      const [map, menu] = await Promise.all([this.api.map(), this.api.menu()]);
      return { map, menu };
    });
    if (result) {
      this.state.map.set(result.map);
      this.state.menu.set(result.menu);
    }
  }
  /** Ajusta cantidades acotadas y fuerza una nueva cotización. */
  adjust(dish: RestaurantDish, delta: number): void {
    if (
      this.state.busy() ||
      this.state.loading() ||
      this.state.uncertain() ||
      (delta > 0 && (!dish.disponible || dish.precio <= 0))
    )
      return;
    this.quantities.update((q) => ({ ...q, [dish.id]: Math.max(0, Math.min(99, (q[dish.id] ?? 0) + delta)) }));
  }
  /** Mantiene las notas de cocina de cada platillo dentro del límite del contrato. */
  note(id: number, text: string): void {
    if (this.state.busy() || this.state.uncertain()) return;
    this.lineNotes.update((n) => ({ ...n, [id]: text.slice(0, 300) }));
  }
  /** Calcula impuestos sin crear el pedido o abrir una cuenta. */
  async price(): Promise<void> {
    if (this.state.uncertain() || !this.count() || this.unavailable()) return;
    const key = this.key();
    this.priced.set(null);
    const quote = await this.state.read(() => this.api.quote(this.details()));
    if (quote && key === this.key()) this.priced.set({ key, quote });
  }
  /** Envía una sola vez y exige revisar los pedidos si se pierde la respuesta. */
  async send(): Promise<void> {
    const table = this.table(),
      quote = this.quote();
    if (!table?.reservacionMesaId || table.estado === 'Reservada' || !quote || this.unavailable()) return;
    const result = await this.state.write(
      () => this.api.createTable(table.reservacionMesaId!, this.details(), this.notes().trim() || null, quote.total),
      'Comanda enviada.',
      false,
    );
    if (result) {
      this.clear();
      if (this.active) await this.router.navigate(['/app/waiter/orders', result.value.id]);
    } else this.priced.set(null);
  }
  /** Descarta el borrador, sin cancelar una comanda ya registrada en el servidor. */
  clear(): void {
    this.quantities.set({});
    this.lineNotes.set({});
    this.notes.set('');
    this.priced.set(null);
    this.state.uncertain.set(false);
  }
}
