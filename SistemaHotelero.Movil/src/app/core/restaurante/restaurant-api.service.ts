import { inject, Injectable } from '@angular/core';

import type {
  RestaurantDish,
  RoomOrderStay,
  CreateRoomOrder,
  RestaurantOrder,
  RestaurantOrderDetail,
  OrderLineRequest,
  OrderQuote,
} from '../../../../../ContratosFrontend/restaurante.models';
import type { SalonMap, TableBooking } from '../../../../../ContratosFrontend/salon.models';
import { ApiClientService } from '../api/api-client.service';
/** Transporte móvil del restaurante; comparte contratos con la web y no conserva datos ficticios. */
@Injectable({ providedIn: 'root' })
export class RestaurantApiService {
  private readonly api = inject(ApiClientService);
  /** Consulta el corte actual de mesas autorizado para el trabajador. */
  map(): Promise<SalonMap> {
    return this.api.request('GET', 'Mesa/Mapa');
  }
  /** Carta real con disponibilidad y precios base; la cotización determina impuestos. */
  menu(): Promise<RestaurantDish[]> {
    return this.api.request('GET', 'Platillo/Listar');
  }
  /** Consulta una modalidad por página y, opcionalmente, solo los pedidos de una visita. */
  orders(modality: number, page: number, state?: number, reservation?: number): Promise<RestaurantOrder[]> {
    return this.api.request(
      'GET',
      `PedidoRestaurante/Listar?modalidad=${modality}&pagina=${page}&tamanoPagina=20${state ? '&estado=' + state : ''}${reservation ? '&reservacionMesaId=' + reservation : ''}`,
    );
  }
  /** Obtiene líneas, instrucciones e historial del pedido autorizado. */
  detail(id: number): Promise<RestaurantOrderDetail> {
    return this.api.request('GET', 'PedidoRestaurante/Consultar/' + id);
  }
  /** Recalcula las líneas sin registrar pedidos ni abrir cuentas. */
  quote(details: OrderLineRequest[], editId?: number): Promise<OrderQuote> {
    return this.api.request('POST', 'PedidoRestaurante/Cotizar' + (editId ? '?pedidoId=' + editId : ''), {
      detalles: details,
    });
  }
  /** Devuelve destinos propios con check-in registrado y cuenta abierta. */
  stays(): Promise<RoomOrderStay[]> {
    return this.api.request('GET', 'PedidoRestaurante/MisEstadias');
  }
  /** Incluso un administrador consulta aquí solo sus pedidos propios. */
  ownOrders(page: number): Promise<RestaurantOrder[]> {
    return this.api.request('GET', `PedidoRestaurante/Listar?modalidad=1&propios=true&pagina=${page}&tamanoPagina=20`);
  }
  /** Envía cantidades y el importe aceptado; el servidor vuelve a validar precios y destino. */
  createRoom(request: CreateRoomOrder): Promise<{ id: number; total: number }> {
    return this.api.request('POST', 'PedidoRestaurante/Crear', request);
  }
  /** Conserva cuenta y destino originales al modificar líneas antes de preparación. */
  edit(id: number, detalles: OrderLineRequest[], instrucciones: string | null, totalEsperado: number): Promise<void> {
    return this.api.request('PUT', 'PedidoRestaurante/Editar/' + id, { detalles, instrucciones, totalEsperado });
  }
  /** El servidor resuelve cliente y cuenta a partir de una visita con llegada registrada. */
  createTable(
    id: number,
    details: OrderLineRequest[],
    notes: string | null,
    total: number,
  ): Promise<{ id: number; cuentaId: number }> {
    return this.api.request('POST', 'PedidoRestaurante/CrearMesa/' + id, {
      detalles: details,
      instrucciones: notes,
      totalEsperado: total,
    });
  }
  /** Evita avanzar sobre un estado que otro trabajador haya modificado. */
  advance(order: RestaurantOrder, state: number): Promise<unknown> {
    return this.api.request(
      'PATCH',
      `PedidoRestaurante/CambiarEstado/${order.id}?estado=${state}&estadoEsperado=${order.estadoPedido}`,
    );
  }
  /** Guarda el motivo de cancelación, solo antes de preparación. */
  cancel(id: number, reason: string): Promise<void> {
    return this.api.request('PATCH', 'PedidoRestaurante/Cancelar/' + id, { motivo: reason });
  }
  /** Lee la agenda dentro de los límites UTC del día de Costa Rica. */
  bookings(start: string, end: string, page: number): Promise<TableBooking[]> {
    return this.api.request(
      'GET',
      `ReservacionMesa/Listar?desde=${encodeURIComponent(start)}&hasta=${encodeURIComponent(end)}&pagina=${page}&tamanoPagina=20`,
    );
  }
  /** Registra llegada o finalización; el backend valida horario, pedidos y saldo. */
  service(id: number, state: number, expected: number): Promise<void> {
    return this.api.request('PATCH', 'ReservacionMesa/Servicio/' + id, { estado: state, estadoEsperado: expected });
  }
}
