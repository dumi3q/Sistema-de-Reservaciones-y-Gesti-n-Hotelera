import { Component, computed, effect, inject, OnDestroy, signal, untracked } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { apiFailure } from '../../../../ContratosFrontend/api-error';
import type {
  ServiceRequest,
  ServiceRoom,
  ServiceType,
  ServiceWorker,
} from '../../../../ContratosFrontend/solicitudes.models';
import { AuthSessionService } from '../core/auth/auth-session.service';
import { SolicitudesApiService } from '../core/solicitudes/solicitudes-api.service';
import { Skeleton } from '../shared/skeleton/skeleton';

/** Presenta solicitudes reales. La API decide propiedad, permisos y transiciones; esta vista no inventa estados. */
@Component({
  selector: 'app-solicitudes',
  imports: [DatePipe, RouterLink, Skeleton],
  templateUrl: './solicitudes.html',
  styleUrls: [
    '../shared/explorer.css',
    '../shared/recepcion.css',
    '../shared/operacion.css',
    './solicitudes.css',
  ],
})
export class Solicitudes implements OnDestroy {
  private readonly api = inject(SolicitudesApiService);
  private readonly auth = inject(AuthSessionService);
  readonly staff = inject(ActivatedRoute).snapshot.data['staff'] === true;
  readonly worker = computed(
    () =>
      this.staff && !this.auth.can('SOLICITUDES.GESTIONAR') && this.auth.can('SOLICITUDES.ATENDER'),
  );
  readonly allowed = computed(
    () => !this.staff || this.auth.can('SOLICITUDES.GESTIONAR') || this.worker(),
  );
  readonly scope = computed(() =>
    this.worker() ? ('worker' as const) : this.staff ? ('supervisor' as const) : ('guest' as const),
  );
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly uncertain = signal(false);
  readonly rooms = signal<ServiceRoom[]>([]);
  readonly types = signal<ServiceType[]>([]);
  readonly workers = signal<ServiceWorker[]>([]);
  readonly requests = signal<ServiceRequest[]>([]);
  readonly detail = signal<ServiceRequest | null>(null);
  readonly detailLoading = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly filter = signal('Abiertas');
  readonly page = signal(1);
  readonly room = signal('');
  readonly type = signal('');
  readonly notes = signal('');
  readonly priority = signal('2');
  readonly stateNames = ['', 'Pendiente', 'Asignada', 'En proceso', 'Completada', 'Cancelada'];
  private epoch = 0;
  private detailEpoch = 0;
  readonly filtered = computed(() =>
    this.requests().filter(
      (r) =>
        this.filter() === 'Todas' || (this.filter() === 'Abiertas' ? r.estado < 4 : r.estado >= 4),
    ),
  );
  readonly visible = computed(() =>
    this.filtered().slice((this.page() - 1) * 20, this.page() * 20),
  );
  readonly pages = computed(() => Math.max(1, Math.ceil(this.filtered().length / 20)));

  constructor() {
    effect(() => {
      const identity = this.auth.profile()?.id;
      const allowed = this.allowed();
      untracked(() => {
        this.epoch++;
        this.detailEpoch++;
        this.busy.set(false);
        this.uncertain.set(false);
        this.requests.set([]);
        this.rooms.set([]);
        this.types.set([]);
        this.workers.set([]);
        this.detail.set(null);
        this.detailLoading.set(false);
        this.message.set('');
        this.error.set('');
        this.notes.set('');
        if (identity && allowed) void this.load();
        else this.loading.set(false);
      });
    });
  }

  /** Invalida respuestas tardías al abandonar la pantalla. */
  ngOnDestroy(): void {
    this.epoch++;
    this.detailEpoch++;
  }

  /** Recarga catálogos y bandeja juntos. Un fallo oculta información que podría estar desactualizada. */
  async load(): Promise<void> {
    if (this.busy() || !this.allowed()) return;
    const turn = ++this.epoch;
    this.loading.set(true);
    this.error.set('');
    this.detail.set(null);
    this.detailEpoch++;
    this.detailLoading.set(false);
    try {
      const scope = this.scope();
      const [rooms, types, requests, workers] = await Promise.all([
        this.api.rooms(scope),
        this.api.types(),
        this.api.list(scope, true),
        this.staff && !this.worker() ? this.api.workers() : Promise.resolve([]),
      ]);
      if (turn !== this.epoch) return;
      this.rooms.set(rooms);
      this.types.set(types);
      this.requests.set(requests);
      this.workers.set(workers);
      if (!rooms.some((r) => String(r.habitacionId) === this.room()))
        this.room.set(String(rooms[0]?.habitacionId ?? ''));
      this.page.set(1);
      this.uncertain.set(false);
    } catch (error) {
      if (turn !== this.epoch) return;
      this.requests.set([]);
      this.rooms.set([]);
      this.types.set([]);
      this.workers.set([]);
      this.error.set(apiFailure(error).message);
    } finally {
      if (turn === this.epoch) this.loading.set(false);
    }
  }

