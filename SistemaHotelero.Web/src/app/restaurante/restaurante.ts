import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { SalonApiService } from '../core/restaurante/salon-api.service';
import { apiFailure } from '../../../../ContratosFrontend/api-error';
import { tableAreas, type SalonTable } from '../../../../ContratosFrontend/salon.models';
import { Skeleton } from '../shared/skeleton/skeleton';
/** Plano esquemático del inventario real; los colores proceden de reservas, pedidos y saldos del backend. */
@Component({
  selector: 'app-restaurante',
  imports: [RouterLink, Skeleton, CurrencyPipe, DatePipe],
  templateUrl: './restaurante.html',
  styleUrls: [
    '../shared/explorer.css',
    './restaurante.css',
    './table-detail.css',
    './restaurant-dialog.css',
  ],
})
export class Restaurante {
  readonly detailDialog = viewChild<ElementRef<HTMLDialogElement>>('detailDialog');
  private readonly api = inject(SalonApiService);
  readonly areas = ['Todas las áreas', 'Restaurante', 'Piscina', 'Bar'];
  readonly mapAreas = ['Restaurante', 'Piscina', 'Bar'];
  readonly states = [
    'Libre',
    'Reservada',
    'Por tomar orden',
    'En preparación',
    'Listo para servir',
    'Atendida',
    'Por cobrar',
  ];
  readonly area = signal('Todas las áreas');
  readonly statusFilter = signal('Todos');
  readonly tables = signal<SalonTable[]>([]);
  readonly selectedId = signal<number | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly updated = signal('');
  readonly selected = computed(() => this.tables().find((t) => t.id === this.selectedId()) ?? null);
  readonly filteredTables = computed(() =>
    this.tables().filter(
      (t) =>
        (this.area() === 'Todas las áreas' || tableAreas[t.ubicacion] === this.area()) &&
        (this.statusFilter() === 'Todos' || t.estado === this.statusFilter()),
    ),
  );
  readonly matchingIds = computed(() => new Set(this.filteredTables().map((t) => t.id)));
  readonly people = computed(() =>
    this.tables()
      .filter((t) => t.estado !== 'Reservada')
      .reduce((s, t) => s + t.personas, 0),
  );
  readonly needsAttention = computed(
    () =>
      this.count('Por tomar orden') + this.count('Listo para servir') + this.count('Por cobrar'),
  );
  readonly areaNames = tableAreas;
  /** Lee un nuevo corte del salón; una caída no conserva mesas aparentemente libres. */
  ngOnInit(): void {
    void this.load();
  }
  async load(): Promise<void> {
    if (this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    this.selectedId.set(null);
    this.detailDialog()?.nativeElement.close?.();
    try {
      const map = await this.api.map();
      this.tables.set(map.mesas);
      this.updated.set(map.consultadoUtc);
    } catch (error) {
      this.tables.set([]);
      this.updated.set('');
      this.error.set(apiFailure(error).message);
    } finally {
      this.loading.set(false);
    }
  }
  /** Cuenta estados reales para los avisos accesibles de atención. */
  count(status: string): number {
    return this.tables().filter((t) => t.estado === status).length;
  }
  /** Mantiene posiciones agrupadas por ubicación aunque un filtro atenúe otras mesas. */
  tablesForArea(area: string): SalonTable[] {
    return this.tables().filter((t) => tableAreas[t.ubicacion] === area);
  }
  /** Reutiliza las clases de la identidad visual sin guardar colores en la base de datos. */
  tone(status: string): string {
    return (
      (
        {
          Libre: 'free',
          Reservada: 'reserved',
          'Por tomar orden': 'waiting',
          'En preparación': 'preparing',
          'Listo para servir': 'ready',
          Atendida: 'served',
          'Por cobrar': 'payment',
        } as Record<string, string>
      )[status] ?? 'free'
    );
  }
  /** Cambia el área sin dejar abierto el detalle de una mesa oculta. */
  chooseArea(area: string): void {
    this.area.set(area);
    this.clearSelectionIfHidden();
  }
  /** Los avisos filtran todas las áreas y se desactivan al pulsar de nuevo. */
  showStatus(status: string): void {
    this.area.set('Todas las áreas');
    this.filterStatus(this.statusFilter() === status ? 'Todos' : status);
  }
  /** Actualiza el filtro visual sin modificar el estado de ninguna mesa. */
  filterStatus(status: string): void {
    this.statusFilter.set(status);
    this.clearSelectionIfHidden();
  }
  /** Abre un diálogo nativo con foco y cierre por Escape. */
  chooseTable(table: SalonTable): void {
    this.selectedId.set(table.id);
    this.detailDialog()?.nativeElement.showModal?.();
  }
  /** Cierra el diálogo cuando la mesa deja de pertenecer al resultado. */
  private clearSelectionIfHidden(): void {
    if (!this.matchingIds().has(this.selectedId() ?? -1)) {
      this.selectedId.set(null);
      this.detailDialog()?.nativeElement.close?.();
    }
  }
}
