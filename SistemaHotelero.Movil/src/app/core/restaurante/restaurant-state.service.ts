import { effect, inject, Injectable, signal, untracked } from '@angular/core';

import { apiFailure } from '../../../../../ContratosFrontend/api-error';
import type {
  RestaurantOrder,
  RestaurantOrderDetail,
  RestaurantDish,
} from '../../../../../ContratosFrontend/restaurante.models';
import type { SalonMap, TableBooking } from '../../../../../ContratosFrontend/salon.models';
import { AuthSessionService } from '../auth/auth-session.service';
/** Estado aislado por pantalla; controla lecturas, escrituras únicas y cambios de cuenta. */
@Injectable()
export class RestaurantStateService {
  private readonly auth = inject(AuthSessionService);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly uncertain = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly map = signal<SalonMap | null>(null);
  readonly orders = signal<RestaurantOrder[]>([]);
  readonly detail = signal<RestaurantOrderDetail | null>(null);
  readonly menu = signal<RestaurantDish[]>([]);
  readonly bookings = signal<TableBooking[]>([]);
  readonly revision = signal(0);
  private generation = 0;
  private owner: number | null | undefined = undefined;
  constructor() {
    effect(() => {
      const id = this.auth.profile()?.id ?? null;
      untracked(() => {
        if (this.owner !== undefined && this.owner !== id) this.reset();
        this.owner = id;
      });
    });
  }
  /** Ejecuta una lectura y descarta respuestas que pertenezcan a una identidad anterior. */
  async read<T>(request: () => Promise<T>): Promise<T | null> {
    if (this.busy() || this.loading()) return null;
    const generation = this.generation;
    this.loading.set(true);
    this.error.set('');
    try {
      const result = await request();
      return generation === this.generation ? result : null;
    } catch (error) {
      if (generation === this.generation) this.error.set(apiFailure(error).message);
      return null;
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }
  /** Envía una sola mutación y bloquea reintentos cuando no se conoce el resultado o cambió el estado. */
  async write<T>(
    request: () => Promise<T>,
    message: string,
    conflictNeedsRefresh = true,
  ): Promise<{ value: T } | null> {
    if (this.busy() || this.loading() || this.uncertain()) return null;
    const generation = this.generation;
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      const value = await request();
      if (generation !== this.generation) return null;
      this.message.set(message);
      return { value };
    } catch (error) {
      if (generation !== this.generation) return null;
      const failure = apiFailure(error);
      this.error.set(failure.message);
      if (failure.status === 0 || (failure.status === 409 && conflictNeedsRefresh) || failure.status >= 500)
        this.uncertain.set(true);
      return null;
    } finally {
      if (generation === this.generation) this.busy.set(false);
    }
  }
  /** Libera el estado visible y las respuestas pendientes al salir o cambiar de cuenta. */
  private reset(): void {
    ++this.generation;
    this.revision.update((n) => n + 1);
    this.map.set(null);
    this.orders.set([]);
    this.detail.set(null);
    this.menu.set([]);
    this.bookings.set([]);
    this.error.set('');
    this.message.set('');
    this.loading.set(false);
    this.busy.set(false);
    this.uncertain.set(false);
  }
}
