import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { apiFailure } from '../../../../ContratosFrontend/api-error';
import type {
  RestaurantCategory,
  RestaurantDish,
} from '../../../../ContratosFrontend/restaurante.models';
import { RestauranteApiService } from '../core/restaurante/restaurante-api.service';
import { normalizeReceptionSearch } from '../core/recepcion/recepcion-search';
import { AdminNav } from '../shared/admin-nav/admin-nav';
import { Skeleton } from '../shared/skeleton/skeleton';

interface DishEditor {
  id: number;
  name: string;
  description: string;
  category: string;
  categoryId: number;
  price: number;
  minutes: number;
  available: boolean;
}
/** Administración real de platillos; usa IDs del catálogo y guarda disponibilidad con los demás campos. */
@Component({
  selector: 'app-administrar-menu',
  imports: [CurrencyPipe, ReactiveFormsModule, RouterLink, AdminNav, Skeleton],
  templateUrl: './administrar-menu.html',
  styleUrls: [
    '../shared/explorer.css',
    '../shared/recepcion.css',
    '../shared/operacion.css',
    '../shared/administracion.css',
  ],
})
export class AdministrarMenu {
  private readonly api = inject(RestauranteApiService);
  readonly categories = signal<RestaurantCategory[]>([]);
  readonly items = signal<RestaurantDish[]>([]);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly uncertain = signal(false);
  readonly query = signal('');
  readonly category = signal('');
  readonly selectedId = signal<number | null>(null);
  readonly creating = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly editors = computed(() =>
    this.items().map((d) => ({
      id: d.id,
      name: d.nombre,
      description: d.descripcion,
      category: d.categoriaNombre,
      categoryId: d.categoriaId,
      price: d.precio,
      minutes: d.tiempoPreparacionMinutos,
      available: d.disponible,
    })),
  );
  readonly selected = computed(() => this.editors().find((d) => d.id === this.selectedId()));
  readonly filtered = computed(() => {
    const q = normalizeReceptionSearch(this.query());
    return this.editors().filter(
      (d) =>
        (!this.category() || d.category === this.category()) &&
        normalizeReceptionSearch(d.name + ' ' + d.category).includes(q),
    );
  });
  readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    }),
    description: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(500)],
    }),
    category: new FormControl(0, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(1)],
    }),
    price: new FormControl(0, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0.01), Validators.max(100000)],
    }),
    minutes: new FormControl(15, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(1), Validators.max(300)],
    }),
    available: new FormControl(true, { nonNullable: true }),
  });
  /** Carga la carta y las categorías desde el servidor. */
  ngOnInit(): void {
    void this.load();
  }
  /** Actualizar obliga a revisar y volver a seleccionar antes de repetir un guardado desconocido. */
  async load(): Promise<void> {
    if (this.loading() || this.busy()) return;
    this.loading.set(true);
    this.error.set('');
    try {
      const [items, categories] = await Promise.all([this.api.menu(), this.api.categories()]);
      this.items.set(items);
      this.categories.set(categories);
      this.selectedId.set(null);
      this.creating.set(false);
      this.uncertain.set(false);
      this.form.enable();
    } catch (error) {
      this.error.set(apiFailure(error).message);
    } finally {
      this.loading.set(false);
    }
  }
  /** Copia un platillo al editor sin modificar el catálogo ni el precio de pedidos anteriores. */
  edit(item?: DishEditor): void {
    if (this.busy() || this.uncertain()) return;
    this.selectedId.set(item?.id ?? null);
    this.creating.set(!item);
    this.form.reset({
      name: item?.name ?? '',
      description: item?.description ?? '',
      category: item?.categoryId ?? this.categories()[0]?.id ?? 0,
      price: item?.price ?? 0,
      minutes: item?.minutes ?? 15,
      available: item?.available ?? true,
    });
    this.error.set('');
    this.notice.set('');
  }
  /** Valida, guarda una sola vez y refresca el catálogo sin perder el aviso de éxito si falla la lectura posterior. */
  async save(): Promise<void> {
    if (this.busy() || this.uncertain() || (!this.selected() && !this.creating())) return;
    this.form.markAllAsTouched();
    const v = this.form.getRawValue();
    if (
      this.form.invalid ||
      !v.name.trim() ||
      !v.description.trim() ||
      !Number.isInteger(v.minutes) ||
      !this.categories().some((c) => c.id === +v.category) ||
      Math.abs(v.price * 100 - Math.round(v.price * 100)) > 0.000001
    ) {
      this.error.set(
        'Revisá nombre, descripción, categoría, precio con dos decimales y minutos enteros.',
      );
      return;
    }
    this.busy.set(true);
    this.form.disable();
    this.error.set('');
    this.notice.set('');
    try {
      const saved = await this.api.saveDish(
        {
          categoriaId: +v.category,
          nombre: v.name.trim(),
          descripcion: v.description.trim(),
          precio: v.price,
          tiempoPreparacionMinutos: v.minutes,
          disponible: v.available,
        },
        this.selectedId() ?? undefined,
      );
      this.notice.set('Platillo guardado en el catálogo real.');
      try {
        this.items.set(await this.api.menu());
        this.selectedId.set(saved.id);
        this.creating.set(false);
        this.form.markAsPristine();
      } catch {
        this.selectedId.set(null);
        this.creating.set(false);
        this.error.set(
          'El platillo se guardó, pero no se pudo actualizar la lista. Actualizá antes de seguir.',
        );
      }
    } catch (error) {
      const failure = apiFailure(error);
      this.error.set(failure.message);
      if (failure.status === 0 || failure.status >= 500) this.uncertain.set(true);
    } finally {
      this.busy.set(false);
      if (!this.uncertain()) this.form.enable();
    }
  }
}
