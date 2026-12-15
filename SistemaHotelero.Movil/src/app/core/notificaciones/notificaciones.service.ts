import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';

import { apiFailure } from '../../../../../ContratosFrontend/api-error';
import type { HotelNotice, NoticeInbox } from '../../../../../ContratosFrontend/notificaciones.models';
import { ApiClientService } from '../api/api-client.service';
import { AuthSessionService } from '../auth/auth-session.service';
import { MobileSessionService } from '../session/mobile-session.service';

/** Bandeja real compartida por páginas y contadores; no genera avisos de muestra ni persiste datos de otro usuario. */
@Injectable({ providedIn: 'root' })
export class NotificacionesService {
  private readonly api = inject(ApiClientService);
  private readonly auth = inject(AuthSessionService);
  private readonly session = inject(MobileSessionService);
  readonly items = signal<HotelNotice[]>([]);
  readonly loaded = signal(false);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly uncertain = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly personal = signal(false);
  readonly consulted = signal('');
  readonly unread = computed(() => this.items().filter((item) => !item.leida).length);
  private generation = 0;
  private owner = this.auth.profile()?.id ?? null;
  private demo = this.session.demoMode();
  constructor() {
    effect(() => {
      const owner = this.auth.profile()?.id ?? null,
        demo = this.session.demoMode();
      untracked(() => {
        if (owner !== this.owner || demo !== this.demo) this.clear();
        this.owner = owner;
        this.demo = demo;
      });
    });
  }
  /** Retira avisos y contadores al cambiar de cuenta o entrar a la demostración. */
  private clear(): void {
    this.generation++;
    this.items.set([]);
    this.loaded.set(false);
    this.loading.set(false);
    this.busy.set(false);
    this.uncertain.set(false);
    this.error.set('');
    this.message.set('');
    this.consulted.set('');
  }
  /** Actualiza al abrir la bandeja o al solicitarlo el usuario; no presenta un contador sin haber consultado. */
  async refresh(personal = this.personal()): Promise<void> {
    if (this.busy()) return;
    const owner = this.auth.profile()?.id;
    if (!owner || this.session.demoMode()) {
      this.clear();
      return;
    }
    const generation = ++this.generation;
    this.personal.set(personal);
    this.loading.set(true);
    this.loaded.set(false);
    this.error.set('');
    try {
      const result = await this.api.request<NoticeInbox>('GET', 'Notificacion/Listar?personal=' + personal);
      if (generation !== this.generation || owner !== this.auth.profile()?.id || this.session.demoMode()) return;
      this.items.set(result.notificaciones);
      this.consulted.set(result.consultadoUtc);
      this.loaded.set(true);
      this.uncertain.set(false);
    } catch (error) {
      if (generation === this.generation && owner === this.auth.profile()?.id) {
        this.items.set([]);
        this.error.set(apiFailure(error).message);
      }
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }
  /** Guarda una sola vez y vuelve a leer la verdad del servidor; no anuncia una lectura si perdió la respuesta. */
  async mark(notices: HotelNotice[]): Promise<void> {
    if (!this.loaded() || this.loading() || this.busy() || this.uncertain() || !notices.length) return;
    const generation = this.generation,
      owner = this.auth.profile()?.id;
    if (!owner || this.session.demoMode()) return;
    const claves = [
      ...new Set(
        notices.filter((n) => !n.leida && this.items().some((item) => item.clave === n.clave)).map((n) => n.clave),
      ),
    ];
    if (!claves.length) return;
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      await this.api.request('PATCH', 'Notificacion/Leer', { personal: this.personal(), claves });
      if (generation !== this.generation || owner !== this.auth.profile()?.id) return;
      this.message.set('Lectura guardada.');
      this.uncertain.set(true);
      this.busy.set(false);
      await this.refresh();
    } catch (error) {
      if (generation === this.generation && owner === this.auth.profile()?.id) {
        const failure = apiFailure(error);
        this.uncertain.set(failure.status === 0 || failure.status === 409 || failure.status >= 500);
        this.error.set(failure.message + (this.uncertain() ? ' Actualizá antes de volver a marcar.' : ''));
      }
    } finally {
      if (generation === this.generation) this.busy.set(false);
    }
  }
}
