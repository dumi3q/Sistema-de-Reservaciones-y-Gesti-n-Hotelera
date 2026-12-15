import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { AuthSessionService } from '../auth/auth-session.service';
import { RestauranteApiService } from './restaurante-api.service';
import { apiFailure } from '../../../../../ContratosFrontend/api-error';
import type {
  RestaurantDish,
  OrderLineRequest,
  OrderQuote,
  RoomOrderStay,
  RestaurantOrderDetail,
} from '../../../../../ContratosFrontend/restaurante.models';

interface CartLine {
  id: number;
  nombre: string;
  cantidad: number;
  instrucciones: string;
}
/** Borrador en memoria compartido por menú y carrito; las escrituras pasan por RestauranteApiService. */
@Injectable({ providedIn: 'root' })
export class RoomOrderCartService {
  private readonly api = inject(RestauranteApiService);
  private readonly auth = inject(AuthSessionService);
  readonly menu = signal<RestaurantDish[]>([]);
  readonly lines = signal<CartLine[]>([]);
  readonly stayId = signal(0);
  readonly instructions = signal('');
  readonly editing = signal<RestaurantOrderDetail | null>(null);
  readonly busy = signal(false);
  readonly uncertain = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  private readonly priced = signal<{ fingerprint: string; value: OrderQuote } | null>(null);
  private owner: number | null = null;
  private generation = 0;
  readonly count = computed(() => this.lines().reduce((sum, line) => sum + line.cantidad, 0));
  readonly rows = computed(() =>
    this.lines().map((line) => ({ ...line, dish: this.menu().find((d) => d.id === line.id) })),
  );
  readonly subtotal = computed(() =>
    this.rows().reduce((sum, line) => sum + (line.dish?.precio ?? 0) * line.cantidad, 0),
  );
  readonly unavailable = computed(() =>
    this.rows().some((line) => !line.dish?.disponible || !(line.dish.precio > 0)),
  );
  readonly fingerprint = computed(() =>
    JSON.stringify({
      lines: this.lines(),
      prices: this.rows().map((l) => [l.id, l.dish?.precio, l.dish?.disponible]),
      stay: this.stayId(),
      instructions: this.instructions(),
      edit: this.editing()?.id,
    }),
  );
  readonly quote = computed(() =>
    this.priced()?.fingerprint === this.fingerprint() ? this.priced()!.value : null,
  );

