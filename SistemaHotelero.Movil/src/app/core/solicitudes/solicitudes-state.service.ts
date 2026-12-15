import type { OnDestroy } from '@angular/core';
import { effect, inject, Injectable, signal, untracked } from '@angular/core';
import { AlertController } from '@ionic/angular';

import { apiFailure } from '../../../../../ContratosFrontend/api-error';
import type { ServiceRequest, ServiceRoom, ServiceType } from '../../../../../ContratosFrontend/solicitudes.models';
import { AuthSessionService } from '../auth/auth-session.service';

import { SolicitudesApiService } from './solicitudes-api.service';

/** Estado privado por página: evita escrituras repetidas y descarta respuestas de una sesión anterior. */
@Injectable()
export class SolicitudesStateService implements OnDestroy {
  readonly api = inject(SolicitudesApiService);
  private readonly auth = inject(AuthSessionService);
  private readonly alerts = inject(AlertController);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly uncertain = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly requests = signal<ServiceRequest[]>([]);
  readonly rooms = signal<ServiceRoom[]>([]);
  readonly types = signal<ServiceType[]>([]);
  readonly detail = signal<ServiceRequest | null>(null);
  readonly names = ['', 'Pendiente', 'Asignada', 'En proceso', 'Completada', 'Cancelada'];
  readonly roomNames = [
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
  private owner: number | null = this.auth.profile()?.id ?? null;

  constructor() {
    effect(() => {
      const owner = this.auth.profile()?.id ?? null;
      untracked(() => {
        if (owner !== this.owner) {
          this.generation++;
          this.requests.set([]);
          this.rooms.set([]);
          this.types.set([]);
          this.detail.set(null);
          this.loading.set(false);
          this.busy.set(false);
          this.uncertain.set(false);
          this.error.set('');
          this.message.set('');
        }
        this.owner = owner;
      });
    });
  }

  /** Invalida lecturas y escrituras pendientes cuando Ionic destruye esta página. */
  ngOnDestroy(): void {
    this.generation++;
  }

  /** Consulta una vista completa y limpia los datos si falla para no mostrar estados antiguos como actuales. */
  async load(scope: 'guest' | 'worker' | 'rooms' | 'detail', id?: number): Promise<void> {
    if (this.busy()) return;
    const generation = ++this.generation;
    const owner = this.auth.profile()?.id;
    this.loading.set(true);
    this.error.set('');
    try {
      if (!owner) return;
      const data =
        scope === 'guest'
          ? await Promise.all([this.api.list('guest', true), this.api.rooms('guest'), this.api.types()])
          : scope === 'worker'
            ? ([await this.api.list('worker', true), [], []] as const)
            : scope === 'rooms'
              ? ([[], await this.api.rooms('worker'), []] as const)
              : ([[], [], [], await this.api.detail(id!, 'worker')] as const);
      if (generation !== this.generation || owner !== this.auth.profile()?.id) return;
      this.requests.set([...data[0]]);
      this.rooms.set([...data[1]]);
      this.types.set([...data[2]]);
      this.detail.set(data.length === 4 ? data[3] : null);
      this.uncertain.set(false);
    } catch (error) {
      if (generation !== this.generation || owner !== this.auth.profile()?.id) return;
      this.requests.set([]);
      this.rooms.set([]);
      this.types.set([]);
      this.detail.set(null);
      this.error.set(apiFailure(error).message);
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }

  /** Solo anuncia éxito confirmado. La pérdida de respuesta obliga a recargar antes de intentar otro cambio. */
  async write(operation: () => Promise<unknown>, message: string): Promise<boolean> {
    if (this.loading() || this.busy() || this.uncertain()) return false;
    const generation = this.generation;
    const owner = this.auth.profile()?.id;
    if (!owner) return false;
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      await operation();
      if (generation !== this.generation || owner !== this.auth.profile()?.id) return false;
      this.message.set(message);
      this.uncertain.set(true);
      return true;
    } catch (error) {
      if (generation === this.generation && owner === this.auth.profile()?.id) {
        const failure = apiFailure(error);
        this.uncertain.set(failure.status === 0 || failure.status === 409 || failure.status >= 500);
        this.error.set(failure.message + (this.uncertain() ? ' Actualizá antes de repetir la operación.' : ''));
      }
      return false;
    } finally {
      if (generation === this.generation) this.busy.set(false);
    }
  }

  /** Obtiene una confirmación nativa; ningún cambio se realiza desde el manejador del botón del diálogo. */
  async confirm(header: string, message: string): Promise<boolean> {
    const owner = this.auth.profile()?.id;
    const alert = await this.alerts.create({
      header,
      message,
      buttons: [
        { text: 'Volver', role: 'cancel' },
        { text: 'Confirmar', role: 'confirm' },
      ],
    });
    await alert.present();
    const result = await alert.onDidDismiss();
    return result.role === 'confirm' && owner === this.auth.profile()?.id;
  }
}
