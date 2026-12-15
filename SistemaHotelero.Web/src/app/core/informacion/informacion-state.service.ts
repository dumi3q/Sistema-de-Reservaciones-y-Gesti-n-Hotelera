import { computed, effect, inject, Injectable, OnDestroy, signal, untracked } from '@angular/core';
import { apiFailure } from '../../../../../ContratosFrontend/api-error';
import { AuthSessionService } from '../auth/auth-session.service';

/** Estado de consulta por pantalla: evita resultados tardíos y retira cifras antiguas si falla una actualización. */
@Injectable()
export class InformacionStateService implements OnDestroy {
  private readonly auth = inject(AuthSessionService);
  readonly identity = computed(() => this.auth.profile()?.id ?? null);
  readonly administrator = computed(() => this.auth.administrator());
  readonly canReport = computed(() => this.auth.can('REPORTES.VER'));
  readonly canPanel = computed(() => this.auth.can('ESTADIAS.GESTIONAR'));
  readonly loading = signal(false);
  readonly ready = signal(false);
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
          this.ready.set(false);
          this.error.set('');
          this.notice.set('');
        }
        this.owner = owner;
      });
    });
  }
  /** Cancela lógicamente una lectura si el filtro dejó de ser válido mientras esperaba respuesta. */
  invalidate(): void {
    this.generation++;
    this.loading.set(false);
    this.ready.set(false);
  }
  /** Invalida respuestas cuando se abandona la vista. */
  ngOnDestroy(): void {
    this.generation++;
  }
  /** Solo aplica el último resultado de la misma identidad. El servidor comprueba además el permiso de cada endpoint. */
  async read<T>(
    request: () => Promise<T>,
    apply: (data: T) => void,
    clear: () => void,
  ): Promise<void> {
    if (!this.identity()) return;
    const generation = ++this.generation,
      owner = this.identity();
    this.loading.set(true);
    this.ready.set(false);
    this.error.set('');
    this.notice.set('');
    try {
      const data = await request();
      if (generation !== this.generation || owner !== this.identity()) return;
      apply(data);
      this.ready.set(true);
    } catch (error) {
      if (generation === this.generation && owner === this.identity()) {
        clear();
        this.error.set(apiFailure(error).message);
      }
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }
}
