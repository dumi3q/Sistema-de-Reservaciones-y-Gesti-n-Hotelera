import { inject, Injectable } from '@angular/core';
import type {
  AuditFilter,
  AuditPage,
  BookingReport,
  FinancialReport,
  HotelPanel,
  OccupancyReport,
  ReportRange,
  RestaurantReport,
} from '../../../../../ContratosFrontend/informacion.models';
import { shiftDate } from '../../../../../ContratosFrontend/informacion.models';
import { ApiClientService } from '../api/api-client.service';

/** Traduce los filtros visibles a los contratos existentes, sin mezclar fechas inclusivas y exclusivas. */
@Injectable({ providedIn: 'root' })
export class InformacionApiService {
  private readonly api = inject(ApiClientService);
  /** El período limita la agenda, no cambia el momento del inventario actual. */
  panel(desde: string, hasta: string): Promise<HotelPanel> {
    return this.api.request('GET', `Panel/Resumen?desde=${desde}&hasta=${hasta}`);
  }
  /** Noches confirmadas y vendibles del período final exclusivo. */
  occupancy(range: ReportRange): Promise<OccupancyReport> {
    return this.api.request('GET', 'Reporte/Ocupacion?' + this.rangeQuery(range));
  }
  /** Reservas con entrada dentro del período y sus agrupaciones reales. */
  bookings(range: ReportRange): Promise<BookingReport> {
    return this.api.request('GET', 'Reporte/Reservaciones?' + this.rangeQuery(range));
  }
  /** Estos endpoints usan último día incluido: se transforma el primer día excluido de la interfaz. */
  financial(range: ReportRange): Promise<FinancialReport> {
    return this.api.request(
      'GET',
      `Reportes/Financiero?desde=${range.desde}&hasta=${shiftDate(range.hasta, -1)}`,
    );
  }
  /** Importes de pedidos entregados, distintos de los pagos recibidos en caja. */
  restaurant(range: ReportRange): Promise<RestaurantReport> {
    return this.api.request(
      'GET',
      `Reportes/Restaurante?desde=${range.desde}&hasta=${shiftDate(range.hasta, -1)}`,
    );
  }
  /** Aplica búsqueda, fechas, entidad, acción y resultado antes de paginar en SQL. */
  audit(filter: AuditFilter, page: number): Promise<AuditPage> {
    const query = new URLSearchParams({
      ...filter,
      hasta: shiftDate(filter.hasta, -1),
      pagina: String(page),
      tamanoPagina: '20',
    });
    return this.api.request('GET', 'Auditoria/Listar?' + query.toString());
  }
  /** Los filtros de edificio y tipo aplican solo a los informes de hospedaje. */
  private rangeQuery(range: ReportRange): string {
    const query = new URLSearchParams({ desde: range.desde, hasta: range.hasta });
    if (range.edificioId) query.set('edificioId', String(range.edificioId));
    if (range.tipoHabitacionId) query.set('tipoHabitacionId', String(range.tipoHabitacionId));
    return query.toString();
  }
}