  constructor() {
    // Se permite conservar una selección anónima al iniciar sesión; salir o cambiar de cuenta elimina el borrador.
    effect(() => {
      const id = this.auth.profile()?.id ?? null;
      untracked(() => {
        if (this.owner !== null && this.owner !== id) this.reset();
        this.owner = id;
      });
    });
  }
  /** Actualiza el catálogo sin reemplazar silenciosamente cantidades o notas del borrador. */
  async loadMenu(): Promise<void> {
    this.menu.set(await this.api.menu());
  }
  /** Ajusta cantidades acotadas y mantiene visibles las líneas agotadas hasta que el cliente las quite. */
  adjust(id: number, delta: number): void {
    if (this.busy() || this.uncertain()) return;
    const dish = this.menu().find((d) => d.id === id),
      old = this.lines().find((l) => l.id === id);
    if (delta > 0 && (!dish?.disponible || !(dish.precio > 0))) return;
    const quantity = Math.max(0, Math.min(99, (old?.cantidad ?? 0) + delta));
    this.lines.update((lines) =>
      old
        ? lines
            .map((l) => (l.id === id ? { ...l, cantidad: quantity } : l))
            .filter((l) => l.cantidad > 0)
        : quantity && dish
          ? [...lines, { id, nombre: dish.nombre, cantidad: quantity, instrucciones: '' }]
          : lines,
    );
    this.error.set('');
  }
  /** Conserva indicaciones por platillo dentro del límite del contrato. */
  note(id: number, value: string): void {
    if (this.busy() || this.uncertain()) return;
    this.lines.update((lines) =>
      lines.map((l) => (l.id === id ? { ...l, instrucciones: value.slice(0, 300) } : l)),
    );
  }
  /** Forma un contrato de cantidades sin enviar precios calculados en Angular. */
  details(): OrderLineRequest[] {
    return this.lines().map((l) => ({
      platilloId: l.id,
      cantidad: l.cantidad,
      instrucciones: l.instrucciones.trim() || null,
    }));
  }
  /** Cotiza el borrador exacto y descarta la respuesta si el cliente lo cambió durante la consulta. */
  async price(): Promise<void> {
    if (this.busy() || this.uncertain() || !this.count() || this.unavailable()) return;
    const fingerprint = this.fingerprint(),
      generation = this.generation;
    this.busy.set(true);
    this.error.set('');
    this.priced.set(null);
    try {
      const value = await this.api.quote(this.details(), this.editing()?.id);
      if (generation === this.generation && fingerprint === this.fingerprint())
        this.priced.set({ fingerprint, value });
    } catch (error) {
      if (generation === this.generation) this.error.set(apiFailure(error).message);
    } finally {
      if (generation === this.generation) this.busy.set(false);
    }
  }
  /** Confirma una única escritura con el total aceptado; no reintenta respuestas perdidas. */
  async submit(stays: RoomOrderStay[]): Promise<boolean> {
    const quote = this.quote(),
      edit = this.editing(),
      stay = stays.find((s) => s.estadiaId === this.stayId());
    if (this.busy() || this.uncertain() || !quote || this.unavailable() || (!edit && !stay))
      return false;
    const generation = this.generation;
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      let id = edit?.id;
      if (edit)
        await this.api.edit(
          edit.id,
          this.details(),
          this.instructions().trim() || null,
          quote.total,
        );
      else
        id = (
          await this.api.create({
            clienteId: stay!.clienteId,
            cuentaId: stay!.cuentaId,
            estadiaId: stay!.estadiaId,
            modalidad: 1,
            ubicacionEntrega: `${stay!.edificio} · Habitación ${stay!.habitacion}`.slice(0, 100),
            instrucciones: this.instructions().trim() || null,
            totalEsperado: quote.total,
            detalles: this.details(),
          })
        ).id;
      if (generation !== this.generation) return false;
      this.lines.set([]);
      this.editing.set(null);
      this.instructions.set('');
      this.priced.set(null);
      this.message.set(
        `Pedido #${id} ${edit ? 'actualizado' : 'enviado'}. El cargo se registra al entregar.`,
      );
      return true;
    } catch (error) {
      if (generation !== this.generation) return false;
      const failure = apiFailure(error);
      this.error.set(failure.message);
      this.priced.set(null);
      if (failure.status === 0 || failure.status >= 500) this.uncertain.set(true);
      return false;
    } finally {
      if (generation === this.generation) this.busy.set(false);
    }
  }
  /** Cancela una sola vez y descarta respuestas que lleguen después de salir de la cuenta. */
  async cancel(id: number, motivo: string): Promise<boolean> {
    if (this.busy() || this.uncertain() || !motivo.trim()) return false;
    const generation = this.generation;
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      await this.api.cancel(id, motivo.trim());
      if (generation !== this.generation) return false;
      if (this.editing()?.id === id) {
        this.lines.set([]);
        this.editing.set(null);
        this.priced.set(null);
      }
      this.message.set(`Pedido #${id} cancelado.`);
      return true;
    } catch (error) {
      if (generation !== this.generation) return false;
      const failure = apiFailure(error);
      this.error.set(failure.message);
      if (failure.status === 0 || failure.status >= 500) this.uncertain.set(true);
      return false;
    } finally {
      if (generation === this.generation) this.busy.set(false);
    }
  }
  /** Carga un pedido editable como borrador sin modificar el original todavía. */
  beginEdit(order: RestaurantOrderDetail): void {
    if (this.busy() || this.uncertain() || order.modalidad !== 1 || order.estadoPedido > 2) return;
    this.reset();
    this.editing.set(order);
    this.instructions.set(order.instrucciones ?? '');
    this.lines.set(
      order.detalles.map((l) => ({
        id: l.platilloId,
        nombre: l.platillo,
        cantidad: l.cantidad,
        instrucciones: l.instrucciones ?? '',
      })),
    );
  }
  /** Descarta datos de la cuenta anterior o un borrador revisado; no cancela pedidos existentes. */
  reset(): void {
    ++this.generation;
    this.busy.set(false);
    this.lines.set([]);
    this.editing.set(null);
    this.instructions.set('');
    this.stayId.set(0);
    this.priced.set(null);
    this.uncertain.set(false);
    this.error.set('');
    this.message.set('');
  }
}
