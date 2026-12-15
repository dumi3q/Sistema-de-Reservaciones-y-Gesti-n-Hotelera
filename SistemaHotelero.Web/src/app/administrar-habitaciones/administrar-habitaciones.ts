import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { validPhotoUrl } from '../../../../ContratosFrontend/inventario.models';
import type {
  InventoryAmenity,
  InventoryRoom,
  RoomAmenity,
  RoomPhoto,
  RoomBlock,
} from '../../../../ContratosFrontend/inventario.models';
import { InventarioStateService } from '../core/inventario/inventario-state.service';
import { AdminNav } from '../shared/admin-nav/admin-nav';
import { Skeleton } from '../shared/skeleton/skeleton';

/** Administra inventario real por secciones. Las reglas y la persistencia pertenecen a la API de hospedaje. */
@Component({
  selector: 'app-administrar-habitaciones',
  imports: [DatePipe, ReactiveFormsModule, RouterLink, AdminNav, Skeleton],
  providers: [InventarioStateService],
  templateUrl: './administrar-habitaciones.html',
  styleUrls: [
    '../shared/explorer.css',
    '../shared/recepcion.css',
    '../shared/operacion.css',
    '../shared/administracion.css',
    '../shared/inventario-admin.css',
  ],
})
export class AdministrarHabitaciones {
  readonly state = inject(InventarioStateService);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly selectedId = signal<number | null>(null);
  readonly creating = signal(false);
  readonly query = signal('');
  readonly building = signal('');
  readonly page = signal(1);
  readonly tab = signal('Datos');
  readonly tabs = ['Datos', 'Amenidades', 'Fotos', 'Bloqueos', 'Estado'];
  readonly assigned = signal<RoomAmenity[]>([]);
  readonly amenityId = signal<number | null>(null);
  readonly catalogOpen = signal(false);
  readonly validPhoto = validPhotoUrl;
  readonly filtered = computed(() =>
    this.state.rooms().filter(
      (room) =>
        (!this.building() || room.edificioId === Number(this.building())) &&
        (room.edificioCodigo + '-' + room.numero + ' ' + room.tipoHabitacionNombre)
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .includes(
            this.query()
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')
              .trim()
              .toLowerCase(),
          ),
    ),
  );
  readonly visible = computed(() =>
    this.filtered().slice((this.page() - 1) * 20, this.page() * 20),
  );
  readonly pages = computed(() => Math.max(1, Math.ceil(this.filtered().length / 20)));
  readonly form = this.fb.group({
    edificioId: [0, Validators.min(1)],
    numero: ['', [Validators.required, Validators.maxLength(10)]],
    piso: [1, [Validators.min(1), Validators.max(255)]],
    tipoHabitacionId: [0, Validators.min(1)],
  });
  readonly photo = this.fb.group({
    url: ['', [Validators.required, Validators.maxLength(500)]],
    descripcion: ['', Validators.maxLength(200)],
    orden: [0, [Validators.min(0), Validators.max(2147483647)]],
  });
  readonly block = this.fb.group({
    fechaInicio: ['', Validators.required],
    fechaFin: ['', Validators.required],
    tipo: [1, Validators.required],
    motivo: ['', [Validators.required, Validators.maxLength(300)]],
  });
  readonly status = this.fb.group({
    estado: [4, Validators.required],
    motivo: ['', [Validators.required, Validators.maxLength(300)]],
  });
  readonly amenity = this.fb.group({
    nombre: ['', [Validators.required, Validators.maxLength(60)]],
    descripcion: ['', Validators.maxLength(200)],
  });

  constructor() {
    effect(() => {
      this.state.identity();
      untracked(() => {
        this.selectedId.set(null);
        this.creating.set(false);
        this.assigned.set([]);
        this.amenityId.set(null);
        this.catalogOpen.set(false);
        this.tab.set('Datos');
        this.form.reset();
        this.photo.reset();
        this.block.reset();
        this.status.reset();
        this.amenity.reset();
        void this.load();
      });
    });
  }
  /** Refresca la selección desde SQL; una lectura fallida no vuelve editable información antigua. */
  async load(): Promise<void> {
    if (await this.state.load('rooms', this.selectedId() ?? undefined)) {
      const room = this.state.detail();
      if (room) {
        this.form.reset({
          edificioId: room.edificioId,
          numero: room.numero,
          piso: room.piso,
          tipoHabitacionId: room.tipoHabitacionId,
        });
        this.assigned.set(room.amenidades.map((a) => ({ ...a })));
      }
      this.page.set(Math.min(this.page(), this.pages()));
    }
  }
  /** Permite recuperarse si una habitación seleccionada dejó de existir o no pudo consultarse. */
  async clearSelection(): Promise<void> {
    if (this.state.busy()) return;
    this.selectedId.set(null);
    this.creating.set(false);
    await this.load();
  }

