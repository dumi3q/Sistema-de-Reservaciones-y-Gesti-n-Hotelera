import { computed, effect, inject, Injectable, OnDestroy, signal, untracked } from '@angular/core';
import { apiFailure } from '../../../../../ContratosFrontend/api-error';
import { AuthSessionService } from '../auth/auth-session.service';

/** Control por pantalla para datos administrativos: autorización, lecturas vigentes y escritura única. */
@Injectable()
export class AdminOperationStateService implements OnDestroy {
  private readonly auth = inject(AuthSessionService);
  readonly allowed = computed(() => this.auth.administrator());
  readonly identity = computed(() => this.auth.profile()?.id ?? null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly ready = signal(false);
  readonly uncertain = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  private generation = 0;
  private owner = this.identity();
  constructor() {
    effect(() => {
      const owner = this.identity();
      untracked(() => {
        if (owner !== this.owner) {
          this.generation++;
          this.loading.set(false);
          this.busy.set(false);
          this.ready.set(false);
          this.uncertain.set(false);
          this.error.set('');
          this.notice.set('');
        }
        this.owner = owner;
      });
    });
  }
  /** Invalida operaciones pendientes al abandonar la vista. */
  ngOnDestroy(): void {
    this.generation++;
  }
  /** Aplica datos solo si todavía pertenecen al administrador que inició la consulta. */
  async read<T>(
    request: () => Promise<T>,
    apply: (data: T) => void,
    clear: () => void,
  ): Promise<void> {
    if (this.busy() || !this.allowed()) return;
    const generation = ++this.generation,
      owner = this.identity();
    this.loading.set(true);
    this.ready.set(false);
    this.error.set('');
    try {
      const data = await request();
      if (generation !== this.generation || owner !== this.identity()) return;
      apply(data);
      this.ready.set(true);
      this.uncertain.set(false);
    } catch (error) {
      if (generation === this.generation && owner === this.identity()) {
        clear();
        this.error.set(apiFailure(error).message);
      }
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }
  /** Una respuesta incierta bloquea nuevas escrituras hasta consultar; el éxito se conserva si falla solo el refresco. */
  async write<T>(request: () => Promise<T>, message: string): Promise<{ value: T } | null> {
    if (!this.allowed() || !this.ready() || this.busy() || this.loading() || this.uncertain())
      return null;
    const generation = this.generation,
      owner = this.identity();
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      const value = await request();
      if (generation !== this.generation || owner !== this.identity()) return null;
      this.notice.set(message);
      this.uncertain.set(true);
      return { value };
    } catch (error) {
      if (generation === this.generation && owner === this.identity()) {
        const failure = apiFailure(error);
        this.uncertain.set(failure.status === 0 || failure.status === 409 || failure.status >= 500);
        this.error.set(
          failure.message + (this.uncertain() ? ' Actualizá antes de intentar otro cambio.' : ''),
        );
      }
      return null;
    } finally {
      if (generation === this.generation) this.busy.set(false);
    }
  }
}