  /** Envía una sola escritura. Una respuesta incierta obliga a consultar antes de repetir la operación. */
  private async write(operation: () => Promise<unknown>, message: string): Promise<void> {
    if (this.busy() || this.loading() || this.uncertain() || !this.allowed()) return;
    const turn = this.epoch;
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      await operation();
      if (turn !== this.epoch) return;
      this.message.set(message);
      this.uncertain.set(true);
      this.busy.set(false);
      await this.load();
    } catch (error) {
      if (turn !== this.epoch) return;
      const failure = apiFailure(error);
      this.uncertain.set(failure.status === 0 || failure.status >= 500 || failure.status === 409);
      this.error.set(
        failure.message +
          (this.uncertain() ? ' Actualizá la bandeja antes de intentar otro cambio.' : ''),
      );
    } finally {
      if (turn === this.epoch) this.busy.set(false);
    }
  }

  /** Valida el formulario sin usar habitaciones o categorías de demostración. */
  async submit(): Promise<void> {
    if (this.worker()) return;
    if (
      !this.rooms().some((r) => r.habitacionId === Number(this.room())) ||
      !this.types().some((t) => t.id === Number(this.type())) ||
      !this.notes().trim()
    )
      return;
    const epoch = this.epoch;
    await this.write(async () => {
      await this.api.create(
        {
          habitacionId: Number(this.room()),
          tipoSolicitudId: Number(this.type()),
          descripcion: this.notes().trim(),
          prioridad: this.staff ? Number(this.priority()) : 2,
        },
        this.staff,
      );
      if (epoch === this.epoch) this.notes.set('');
    }, 'Solicitud registrada. Podés seguir su estado en la bandeja.');
  }

  /** Abre el historial sin permitir que una selección anterior sustituya el detalle actual. */
  async open(task: ServiceRequest): Promise<void> {
    if (this.busy()) return;
    const turn = ++this.detailEpoch;
    const epoch = this.epoch;
    this.detail.set(null);
    this.detailLoading.set(true);
    try {
      const detail = await this.api.detail(task.id, this.scope());
      if (turn === this.detailEpoch && epoch === this.epoch) this.detail.set(detail);
    } catch (error) {
      if (turn === this.detailEpoch && epoch === this.epoch)
        this.error.set(apiFailure(error).message);
    } finally {
      if (turn === this.detailEpoch && epoch === this.epoch) this.detailLoading.set(false);
    }
  }

  /** Reasigna con una persona del catálogo autorizado y con la versión revisada. */
  async assign(task: ServiceRequest, worker: string): Promise<void> {
    if (this.worker() || !this.staff || !this.workers().some((w) => w.usuarioId === Number(worker)))
      return;
    await this.write(
      () => this.api.assign(task, Number(worker), 'Asignación desde recepción'),
      'Asignación guardada.',
    );
  }

  /** Solo permite iniciar una solicitud asignada; la API comprueba usuario y versión. */
  async startTask(task: ServiceRequest): Promise<void> {
    if (!this.worker() || task.estado !== 2) return;
    await this.write(() => this.api.start(task), 'Trabajo iniciado.');
  }

  /** Completa el trabajo asignado con un comentario, sin liberar la habitación automáticamente. */
  async finishTask(task: ServiceRequest, comment: string): Promise<void> {
    if (!this.worker() || task.estado !== 3 || !comment.trim()) return;
    await this.write(() => this.api.complete(task, comment.trim()), 'Trabajo completado.');
  }

  /** El formulario exige un motivo y muestra explícitamente la acción de cancelar. */
  async cancel(task: ServiceRequest, reason: string): Promise<void> {
    if (this.worker() || !reason.trim()) return;
    await this.write(
      () => this.api.cancel(task, reason.trim(), this.staff),
      'Solicitud cancelada.',
    );
  }
}