  /** Carga el detalle antes de permitir editar fotos, amenidades o disponibilidad. */
  async edit(room: InventoryRoom): Promise<void> {
    if (this.state.busy()) return;
    this.creating.set(false);
    this.selectedId.set(room.id);
    this.tab.set('Datos');
    await this.load();
  }
  /** Inicia un alta con identificadores de catálogos activos, nunca con números supuestos. */
  create(): void {
    if (this.state.busy() || this.state.loading() || this.state.uncertain()) return;
    this.selectedId.set(null);
    this.state.detail.set(null);
    this.creating.set(true);
    this.tab.set('Datos');
    this.form.reset({
      edificioId: this.state.buildings().find((b) => b.activo)?.id ?? 0,
      tipoHabitacionId: this.state.types().find((t) => t.activo)?.id ?? 0,
      numero: '',
      piso: 1,
    });
  }
  /** Guarda número, piso y tipo. La tarifa se administra en el tipo de habitación. */
  async save(): Promise<void> {
    if (this.state.busy() || this.state.loading() || this.state.uncertain() || !this.state.ready())
      return;
    this.state.notice.set('');
    this.form.markAllAsTouched();
    const data = this.form.getRawValue();
    const building = this.state.buildings().find((b) => b.id === data.edificioId);
    if (
      this.form.invalid ||
      !data.numero.trim() ||
      !Number.isInteger(data.piso) ||
      !building ||
      data.piso > building.cantidadPisos
    ) {
      this.state.error.set('Revisá número, tipo y piso dentro del edificio seleccionado.');
      return;
    }
    const result = await this.state.write(
      () =>
        this.state.api.saveRoom(
          { ...data, numero: data.numero.trim() },
          this.selectedId() ?? undefined,
        ),
      'Habitación guardada.',
    );
    if (result) {
      this.selectedId.set(result.value.id);
      this.creating.set(false);
      await this.load();
    }
  }
  /** Mantiene la lista completa de asignaciones que reemplazará el servidor. */
  setAmenity(id: number, checked: boolean): void {
    this.assigned.update((items) =>
      checked
        ? [...items.filter((a) => a.amenidadId !== id), { amenidadId: id, cantidad: 1 }]
        : items.filter((a) => a.amenidadId !== id),
    );
  }
  /** Recupera la cantidad para el control asociado a una amenidad. */
  quantity(id: number): number {
    return this.assigned().find((a) => a.amenidadId === id)?.cantidad ?? 0;
  }
  /** Valida cantidades enteras antes del reemplazo de la colección. */
  setQuantity(id: number, value: string): void {
    this.assigned.update((items) =>
      items.map((a) => (a.amenidadId === id ? { ...a, cantidad: Number(value) } : a)),
    );
  }
  /** Guarda asignaciones reales; retirar una casilla también elimina esa asignación en la API. */
  async saveAmenities(): Promise<void> {
    if (this.state.busy() || this.state.loading() || this.state.uncertain() || !this.state.ready())
      return;
    this.state.notice.set('');
    const id = this.selectedId();
    if (
      !id ||
      this.assigned().some(
        (a) => !Number.isInteger(a.cantidad) || a.cantidad < 1 || a.cantidad > 255,
      )
    ) {
      this.state.error.set('Cada cantidad debe ser un entero entre 1 y 255.');
      return;
    }
    await this.persist(
      () =>
        this.state.api.assignAmenities(
          id,
          this.assigned().map((a) => ({ amenidadId: a.amenidadId, cantidad: a.cantidad })),
        ),
      'Amenidades guardadas.',
    );
  }
  /** Guarda un enlace de imagen seguro con descripción accesible y orden. */
  async addPhoto(): Promise<void> {
    if (this.state.busy() || this.state.loading() || this.state.uncertain() || !this.state.ready())
      return;
    this.state.notice.set('');
    const id = this.selectedId(),
      value = this.photo.getRawValue();
    if (
      !id ||
      this.photo.invalid ||
      !validPhotoUrl(value.url.trim()) ||
      !Number.isInteger(value.orden)
    ) {
      this.state.error.set(
        'Usá una URL HTTPS o una ruta local /imagenes/... y un orden entero no negativo.',
      );
      return;
    }
    if (
      await this.persist(
        () =>
          this.state.api.addPhoto(id, {
            ...value,
            url: value.url.trim(),
            descripcion: value.descripcion.trim() || null,
          }),
        'Foto agregada.',
      )
    )
      this.photo.reset();
  }
  /** Cambia la portada o solicita confirmación antes de eliminar una imagen. */
  async photoAction(photo: RoomPhoto, remove: boolean): Promise<void> {
    if (remove && !window.confirm('¿Eliminar esta foto de la habitación?')) return;
    await this.persist(
      () =>
        remove ? this.state.api.deletePhoto(photo.id) : this.state.api.principalPhoto(photo.id),
      remove ? 'Foto eliminada.' : 'Portada actualizada.',
    );
  }
  /** El final es exclusivo: el día indicado como fin vuelve a quedar libre. */
  async addBlock(): Promise<void> {
    if (this.state.busy() || this.state.loading() || this.state.uncertain() || !this.state.ready())
      return;
    this.state.notice.set('');
    const id = this.selectedId(),
      data = this.block.getRawValue();
    if (
      !id ||
      this.block.invalid ||
      !data.motivo.trim() ||
      data.fechaInicio >= data.fechaFin ||
      ![1, 2].includes(Number(data.tipo))
    ) {
      this.state.error.set(
        'Revisá las fechas y el motivo del bloqueo. El fin debe ser posterior al inicio.',
      );
      return;
    }
    if (
      await this.persist(
        () =>
          this.state.api.addBlock(id, {
            ...data,
            tipo: Number(data.tipo),
            motivo: data.motivo.trim(),
          }),
        'Bloqueo creado.',
      )
    )
      this.block.reset();
  }
  /** Desactiva un bloqueo conservando su registro para consulta. */
  async deactivate(block: RoomBlock): Promise<void> {
    if (
      !window.confirm(
        '¿Desactivar este bloqueo? Las fechas podrán volver a ofrecerse si no hay otras restricciones.',
      )
    )
      return;
    await this.persist(() => this.state.api.deactivateBlock(block.id), 'Bloqueo desactivado.');
  }
  /** Solicita un cambio operativo con motivo; reservado y ocupado son administrados por recepción. */
  async changeState(): Promise<void> {
    if (this.state.busy() || this.state.loading() || this.state.uncertain() || !this.state.ready())
      return;
    this.state.notice.set('');
    const id = this.selectedId(),
      data = this.status.getRawValue();
    if (
      !id ||
      this.status.invalid ||
      !data.motivo.trim() ||
      ![1, 4, 5, 6, 7].includes(Number(data.estado))
    )
      return;
    if (
      !window.confirm(
        '¿Confirmar el cambio de estado de esta habitación? Quedará registrado con tu usuario.',
      )
    )
      return;
    if (
      await this.persist(
        () => this.state.api.changeState(id, Number(data.estado), data.motivo.trim()),
        'Estado actualizado.',
      )
    )
      this.status.reset();
  }
  /** Copia una amenidad del catálogo para editarla sin cambiar todavía sus asignaciones. */
  editAmenity(item?: InventoryAmenity): void {
    this.amenityId.set(item?.id ?? null);
    this.amenity.reset({ nombre: item?.nombre ?? '', descripcion: item?.descripcion ?? '' });
  }
  /** Registra o modifica un elemento reutilizable del catálogo global. */
  async saveAmenity(): Promise<void> {
    if (this.state.busy() || this.state.loading() || this.state.uncertain() || !this.state.ready())
      return;
    this.state.notice.set('');
    const data = this.amenity.getRawValue();
    if (this.amenity.invalid || !data.nombre.trim()) return;
    if (
      await this.persist(
        () =>
          this.state.api.saveAmenity(
            { nombre: data.nombre.trim(), descripcion: data.descripcion.trim() || null },
            this.amenityId() ?? undefined,
          ),
        'Catálogo de amenidades actualizado.',
      )
    )
      this.editAmenity();
  }
  /** Retira una amenidad de nuevas asignaciones sin borrar su uso histórico. */
  async toggleAmenity(item: InventoryAmenity): Promise<void> {
    if (
      !window.confirm(
        item.activo
          ? '¿Desactivar esta amenidad para nuevas asignaciones?'
          : '¿Reactivar esta amenidad?',
      )
    )
      return;
    await this.persist(
      () => this.state.api.amenityActive(item.id, !item.activo),
      'Estado de amenidad actualizado.',
    );
  }
  /** Refresca la habitación solo después de una escritura confirmada y conserva los errores de la recarga. */
  private async persist(operation: () => Promise<unknown>, message: string): Promise<boolean> {
    const result = await this.state.write(operation, message);
    if (!result) return false;
    await this.load();
    return true;
  }
}
