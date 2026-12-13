import type { MobileRole } from '../session/mobile-session.service';

/** Estado visual de una mesa durante la atención de muestra. */
export type TableStatus =
  | 'Libre'
  | 'Sin atender'
  | 'Tomar pedido'
  | 'En preparación'
  | 'Listo para servir'
  | 'Servida'
  | 'Cuenta solicitada'
  | 'Por limpiar';

/** Mesa de muestra: no representa disponibilidad real del restaurante. */
export interface WorkTable {
  visit: number;
  id: string;
  zone: 'Salón' | 'Terraza' | 'Piscina';
  seats: number;
  people: number;
  status: TableStatus;
}

/** Línea que conserva el nombre y precio vigentes al enviar la comanda de prueba. */
export interface WorkOrderLine {
  dishId: number;
  name: string;
  quantity: number;
  price: number;
}

/** Comanda del mesero independiente del carrito de servicio a la habitación. */
export interface WorkOrder {
  visit: number;
  id: string;
  tableId: string;
  lines: WorkOrderLine[];
  note: string;
  status: 'Confirmado' | 'En preparación' | 'Listo' | 'Entregado' | 'Cancelado';
  created: string;
}

/** Tarea asignada a la camarista de demostración. */
export interface HouseTask {
  id: string;
  room: string;
  type: 'Limpieza de salida' | 'Servicio de estadía' | 'Entrega de toallas' | 'Inspección';
  priority: 'Alta' | 'Normal';
  status: 'Pendiente' | 'En curso' | 'Bloqueada' | 'Completada';
  occupancy: 'Libre' | 'Ocupada';
  privacy: boolean;
  roomStatus: string;
  due: string;
  checklist: { label: string; done: boolean }[];
  notes: { text: string; date: string }[];
}

/** Aviso local de trabajo filtrado por el rol que lo necesita. */
export interface WorkNotice {
  id: number;
  role: MobileRole;
  text: string;
  target: string;
  read: boolean;
}
