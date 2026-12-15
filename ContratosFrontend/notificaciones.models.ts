/** Actualización derivada de un registro real; la clave identifica su versión, no una posición en la lista. */
export interface HotelNotice {
  clave: string;
  categoria: "reserva" | "pedido" | "solicitud" | "tarea" | "comanda";
  referenciaId: number;
  titulo: string;
  detalle: string;
  fechaUtc: string;
  leida: boolean;
}
export interface NoticeInbox {
  consultadoUtc: string;
  notificaciones: HotelNotice[];
}
/** Solo genera rutas internas conocidas. El detalle vuelve a comprobar la propiedad en la API. */
export function noticeTarget(notice: HotelNotice): string | null {
  if (!Number.isSafeInteger(notice.referenciaId) || notice.referenciaId <= 0)
    return null;
  switch (notice.categoria) {
    case "reserva":
      return "/app/bookings/" + notice.referenciaId;
    case "pedido":
      return "/app/orders/" + notice.referenciaId;
    case "solicitud":
      return "/app/requests";
    case "tarea":
      return "/app/housekeeping/tasks/" + notice.referenciaId;
    case "comanda":
      return "/app/waiter/orders/" + notice.referenciaId;
    default:
      return null;
  }
}
