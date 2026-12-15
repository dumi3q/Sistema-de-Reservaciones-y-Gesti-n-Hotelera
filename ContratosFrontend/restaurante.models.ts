/** Contratos reales de pedidos compartidos por los clientes Angular. */
export interface RestaurantOrder {
  id: number;
  cuentaId: number;
  modalidad: number;
  estadoPedido: number;
  fechaPedidoUtc: string;
  ubicacionEntrega: string | null;
  total: number;
}
export interface RestaurantOrderDetail extends RestaurantOrder {
  instrucciones: string | null;
  detalles: {
    platilloId: number;
    platillo: string;
    instrucciones?: string | null;
    cantidad: number;
    precioUnitario: number;
    total: number;
  }[];
  historial: {
    estadoAnterior: number | null;
    estadoNuevo: number;
    fechaUtc: string;
    motivo: string | null;
  }[];
}
/** Nombres alineados con las transiciones que acepta PedidoRestauranteController. */
export const orderStates: Record<number, string> = {
  1: "Recibido",
  2: "Aceptado",
  3: "En preparación",
  4: "Listo",
  5: "En camino",
  6: "Entregado",
  7: "Cancelado",
};
/** No permite saltar preparación; una entrega siempre requiere confirmación explícita. */
export function nextOrderState(order: RestaurantOrder): number | null {
  if (order.estadoPedido < 1 || order.estadoPedido > 5) return null;
  if (order.estadoPedido === 4) return order.modalidad === 1 ? 5 : 6;
  return order.estadoPedido + 1;
}

/** Carta pública; el precio base no incluye el impuesto calculado al cotizar. */
export interface RestaurantDish {
  id: number;
  categoriaId: number;
  categoriaNombre: string;
  nombre: string;
  descripcion: string;
  precio: number;
  disponible: boolean;
  imagenUrl: string | null;
  tiempoPreparacionMinutos: number;
}
/** Destinos que el servidor obtuvo a partir del usuario autenticado. */
export interface RoomOrderStay {
  estadiaId: number;
  clienteId: number;
  cuentaId: number;
  habitacion: string;
  edificio: string;
}
export interface OrderLineRequest {
  platilloId: number;
  cantidad: number;
  instrucciones?: string | null;
}
export interface OrderQuote {
  recargos?: number;
  subtotal: number;
  impuestos: number;
  total: number;
  detalles: {
    platilloId: number;
    cantidad: number;
    precioUnitario: number;
    subtotal: number;
    impuestos: number;
    total: number;
  }[];
}
export interface CreateRoomOrder {
  clienteId: number;
  cuentaId: number;
  estadiaId: number;
  modalidad: 1;
  ubicacionEntrega: string;
  instrucciones: string | null;
  totalEsperado: number;
  detalles: OrderLineRequest[];
}

/** Catálogo de categorías y escritura administrativa de un platillo. */
export interface RestaurantCategory {
  id: number;
  nombre: string;
  descripcion: string | null;
  orden: number;
}
export interface DishWrite {
  categoriaId: number;
  nombre: string;
  descripcion: string;
  precio: number;
  tiempoPreparacionMinutos: number;
  disponible: boolean;
}
