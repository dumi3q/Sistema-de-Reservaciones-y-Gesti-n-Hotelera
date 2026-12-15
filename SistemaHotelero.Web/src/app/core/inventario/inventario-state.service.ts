import { computed, effect, inject, Injectable, OnDestroy, signal, untracked } from '@angular/core';
import { apiFailure } from '../../../../../ContratosFrontend/api-error';
import type {
  InventoryAmenity,
  InventoryBuilding,
  InventoryRoom,
  InventoryRule,
  InventoryType,
  RoomBlock,
  RoomStateHistory,
} from '../../../../../ContratosFrontend/inventario.models';
import { AuthSessionService } from '../auth/auth-session.service';
import { InventarioApiService } from './inventario-api.service';

/** Estado aislado por pantalla para leer inventario, descartar respuestas viejas y evitar escrituras repetidas. */
@Injectable()
export class InventarioStateService implements OnDestroy {
  readonly api = inject(InventarioApiService);
  private readonly auth = inject(AuthSessionService);
  readonly allowed = computed(() => this.auth.can('HABITACIONES.GESTIONAR'));
  readonly loading = signal(false);
  readonly ready = signal(false);
  readonly busy = signal(false);
  readonly uncertain = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly identity = computed(() => this.auth.profile()?.id ?? null);
  readonly buildings = signal<InventoryBuilding[]>([]);
  readonly rooms = signal<InventoryRoom[]>([]);
  readonly types = signal<InventoryType[]>([]);
  readonly amenities = signal<InventoryAmenity[]>([]);
  readonly rules = signal<InventoryRule[]>([]);
  readonly detail = signal<InventoryRoom | null>(null);
  readonly blocks = signal<RoomBlock[]>([]);
  readonly history = signal<RoomStateHistory[]>([]);
  readonly states = [
    '',
    'Disponible',
    'Reservada',
    'Ocupada',
    'En limpieza',
    'En mantenimiento',
    'Bloqueada',
    'Fuera de servicio',
  ];
  private generation = 0;
  private owner = this.identity();

  constructor() {
    effect(() => {
      const owner = this.identity();
      untracked(() => {
        if (owner !== this.owner) {
          this.generation++;
          this.clear();
          this.notice.set('');
          this.error.set('');
          this.loading.set(false);
          this.ready.set(false);
          this.busy.set(false);
          this.uncertain.set(false);
        }
        this.owner = owner;
      });
    });
  }
  /** Invalida cualquier respuesta pendiente cuando se destruye la pantalla. */
  ngOnDestroy(): void {
    this.generation++;
  }
  /** Descarta datos de una cuenta anterior o de una lectura fallida. */
  private clear(): void {
    this.rooms.set([]);
    this.types.set([]);
    this.amenities.set([]);
    this.rules.set([]);
    this.buildings.set([]);
    this.detail.set(null);
    this.blocks.set([]);
    this.history.set([]);
  }
  /** Carga catálogos y detalle juntos; si falla una parte no habilita el editor ni usa datos de muestra. */
  async load(scope: 'rooms' | 'tariffs', roomId?: number): Promise<boolean> {
    if (this.busy() || !this.allowed()) return false;
    const turn = ++this.generation,
      owner = this.identity();
    this.loading.set(true);
    this.ready.set(false);
    this.error.set('');
    this.detail.set(null);
    try {
      const [types, buildings, rooms, amenities, rules, detail, blocks, history] =
        await Promise.all([
          this.api.types(),
          scope === 'rooms' ? this.api.buildings() : Promise.resolve([]),
          scope === 'rooms' ? this.api.rooms() : Promise.resolve([]),
          scope === 'rooms' ? this.api.amenities() : Promise.resolve([]),
          scope === 'tariffs' ? this.api.rules() : Promise.resolve([]),
          roomId ? this.api.room(roomId) : Promise.resolve(null),
          roomId ? this.api.blocks(roomId) : Promise.resolve([]),
          roomId ? this.api.history(roomId) : Promise.resolve([]),
        ]);
      if (turn !== this.generation || owner !== this.identity()) return false;
      this.types.set(types);
      this.buildings.set(buildings);
      this.rooms.set(rooms);
      this.amenities.set(amenities);
      this.rules.set(rules);
      this.detail.set(detail);
      this.blocks.set(blocks);
      this.history.set(history);
      this.uncertain.set(false);
      this.ready.set(true);
      return true;
    } catch (error) {
      if (turn === this.generation && owner === this.identity()) {
        this.clear();
        this.error.set(apiFailure(error).message);
      }
      return false;
    } finally {
      if (turn === this.generation) this.loading.set(false);
    }
  }
  /** Solo confirma respuestas recibidas. Un conflicto o fallo de transporte exige consultar antes de reintentar. */
  async write<T>(operation: () => Promise<T>, message: string): Promise<{ value: T } | null> {
    if (!this.allowed() || !this.ready() || this.busy() || this.loading() || this.uncertain())
      return null;
    const turn = this.generation,
      owner = this.identity();
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      const value = await operation();
      if (turn !== this.generation || owner !== this.identity()) return null;
      this.notice.set(message);
      this.uncertain.set(true);
      return { value };
    } catch (error) {
      if (turn === this.generation && owner === this.identity()) {
        const failure = apiFailure(error);
        this.uncertain.set(failure.status === 0 || failure.status === 409 || failure.status >= 500);
        this.error.set(
          failure.message + (this.uncertain() ? ' Actualizá antes de intentar otro cambio.' : ''),
        );
      }
      return null;
    } finally {
      if (turn === this.generation) this.busy.set(false);
    }
  }
}
