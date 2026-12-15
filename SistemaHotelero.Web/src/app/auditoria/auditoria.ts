import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import type { AuditFilter, AuditPage } from '../../../../ContratosFrontend/informacion.models';
import {
  downloadCsv,
  hotelToday,
  shiftDate,
  validReportRange,
} from '../../../../ContratosFrontend/informacion.models';
import { InformacionApiService } from '../core/informacion/informacion-api.service';
import { InformacionStateService } from '../core/informacion/informacion-state.service';
import { AdminNav } from '../shared/admin-nav/admin-nav';
import { Skeleton } from '../shared/skeleton/skeleton';

/** Bitácora de solo lectura, con filtros en SQL y exportación explícita de la página consultada. */
@Component({
  selector: 'app-auditoria',
  imports: [DatePipe, AdminNav, Skeleton],
  providers: [InformacionStateService],
  templateUrl: './auditoria.html',
  styleUrls: [
    '../shared/explorer.css',
    '../shared/recepcion.css',
    '../shared/administracion.css',
    '../shared/inventario-admin.css',
    './auditoria.css',
  ],
})
export class Auditoria {
  readonly state = inject(InformacionStateService);
  private readonly api = inject(InformacionApiService);
  readonly start = signal(shiftDate(hotelToday(), -29));
  readonly end = signal(shiftDate(hotelToday(), 1));
  readonly query = signal('');
  readonly entity = signal('');
  readonly action = signal('');
  readonly result = signal('');
  readonly page = signal(1);
  readonly data = signal<AuditPage | null>(null);
  readonly applied = signal<AuditFilter | null>(null);
  readonly pages = computed(() => Math.max(1, Math.ceil((this.data()?.total ?? 0) / 20)));
  readonly resultNames = ['', 'Correcto', 'Fallido', 'Advertencia'];
  constructor() {
    effect(() => {
      this.state.identity();
      untracked(() => {
        this.data.set(null);
        this.applied.set(null);
        void this.load();
      });
    });
  }
  /** Consulta filtros completos antes de paginar; la búsqueda no se limita a los eventos visibles. */
  async load(): Promise<void> {
    if (!this.state.administrator()) return;
    if (!validReportRange(this.start(), this.end())) {
      this.state.invalidate();
      this.data.set(null);
      this.state.ready.set(false);
      this.state.error.set('Elegí de 1 a 366 días, con fecha final exclusiva.');
      return;
    }
    const filter = {
      desde: this.start(),
      hasta: this.end(),
      entidad: this.entity(),
      accion: this.action(),
      resultado: this.result(),
      buscar: this.query().trim(),
    };
    await this.state.read(
      () => this.api.audit(filter, this.page()),
      (data) => {
        this.data.set(data);
        this.applied.set(filter);
      },
      () => {
        this.data.set(null);
        this.applied.set(null);
      },
    );
  }
  /** Reinicia la paginación al aplicar criterios distintos. */
  apply(): void {
    this.page.set(1);
    void this.load();
  }
  /** Vuelve a consultar la página anterior o siguiente con los filtros aplicados, no con cambios sin aplicar. */
  async turnPage(change: number): Promise<void> {
    const filter = this.applied();
    if (!filter || this.state.loading()) return;
    const page = this.page() + change;
    if (page < 1 || page > this.pages()) return;
    this.page.set(page);
    await this.state.read(
      () => this.api.audit(filter, page),
      (data) => this.data.set(data),
      () => this.data.set(null),
    );
  }
  /** Exporta esta página sin IP ni datos de detalle; el nombre identifica la página para evitar confundirla con toda la bitácora. */
  exportCsv(): void {
    const data = this.data(),
      filter = this.applied();
    if (!data || !filter || !this.state.ready() || this.state.loading()) return;
    downloadCsv(`HotelHub-auditoria-${filter.desde}-${filter.hasta}-pagina-${data.pagina}.csv`, [
      ['ID', 'Fecha UTC', 'Usuario', 'Acción', 'Entidad', 'Registro', 'Resultado'],
      ...data.registros.map((r) => [
        r.id,
        r.fechaUtc,
        r.nombreUsuario ?? 'Sistema',
        r.accion,
        r.entidad,
        r.entidadId,
        this.resultNames[r.resultado] ?? String(r.resultado),
      ]),
    ]);
  }
}
