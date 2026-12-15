import { CurrencyPipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { validMoney } from '../../../../ContratosFrontend/inventario.models';
import type { InventoryRule, InventoryType } from '../../../../ContratosFrontend/inventario.models';
import { InventarioStateService } from '../core/inventario/inventario-state.service';
import { AdminNav } from '../shared/admin-nav/admin-nav';
import { Skeleton } from '../shared/skeleton/skeleton';

/** Edita tipos y reglas reales de hospedaje; las cotizaciones y reservas se calculan en la API. */
@Component({
  selector: 'app-administrar-tarifas',
  imports: [CurrencyPipe, ReactiveFormsModule, AdminNav, Skeleton],
  providers: [InventarioStateService],
  templateUrl: './administrar-tarifas.html',
  styleUrls: [
    '../shared/explorer.css',
    '../shared/recepcion.css',
    '../shared/operacion.css',
    '../shared/administracion.css',
    '../shared/inventario-admin.css',
  ],
})
export class AdministrarTarifas {
  readonly state = inject(InventarioStateService);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly tab = signal('Tipos');
  readonly typeId = signal<number | null>(null);
  readonly ruleId = signal<number | null>(null);
  readonly query = signal('');
  readonly page = signal(1);
  readonly weekdays = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  readonly filteredTypes = computed(() =>
    this.state
      .types()
      .filter((t) =>
        t.nombre.toLocaleLowerCase().includes(this.query().trim().toLocaleLowerCase()),
      ),
  );
  readonly filteredRules = computed(() =>
    this.state
      .rules()
      .filter((r) =>
        (r.nombre + ' ' + r.tipoHabitacionNombre)
          .toLocaleLowerCase()
          .includes(this.query().trim().toLocaleLowerCase()),
      ),
  );
  readonly total = computed(() =>
    this.tab() === 'Tipos' ? this.filteredTypes().length : this.filteredRules().length,
  );
  readonly pages = computed(() => Math.max(1, Math.ceil(this.total() / 15)));
  readonly types = computed(() =>
    this.filteredTypes().slice((this.page() - 1) * 15, this.page() * 15),
  );
  readonly rules = computed(() =>
    this.filteredRules().slice((this.page() - 1) * 15, this.page() * 15),
  );
  readonly form = this.fb.group({
    nombre: ['', [Validators.required, Validators.maxLength(60)]],
    descripcion: ['', [Validators.required, Validators.maxLength(500)]],
    capacidadAdultos: [2, [Validators.min(1), Validators.max(255)]],
    capacidadNinos: [0, [Validators.min(0), Validators.max(255)]],
    capacidadMaxima: [2, [Validators.min(1), Validators.max(255)]],
    ocupacionBase: [2, [Validators.min(1), Validators.max(255)]],
    precioBasePorNoche: [0, [Validators.required, Validators.min(0.01)]],
    precioPersonaAdicional: [0, Validators.min(0)],
  });
  readonly rule = this.fb.group({
    nombre: ['', [Validators.required, Validators.maxLength(100)]],
    tipoHabitacionId: [0],
    tipo: [1],
    fechaInicio: [''],
    fechaFin: [''],
    diaSemana: [6],
    tipoAjuste: [1],
    valor: [0],
    prioridad: [0],
  });

  constructor() {
    effect(() => {
      this.state.identity();
      untracked(() => {
        this.chooseType();
        this.chooseRule();
        void this.load();
      });
    });
  }
  /** Carga tipos y reglas desde la API y elimina cualquier error de una consulta anterior. */
  async load(): Promise<void> {
    if (await this.state.load('tariffs')) this.page.set(Math.min(this.page(), this.pages()));
  }
  /** Abre un tipo existente o limpia el editor para crear uno nuevo. */
  chooseType(type?: InventoryType): void {
    if (this.state.busy()) return;
    this.typeId.set(type?.id ?? null);
    this.form.reset(
      type
        ? {
            nombre: type.nombre,
            descripcion: type.descripcion,
            capacidadAdultos: type.capacidadAdultos,
            capacidadNinos: type.capacidadNinos,
            capacidadMaxima: type.capacidadMaxima,
            ocupacionBase: type.ocupacionBase,
            precioBasePorNoche: type.precioBasePorNoche,
            precioPersonaAdicional: type.precioPersonaAdicional,
          }
        : undefined,
    );
  }
  /** Valida capacidad y precisión monetaria antes de enviar una única operación. */
  async saveType(): Promise<void> {
    if (this.state.busy() || this.state.loading() || this.state.uncertain() || !this.state.ready())
      return;
    this.state.notice.set('');
    this.form.markAllAsTouched();
    const data = this.form.getRawValue();
    if (
      this.form.invalid ||
      !data.nombre.trim() ||
      !data.descripcion.trim() ||
      [data.capacidadAdultos, data.capacidadNinos, data.capacidadMaxima, data.ocupacionBase].some(
        (n) => !Number.isInteger(n),
      ) ||
      data.capacidadMaxima > data.capacidadAdultos + data.capacidadNinos ||
      data.ocupacionBase > data.capacidadMaxima ||
      !validMoney(data.precioBasePorNoche, 0.01) ||
      !validMoney(data.precioPersonaAdicional)
    ) {
      this.state.error.set(
        'Revisá las capacidades, la ocupación base y los precios con máximo dos decimales.',
      );
      return;
    }
    const result = await this.state.write(
      () =>
        this.state.api.saveType(
          { ...data, nombre: data.nombre.trim(), descripcion: data.descripcion.trim() },
          this.typeId() ?? undefined,
        ),
      'Tipo y tarifas guardados. Las reservas existentes conservan sus precios.',
    );
    if (result) {
      this.typeId.set(result.value.id);
      await this.load();
    }
  }
  /** Cambia la disponibilidad del tipo de forma explícita sin borrar su historial. */
  async toggleType(type: InventoryType): Promise<void> {
    if (
      !window.confirm(
        type.activo
          ? '¿Desactivar este tipo para nuevas reservas? Las reservas existentes se conservan.'
          : '¿Reactivar este tipo de habitación?',
      )
    )
      return;
    await this.persist(
      () => this.state.api.typeActive(type.id, !type.activo),
      'Estado del tipo actualizado.',
    );
  }
  /** Abre una regla real; las fechas no utilizadas se omiten al guardar. */
  chooseRule(rule?: InventoryRule): void {
    if (this.state.busy()) return;
    this.ruleId.set(rule?.id ?? null);
    this.rule.reset(
      rule
        ? {
            nombre: rule.nombre,
            tipoHabitacionId: rule.tipoHabitacionId ?? 0,
            tipo: rule.tipo,
            fechaInicio: rule.fechaInicio ?? '',
            fechaFin: rule.fechaFin ?? '',
            diaSemana: rule.diaSemana ?? 6,
            tipoAjuste: rule.tipoAjuste,
            valor: rule.valor,
            prioridad: rule.prioridad,
          }
        : undefined,
    );
  }
  /** Comprueba modalidad, fechas, precisión y rango de ajustes; la API resuelve la regla aplicable. */
  async saveRule(): Promise<void> {
    if (this.state.busy() || this.state.loading() || this.state.uncertain() || !this.state.ready())
      return;
    this.state.notice.set('');
    const data = this.rule.getRawValue();
    const season = Number(data.tipo) === 1,
      percent = Number(data.tipoAjuste) === 1;
    if (
      this.rule.invalid ||
      !data.nombre.trim() ||
      ![1, 2].includes(Number(data.tipo)) ||
      ![1, 2].includes(Number(data.tipoAjuste)) ||
      !validMoney(Math.abs(data.valor)) ||
      (percent && (data.valor < -100 || data.valor > 500)) ||
      !Number.isInteger(data.prioridad) ||
      Math.abs(data.prioridad) > 2147483647 ||
      (season
        ? !data.fechaInicio || !data.fechaFin || data.fechaInicio > data.fechaFin
        : !Number.isInteger(Number(data.diaSemana)) ||
          Number(data.diaSemana) < 1 ||
          Number(data.diaSemana) > 7)
    ) {
      this.state.error.set(
        'Revisá nombre, fechas o día, prioridad entera y ajuste de tarifa. Los porcentajes admiten de -100 a 500.',
      );
      return;
    }
    const request = {
      ...data,
      nombre: data.nombre.trim(),
      tipoHabitacionId: Number(data.tipoHabitacionId) || null,
      tipo: Number(data.tipo),
      tipoAjuste: Number(data.tipoAjuste),
      fechaInicio: season ? data.fechaInicio : null,
      fechaFin: season ? data.fechaFin : null,
      diaSemana: season ? null : Number(data.diaSemana),
    };
    const result = await this.state.write(
      () => this.state.api.saveRule(request, this.ruleId() ?? undefined),
      'Regla guardada para nuevas cotizaciones.',
    );
    if (result) {
      this.ruleId.set(result.value.id);
      await this.load();
    }
  }
  /** Reactiva o retira una regla después de confirmar la decisión. */
  async toggleRule(rule: InventoryRule): Promise<void> {
    if (
      !window.confirm(
        rule.activo
          ? '¿Desactivar esta regla para nuevas cotizaciones?'
          : '¿Reactivar esta regla de tarifa?',
      )
    )
      return;
    await this.persist(
      () => this.state.api.ruleActive(rule.id, !rule.activo),
      'Estado de la regla actualizado.',
    );
  }
  /** Conserva el mensaje de escritura confirmada incluso si la recarga posterior falla. */
  private async persist(operation: () => Promise<unknown>, message: string): Promise<void> {
    if (await this.state.write(operation, message)) await this.load();
  }
}
