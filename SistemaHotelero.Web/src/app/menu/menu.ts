import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { apiFailure } from '../../../../ContratosFrontend/api-error';
import { RoomOrderCartService } from '../core/restaurante/room-order-cart.service';
import { Skeleton } from '../shared/skeleton/skeleton';

/** Carta pública real; comparte únicamente el borrador de servicio a habitación con el carrito. */
@Component({
  selector: 'app-menu',
  imports: [CurrencyPipe, RouterLink, Skeleton],
  templateUrl: './menu.html',
  styleUrls: ['../shared/explorer.css', '../shared/recepcion.css', './menu.css'],
})
export class Menu {
  readonly orders = inject(RoomOrderCartService);
  readonly roomService = inject(ActivatedRoute).snapshot.data['roomService'] === true;
  readonly lastAdded = signal('');
  readonly subtotal = this.orders.subtotal;
  readonly quantities = computed(() => new Map(this.orders.lines().map((l) => [l.id, l.cantidad])));
  readonly items = computed(() =>
    this.orders
      .menu()
      .map((d) => ({
        id: d.id,
        name: d.nombre,
        description: d.descripcion,
        price: d.precio,
        minutes: d.tiempoPreparacionMinutos,
        category: d.categoriaNombre,
        available: d.disponible && d.precio > 0,
      })),
  );
  readonly categories = computed(() => ['Todo', ...new Set(this.items().map((d) => d.category))]);
  readonly category = signal('Todo');
  readonly loading = signal(false);
  readonly error = signal('');
  readonly filtered = computed(() =>
    this.items().filter((d) => this.category() === 'Todo' || d.category === this.category()),
  );

  /** Anuncia el agregado y mantiene visible el acceso al carrito. */
  add(item: { id: number; name: string }): void {
    const before = this.orders.count();
    this.orders.adjust(item.id, 1);
    if (this.orders.count() > before) this.lastAdded.set(item.name);
  }
  /** Carga la carta sin exigir sesión; enviar un pedido sí requiere autenticar al cliente. */
  ngOnInit(): void {
    void this.load();
  }
  /** Permite reintentar la lectura del menú sin enviar pedidos. */
  async load(): Promise<void> {
    if (this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    try {
      await this.orders.loadMenu();
    } catch (error) {
      this.error.set(apiFailure(error).message);
    } finally {
      this.loading.set(false);
    }
  }
}
