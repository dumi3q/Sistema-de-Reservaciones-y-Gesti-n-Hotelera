import { inject, Injectable } from '@angular/core';
import type {
  AvailableTable,
  SalonMap,
  TableBooking,
  TableBookingRequest,
} from '../../../../../ContratosFrontend/salon.models';
import { ApiClientService } from '../api/api-client.service';
/** Transporte del salón; las reglas de ocupación y autorización se validan en el servidor. */
@Injectable({ providedIn: 'root' })
export class SalonApiService {
  private readonly api = inject(ApiClientService);
  /** Búsqueda pública sin recuperar reservas de otros clientes. */
  available(start: string, end: string, persons: number): Promise<AvailableTable[]> {
    return this.api.request(
      'GET',
      `Mesa/Disponibles?inicio=${encodeURIComponent(start)}&fin=${encodeURIComponent(end)}&personas=${persons}`,
    );
  }
  /** Estado operativo de todas las mesas, reservado al personal. */
  map(): Promise<SalonMap> {
    return this.api.request('GET', 'Mesa/Mapa');
  }
  /** El historial del huésped siempre usa propios=true; el personal puede filtrar una agenda. */
  bookings(page: number, own: boolean, start?: string, end?: string): Promise<TableBooking[]> {
    return this.api.request(
      'GET',
      `ReservacionMesa/Listar?pagina=${page}&tamanoPagina=20&propios=${own}${start ? '&desde=' + encodeURIComponent(start) : ''}${end ? '&hasta=' + encodeURIComponent(end) : ''}`,
    );
  }
  /** Crea solo después de que el cliente confirme una disponibilidad consultada. */
  reserve(request: TableBookingRequest): Promise<{ reservacionMesaId: number }> {
    return this.api.request('POST', 'ReservacionMesa/Crear', request);
  }
  /** Cancela reservas futuras sin pedidos asociados. */
  cancel(id: number): Promise<void> {
    return this.api.request('PATCH', 'ReservacionMesa/Cancelar/' + id);
  }
  /** Registra llegada o finalización con el estado que el trabajador confirmó. */
  service(id: number, state: number, expected: number): Promise<void> {
    return this.api.request('PATCH', 'ReservacionMesa/Servicio/' + id, {
      estado: state,
      estadoEsperado: expected,
    });
  }
}
