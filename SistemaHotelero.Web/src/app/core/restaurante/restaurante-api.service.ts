import { inject, Injectable } from '@angular/core';
import type {
  RestaurantDish,
  RestaurantCategory,
  DishWrite,
  RoomOrderStay,
  OrderLineRequest,
  OrderQuote,
  CreateRoomOrder,
  RestaurantOrder,
  RestaurantOrderDetail,
} from '../../../../../ContratosFrontend/restaurante.models';
import { ApiClientService } from '../api/api-client.service';

/** Accede al contrato de pedidos; el servidor autoriza cada lectura y transición. */
@Injectable({ providedIn: 'root' })
export class RestauranteApiService {
  private readonly api = inject(ApiClientService);
  /** Carta pública, sin clientes ni cuentas. */
  menu(): Promise<RestaurantDish[]> {
    return this.api.request('GET', 'Platillo/Listar');
  }
  /** Catálogo con los identificadores reales usados al guardar platillos. */
  categories(): Promise<RestaurantCategory[]> {
    return this.api.request('GET', 'CategoriaPlatillo/Listar');
  }
  /** Guarda datos y disponibilidad en una única solicitud autorizada para administrador. */
  saveDish(request: DishWrite, id?: number): Promise<{ id: number }> {
    return this.api.request(
      id ? 'PUT' : 'POST',
      id ? 'Platillo/Modificar/' + id : 'Platillo/Crear',
      request,
    );
  }
  /** Destinos propios con check-in activo y cuenta abierta. */
  stays(): Promise<RoomOrderStay[]> {
    return this.api.request('GET', 'PedidoRestaurante/MisEstadias');
  }
  /** Cotización real sin registrar pedidos ni cargos. */
  quote(detalles: OrderLineRequest[], pedidoId?: number): Promise<OrderQuote> {
    return this.api.request(
      'POST',
      'PedidoRestaurante/Cotizar' + (pedidoId ? '?pedidoId=' + pedidoId : ''),
      { detalles },
    );
  }
  /** El servidor recalcula importes y rechaza precios cambiados después de cotizar. */
  create(request: CreateRoomOrder): Promise<{ id: number; total: number }> {
    return this.api.request('POST', 'PedidoRestaurante/Crear', request);
  }
  /** Envía una comanda de visita activa; el servidor resuelve cuenta y cliente dentro de la transacción. */
  createTable(
    reservationId: number,
    detalles: OrderLineRequest[],
    instrucciones: string | null,
    totalEsperado: number,
  ): Promise<{ id: number; cuentaId: number }> {
    return this.api.request('POST', 'PedidoRestaurante/CrearMesa/' + reservationId, {
      detalles,
      instrucciones,
      totalEsperado,
    });
  }
  /** Actualiza líneas únicamente antes de preparación; no cambia cuenta ni destino. */
  edit(
    id: number,
    detalles: OrderLineRequest[],
    instrucciones: string | null,
    totalEsperado: number,
  ): Promise<void> {
    return this.api.request('PUT', 'PedidoRestaurante/Editar/' + id, {
      detalles,
      instrucciones,
      totalEsperado,
    });
  }
  /** Pagina en el servidor antes de mostrar una modalidad, sin mezclar mesas y habitaciones. */
  orders(
    modalidad: number,
    pagina: number,
    estado?: number,
    propios = false,
    reservacionMesaId?: number,
  ): Promise<RestaurantOrder[]> {
    return this.api.request(
      'GET',
      `PedidoRestaurante/Listar?modalidad=${modalidad}&pagina=${pagina}&tamanoPagina=20&propios=${propios}${estado ? '&estado=' + estado : ''}${reservacionMesaId ? '&reservacionMesaId=' + reservacionMesaId : ''}`,
    );
  }
  /** Lee líneas, instrucciones e historial del pedido autorizado. */
  detail(id: number): Promise<RestaurantOrderDetail> {
    return this.api.request('GET', 'PedidoRestaurante/Consultar/' + id);
  }
  /** Comunica el estado observado para rechazar confirmaciones desactualizadas. */
  advance(order: RestaurantOrder, estado: number): Promise<unknown> {
    return this.api.request(
      'PATCH',
      `PedidoRestaurante/CambiarEstado/${order.id}?estado=${estado}&estadoEsperado=${order.estadoPedido}`,
    );
  }
  /** Conserva el motivo en el historial; solo se admite antes de preparación. */
  cancel(id: number, motivo: string): Promise<void> {
    return this.api.request('PATCH', 'PedidoRestaurante/Cancelar/' + id, { motivo });
  }
}
