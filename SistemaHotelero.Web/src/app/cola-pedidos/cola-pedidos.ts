import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { apiFailure } from '../../../../ContratosFrontend/api-error';
import {
  nextOrderState,
  orderStates,
  type RestaurantOrder,
  type RestaurantOrderDetail,
} from '../../../../ContratosFrontend/restaurante.models';
import { RestauranteApiService } from '../core/restaurante/restaurante-api.service';
import { Skeleton } from '../shared/skeleton/skeleton';

/** Cola operativa real; comparte presentación y contrato, separando cada modalidad desde la ruta. */
@Component({
  selector: 'app-cola-pedidos',
  imports: [CurrencyPipe, DatePipe, FormsModule, RouterLink, Skeleton],
  templateUrl: './cola-pedidos.html',
  styleUrls: [
    '../shared/explorer.css',
    '../shared/recepcion.css',
    '../shared/recepcion-layout.css',
    './cola-pedidos.css',
  ],
})
export class ColaPedidos {
  private readonly api = inject(RestauranteApiService);
  private readonly route = inject(ActivatedRoute);
  readonly modality = Number(this.route.snapshot.data['modality']);
  readonly reservationId = Number(this.route.snapshot.queryParamMap?.get('reserva')) || undefined;
  readonly states = orderStates;
  readonly next = nextOrderState;
  readonly orders = signal<RestaurantOrder[]>([]);
  readonly selected = signal<RestaurantOrderDetail | null>(null);
  readonly loading = signal(false);
  readonly detailLoading = signal(false);
  readonly busy = signal(false);
  readonly uncertain = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly page = signal(1);
  readonly state = signal('');
  readonly pending = signal<'advance' | 'cancel' | null>(null);
  readonly reason = signal('');
  private detailGeneration = 0;

  /** La ruta ya exige PEDIDOS.GESTIONAR; la API vuelve a comprobar el permiso. */
  async ngOnInit(): Promise<void> {
    await this.load();
    const id = Number(this.route.snapshot.queryParamMap?.get('pedido'));
    const order = this.orders().find((o) => o.id === id);
    if (order) await this.open(order);
  }

  /** Refresca el bloque actual y descarta detalles obsoletos antes de permitir nuevas acciones. */
  async load(): Promise<void> {
    if (this.busy() || this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    this.selected.set(null);
    this.pending.set(null);
    ++this.detailGeneration;
    this.detailLoading.set(false);
    try {
      this.orders.set(
        await this.api.orders(
          this.modality,
          this.page(),
          Number(this.state()) || undefined,
          false,
          this.reservationId,
        ),
      );
      this.uncertain.set(false);
    } catch (error) {
      this.orders.set([]);
      this.error.set(apiFailure(error).message);
    } finally {
      this.loading.set(false);
    }
  }

  /** Solicita el detalle sin dejar que una respuesta anterior cambie el pedido seleccionado. */
  async open(order: RestaurantOrder): Promise<void> {
    if (this.busy() || this.pending() || this.uncertain()) return;
    const generation = ++this.detailGeneration;
    this.detailLoading.set(true);
    this.error.set('');
    this.selected.set(null);
    try {
      const detail = await this.api.detail(order.id);
      if (generation === this.detailGeneration) this.selected.set(detail);
    } catch (error) {
      if (generation === this.detailGeneration) this.error.set(apiFailure(error).message);
    } finally {
      if (generation === this.detailGeneration) this.detailLoading.set(false);
    }
  }

  /** Cambia de filtro o página sin conservar una confirmación de otro listado. */
  filter(value: string): void {
    this.state.set(value);
    this.page.set(1);
    void this.load();
  }
  /** La API devuelve bloques de veinte; el siguiente bloque puede estar vacío. */
  paginate(delta: number): void {
    this.page.update((page) => Math.max(1, page + delta));
    void this.load();
  }

  /** Prepara una confirmación visible; seleccionar una acción todavía no modifica SQL. */
  prepare(kind: 'advance' | 'cancel'): void {
    const order = this.selected();
    if (!order || this.busy() || this.uncertain()) return;
    if (kind === 'cancel' ? order.estadoPedido > 2 : this.next(order) === null) return;
    this.pending.set(kind);
    this.reason.set('');
    this.error.set('');
  }

  /** Envía una sola transición y exige recargar si se pierde su respuesta. */
  async perform(): Promise<void> {
    const order = this.selected(),
      kind = this.pending();
    if (!order || !kind || this.busy() || this.uncertain()) return;
    if (kind === 'cancel' && !this.reason().trim()) {
      this.error.set('Indicá el motivo de cancelación.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      if (kind === 'cancel') await this.api.cancel(order.id, this.reason().trim());
      else {
        const state = this.next(order);
        if (state === null) return;
        await this.api.advance(order, state);
      }
      this.message.set(
        kind === 'cancel'
          ? `Pedido #${order.id} cancelado.`
          : `Pedido #${order.id}: ${this.states[this.next(order)!]}.`,
      );
      this.pending.set(null);
      this.selected.set(null);
    } catch (error) {
      const failure = apiFailure(error);
      this.error.set(failure.message);
      if (failure.status === 0 || failure.status === 409 || failure.status >= 500) {
        this.uncertain.set(true);
        this.pending.set(null);
      }
      return;
    } finally {
      this.busy.set(false);
    }
    await this.load();
  }
}
