import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import type {
  BookingReport,
  FinancialReport,
  OccupancyReport,
  ReportRange,
  RestaurantReport,
} from '../../../../ContratosFrontend/informacion.models';
import {
  downloadCsv,
  hotelToday,
  shiftDate,
  validReportRange,
} from '../../../../ContratosFrontend/informacion.models';
import type {
  InventoryBuilding,
  InventoryType,
} from '../../../../ContratosFrontend/inventario.models';
import { InformacionApiService } from '../core/informacion/informacion-api.service';
import { InformacionStateService } from '../core/informacion/informacion-state.service';
import { InventarioApiService } from '../core/inventario/inventario-api.service';
import { Skeleton } from '../shared/skeleton/skeleton';

/** Consulta reportes del servidor y exporta solamente el resultado confirmado con su período aplicado. */
@Component({
  selector: 'app-reportes',
  imports: [CurrencyPipe, DatePipe, Skeleton],
  providers: [InformacionStateService],
  templateUrl: './reportes.html',
  styleUrls: [
    '../shared/explorer.css',
    '../shared/recepcion.css',
    '../shared/administracion.css',
    '../shared/inventario-admin.css',
    './reportes.css',
  ],
})
export class Reportes {
  readonly state = inject(InformacionStateService);
  private readonly api = inject(InformacionApiService);
  private readonly inventory = inject(InventarioApiService);
  readonly start = signal(hotelToday());
  readonly end = signal(shiftDate(this.start(), 1));
  readonly building = signal('');
  readonly type = signal('');
  readonly tab = signal('Ocupación');
  readonly tabs = computed(() =>
    this.state.administrator()
      ? ['Ocupación', 'Reservaciones', 'Finanzas', 'Restaurante']
      : ['Ocupación', 'Reservaciones'],
  );
  readonly buildings = signal<InventoryBuilding[]>([]);
  readonly types = signal<InventoryType[]>([]);
  readonly applied = signal<ReportRange | null>(null);
  readonly appliedBuilding = computed(
    () => this.buildings().find((b) => b.id === this.applied()?.edificioId)?.nombre ?? 'Todos',
  );
  readonly appliedType = computed(
    () => this.types().find((t) => t.id === this.applied()?.tipoHabitacionId)?.nombre ?? 'Todos',
  );
  readonly occupancy = signal<OccupancyReport | null>(null);
  readonly bookings = signal<BookingReport | null>(null);
  readonly financial = signal<FinancialReport | null>(null);
  readonly restaurant = signal<RestaurantReport | null>(null);
  readonly paymentNames = ['', 'Efectivo', 'Tarjeta', 'Transferencia'];
  readonly orderNames = [
    '',
    'Pendiente',
    'Confirmado',
    'En preparación',
    'Listo',
    'En entrega',
    'Entregado',
    'Cancelado',
  ];
  constructor() {
    effect(() => {
      this.state.identity();
      untracked(() => {
        this.clear();
        this.buildings.set([]);
        this.types.set([]);
        this.applied.set(null);
        void this.load();
      });
    });
  }
  /** Evita mostrar cifras anteriores como si correspondieran a un filtro nuevo que falló. */
  private clear(): void {
    this.occupancy.set(null);
    this.bookings.set(null);
    this.financial.set(null);
    this.restaurant.set(null);
  }
  /** La última consulta gana; un rango inválido no llega a la API ni permite exportar cifras antiguas. */
  async load(): Promise<void> {
    if (!this.state.canReport()) return;
    const tab = this.tab();
    if (!this.tabs().includes(tab)) return;
    if (!validReportRange(this.start(), this.end())) {
      this.state.invalidate();
      this.clear();
      this.state.ready.set(false);
      this.state.error.set(
        'Elegí de 1 a 366 días. La fecha final es el primer día que no se incluye.',
      );
      return;
    }
    const range: ReportRange = {
      desde: this.start(),
      hasta: this.end(),
      ...(this.building() ? { edificioId: Number(this.building()) } : {}),
      ...(this.type() ? { tipoHabitacionId: Number(this.type()) } : {}),
    };
    await this.state.read(
      async () => {
        const [buildings, types] = await Promise.all([
          this.inventory.buildings(),
          this.inventory.types(),
        ]);
        const result =
          tab === 'Ocupación'
            ? await this.api.occupancy(range)
            : tab === 'Reservaciones'
              ? await this.api.bookings(range)
              : tab === 'Finanzas'
                ? await this.api.financial(range)
                : await this.api.restaurant(range);
        return { buildings, types, result };
      },
      ({ buildings, types, result }) => {
        this.clear();
        this.buildings.set(buildings);
        this.types.set(types);
        this.applied.set(range);
        if (tab === 'Ocupación') this.occupancy.set(result as OccupancyReport);
        else if (tab === 'Reservaciones') this.bookings.set(result as BookingReport);
        else if (tab === 'Finanzas') this.financial.set(result as FinancialReport);
        else this.restaurant.set(result as RestaurantReport);
        this.state.notice.set('Reporte actualizado.');
      },
      () => {
        this.clear();
        this.applied.set(null);
      },
    );
  }
  /** Cambia de informe y consulta su contrato específico; los financieros se reservan al administrador. */
  selectTab(tab: string): void {
    if (!this.tabs().includes(tab)) return;
    this.tab.set(tab);
    void this.load();
  }
  /** Imprime únicamente cuando hay un resultado válido del servidor. */
  print(): void {
    if (this.state.ready() && !this.state.loading()) window.print();
  }
  /** CSV con el desglose real del informe elegido y protección contra fórmulas en nombres. */
  exportCsv(): void {
    const range = this.applied();
    if (!range || !this.state.ready() || this.state.loading()) return;
    const rows: (string | number | null)[][] = [
      ['HotelHub', this.tab()],
      ['Desde incluido', range.desde, 'Hasta excluido', range.hasta],
    ];
    const o = this.occupancy(),
      b = this.bookings(),
      f = this.financial(),
      r = this.restaurant();
    if (o) {
      rows.push(
        ['Fecha', 'Noches vendibles', 'Noches ocupadas', 'Bloqueadas', 'Ocupación (%)'],
        ...o.porDia.map((d) => [d.fecha, d.vendibles, d.ocupadas, d.bloqueadas, d.porcentaje]),
        [],
        ['Edificio', 'Noches vendibles', 'Noches ocupadas', 'Ocupación (%)'],
        ...o.porEdificio.map((g) => [g.nombre, g.nochesVendibles, g.nochesOcupadas, g.porcentaje]),
        [],
        ['Tipo', 'Noches vendibles', 'Noches ocupadas', 'Ocupación (%)'],
        ...o.porTipo.map((g) => [g.nombre, g.nochesVendibles, g.nochesOcupadas, g.porcentaje]),
      );
    }
    if (b) {
      rows.push(
        ['Total reservas', b.total],
        ['Canceladas', b.canceladas],
        ['Ingresos de hospedaje', b.ingresos],
        ['Noches vendidas', b.nochesVendidas],
        ['Estado', 'Cantidad'],
        ...b.porEstado.map((e) => [e.nombre, e.cantidad]),
        [],
        ['Tipo', 'Habitaciones reservadas', 'Noches', 'Ingresos'],
        ...b.porTipo.map((t) => [t.nombre, t.habitaciones, t.noches, t.ingresos]),
      );
    }
    if (f) {
      rows.push(
        ['Cobrado', f.totalCobrado],
        ['Devuelto', f.totalDevuelto],
        ['Cobro neto', f.cobroNeto],
        ['Facturado', f.totalFacturado],
        ['Fecha', 'Cobrado', 'Devuelto', 'Neto'],
        ...f.porDia.map((d) => [d.fecha, d.cobrado, d.devuelto, d.cobrado - d.devuelto]),
        [],
        ['Método', 'Pagos', 'Cobrado', 'Devuelto'],
        ...f.porMetodo.map((m) => [
          this.paymentNames[m.metodoPago] ?? String(m.metodoPago),
          m.cantidad,
          m.cobrado,
          m.devuelto,
        ]),
      );
    }
    if (r)
      rows.push(
        ['Pedidos', r.cantidadPedidos],
        ['Entregados', r.cantidadEntregados],
        ['Importe entregado', r.importeEntregado],
        ['Estado', 'Cantidad', 'Importe'],
        ...r.porEstado.map((e) => [
          this.orderNames[e.estado] ?? String(e.estado),
          e.cantidad,
          e.importe,
        ]),
      );
    downloadCsv(`HotelHub-${this.tab()}-${range.desde}-${range.hasta}.csv`, rows);
  }
}
