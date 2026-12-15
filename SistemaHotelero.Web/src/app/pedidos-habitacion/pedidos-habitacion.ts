import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { apiFailure } from '../../../../ContratosFrontend/api-error';
import {
  orderStates,
  type RestaurantOrder,
  type RestaurantOrderDetail,
  type RoomOrderStay,
} from '../../../../ContratosFrontend/restaurante.models';
import { RestauranteApiService } from '../core/restaurante/restaurante-api.service';
import { RoomOrderCartService } from '../core/restaurante/room-order-cart.service';
import { Skeleton } from '../shared/skeleton/skeleton';

/** Carrito y pedidos propios; el servidor determina destinos, importes y operaciones permitidas. */
@Component({
  selector: 'app-pedidos-habitacion',
  imports: [CurrencyPipe, DatePipe, FormsModule, RouterLink, Skeleton],
  templateUrl: './pedidos-habitacion.html',
  styleUrls: [
    '../shared/explorer.css',
    '../shared/recepcion.css',
    '../shared/recepcion-layout.css',
    './pedidos-habitacion.css',
  ],
})
export class PedidosHabitacion {
  readonly cart = inject(RoomOrderCartService);
  private readonly api = inject(RestauranteApiService);
  readonly states = orderStates;
  readonly stays = signal<RoomOrderStay[]>([]);
  readonly orders = signal<RestaurantOrder[]>([]);
  readonly selected = signal<RestaurantOrderDetail | null>(null);
  readonly loading = signal(false);
  readonly detailLoading = signal(false);
  readonly error = signal('');
  readonly page = signal(1);
  readonly cancelReason = signal('');
  readonly cancelling = signal(false);
  readonly writing = signal(false);
  private generation = 0;

  /** Obtiene únicamente los destinos y pedidos autorizados de la sesión. */
  ngOnInit(): void {
    void this.load();
  }
  /** Recarga lecturas sin repetir envíos cuyo resultado es desconocido. */
  async load(): Promise<void> {
    if (this.loading() || this.cart.busy() || this.writing()) return;
    this.loading.set(true);
    this.error.set('');
    this.selected.set(null);
    this.cancelling.set(false);
    ++this.generation;
    this.detailLoading.set(false);
    try {
      const [stays, orders] = await Promise.all([
        this.api.stays(),
        this.api.orders(1, this.page(), undefined, true),
        this.cart.loadMenu(),
      ]);
      this.stays.set(stays);
      this.orders.set(orders);
      if (!stays.some((s) => s.estadiaId === this.cart.stayId()))
        this.cart.stayId.set(stays[0]?.estadiaId ?? 0);
    } catch (error) {
      this.stays.set([]);
      this.orders.set([]);
      this.error.set(apiFailure(error).message);
    } finally {
      this.loading.set(false);
    }
  }
  /** Consulta líneas e historial sin permitir que respuestas anteriores reemplacen la selección. */
  async open(order: RestaurantOrder): Promise<void> {
    if (this.writing() || this.cart.busy()) return;
    const generation = ++this.generation;
    this.selected.set(null);
    this.detailLoading.set(true);
    this.cancelling.set(false);
    try {
      const detail = await this.api.detail(order.id);
      if (generation === this.generation) this.selected.set(detail);
    } catch (error) {
      if (generation === this.generation) this.error.set(apiFailure(error).message);
    } finally {
      if (generation === this.generation) this.detailLoading.set(false);
    }
  }
  /** Envía o edita el borrador que el cliente acaba de cotizar y aceptar. */
  async submit(): Promise<void> {
    if (await this.cart.submit(this.stays())) await this.load();
  }
  /** Cambia el bloque del historial sin mezclar modalidades. */
  paginate(delta: number): void {
    this.page.update((p) => Math.max(1, p + delta));
    void this.load();
  }
  /** Carga una edición solo cuando el carrito está vacío para no perder una selección anterior. */
  edit(order: RestaurantOrderDetail): void {
    if (this.cart.count() || this.cart.uncertain()) {
      this.error.set('Terminá o descartá el borrador actual antes de editar otro pedido.');
      return;
    }
    this.cart.beginEdit(order);
    this.selected.set(null);
  }
  /** Cancela con motivo; un resultado desconocido obliga a revisar el historial antes de otra escritura. */
  async cancel(): Promise<void> {
    const order = this.selected();
    if (
      !order ||
      order.estadoPedido > 2 ||
      this.writing() ||
      this.cart.busy() ||
      this.cart.uncertain()
    )
      return;
    if (!this.cancelReason().trim()) {
      this.error.set('Indicá el motivo de cancelación.');
      return;
    }
    this.writing.set(true);
    try {
      if (await this.cart.cancel(order.id, this.cancelReason().trim())) {
        this.selected.set(null);
        this.cancelling.set(false);
      } else return;
    } finally {
      this.writing.set(false);
    }
    await this.load();
  }
}
