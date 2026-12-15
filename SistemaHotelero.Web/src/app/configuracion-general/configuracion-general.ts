import { Component, effect, inject, signal, untracked } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { settingError } from '../../../../ContratosFrontend/administracion.models';
import type { HotelSetting, HotelTax } from '../../../../ContratosFrontend/administracion.models';
import { validMoney } from '../../../../ContratosFrontend/inventario.models';
import { AdministracionApiService } from '../core/administracion/administracion-api.service';
import { AdminOperationStateService } from '../core/administracion/admin-operation-state.service';
import { AdminNav } from '../shared/admin-nav/admin-nav';
import { Skeleton } from '../shared/skeleton/skeleton';

/** Edita parámetros operativos reales y vigencias tributarias sin sustituirlos por valores de demostración. */
@Component({
  selector: 'app-configuracion-general',
  imports: [ReactiveFormsModule, AdminNav, Skeleton],
  providers: [AdminOperationStateService],
  templateUrl: './configuracion-general.html',
  styleUrls: [
    '../shared/explorer.css',
    '../shared/recepcion.css',
    '../shared/operacion.css',
    '../shared/administracion.css',
    '../shared/inventario-admin.css',
  ],
})
export class ConfiguracionGeneral {
  readonly state = inject(AdminOperationStateService);
  private readonly api = inject(AdministracionApiService);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly tab = signal('Parámetros');
  readonly settings = signal<HotelSetting[]>([]);
  readonly taxes = signal<HotelTax[]>([]);
  readonly draft = signal<Record<string, string>>({});
  readonly closeId = signal<number | null>(null);
  readonly until = signal('');
  readonly labels: Record<string, string> = {
    HoraCheckOut: 'Hora de salida',
    HoraCheckIn: 'Hora de entrada de referencia',
    AnticipoTipo: 'Cálculo del anticipo',
    AnticipoValor: 'Anticipo porcentual (%)',
    HorasExpiracionPendiente: 'Horas para pagar una reserva pendiente',
    PrefijoReserva: 'Prefijo de reservaciones',
    RecargoLateCheckOutPorHora: 'Recargo por hora de salida tardía',
    Moneda: 'Moneda',
    ZonaHoraria: 'Zona horaria',
  };
  readonly tax = this.fb.group({
    nombre: ['', [Validators.required, Validators.maxLength(60)]],
    ambito: [1],
    porcentaje: [0, [Validators.min(0), Validators.max(100)]],
    vigenteDesde: ['', Validators.required],
    vigenteHasta: [''],
  });
  constructor() {
    effect(() => {
      this.state.identity();
      untracked(() => {
        this.settings.set([]);
        this.taxes.set([]);
        this.draft.set({});
        this.tax.reset();
        this.closeId.set(null);
        this.until.set('');
        void this.load();
      });
    });
  }
  /** Recarga parámetros y tributos juntos, conservando el aviso de una escritura que ya terminó. */
  async load(): Promise<void> {
    await this.state.read(
      () => Promise.all([this.api.settings(), this.api.taxes()]),
      ([settings, taxes]) => {
        this.settings.set(settings);
        this.taxes.set(taxes);
        this.reset();
      },
      () => {
        this.settings.set([]);
        this.taxes.set([]);
        this.draft.set({});
      },
    );
  }
  /** Descarta cambios del formulario; no restaura valores inventados ni escribe en la base de datos. */
  reset(): void {
    this.draft.set(Object.fromEntries(this.settings().map((s) => [s.clave, s.valor])));
  }
  /** Modifica únicamente el valor local del parámetro elegido. */
  change(key: string, value: string): void {
    this.draft.update((values) => ({ ...values, [key]: value }));
  }
  /** Guarda solamente diferencias, con los valores originales para detectar ediciones simultáneas. */
  async save(): Promise<void> {
    if (!this.canWrite()) return;
    const changes = this.settings()
      .filter((s) => s.editable && (this.draft()[s.clave] ?? '').trim() !== s.valor)
      .map((s) => ({
        clave: s.clave,
        valor: (this.draft()[s.clave] ?? '').trim(),
        valorEsperado: s.valor,
      }));
    if (!changes.length) {
      this.state.notice.set('No hay cambios por guardar.');
      return;
    }
    const error = changes.map((s) => settingError(s.clave, s.valor)).find(Boolean);
    if (error) {
      this.state.error.set(error);
      return;
    }
    if (await this.state.write(() => this.api.saveSettings(changes), 'Configuración guardada.'))
      await this.load();
  }
  /** Crea una nueva vigencia tributaria; el servidor rechaza superposiciones de un mismo ámbito. */
  async createTax(): Promise<void> {
    if (!this.canWrite()) return;
    const data = this.tax.getRawValue();
    if (
      this.tax.invalid ||
      !data.nombre.trim() ||
      ![1, 2].includes(data.ambito) ||
      !validMoney(data.porcentaje) ||
      data.porcentaje > 100 ||
      (data.vigenteHasta && data.vigenteHasta < data.vigenteDesde)
    ) {
      this.state.error.set('Revisá nombre, porcentaje y vigencia del impuesto.');
      return;
    }
    if (!window.confirm('¿Crear esta vigencia de impuesto para nuevas operaciones?')) return;
    if (
      await this.state.write(
        () =>
          this.api.createTax({
            ...data,
            nombre: data.nombre.trim(),
            vigenteHasta: data.vigenteHasta || null,
          }),
        'Vigencia tributaria creada.',
      )
    ) {
      this.tax.reset();
      await this.load();
    }
  }
  /** Cierra una vigencia de forma explícita, sin modificar tasas de documentos existentes. */
  async closeTax(tax: HotelTax): Promise<void> {
    if (
      !this.canWrite() ||
      !this.until() ||
      !window.confirm(
        '¿Cerrar la vigencia en esta fecha incluida? Una tasa nueva debe comenzar después.',
      )
    )
      return;
    if (
      await this.state.write(
        () => this.api.closeTax(tax.id, this.until()),
        'Cierre de vigencia guardado.',
      )
    ) {
      this.closeId.set(null);
      this.until.set('');
      await this.load();
    }
  }
  /** Pausa nuevas escrituras si todavía no se conoce el resultado de la operación anterior. */
  private canWrite(): boolean {
    return (
      this.state.allowed() &&
      this.state.ready() &&
      !this.state.busy() &&
      !this.state.loading() &&
      !this.state.uncertain()
    );
  }
}
