/** Catálogo comercial público. La disponibilidad siempre se comprueba en el servidor. */
export interface HotelCatalog {
  edificios: {
    id: number;
    codigo: string;
    nombre: string;
    cantidadPisos: number;
    descripcion: string | null;
  }[];
  habitaciones: CatalogRoom[];
}
export interface CatalogRoom {
  id: number;
  edificioId: number;
  edificioCodigo: string;
  numero: string;
  piso: number;
  tipo: string;
  descripcion: string;
  adultos: number;
  ninos: number;
  capacidad: number;
  precioBase: number;
  amenidades: string[];
  fotos: string[];
}
/** Filtros explícitos; las fechas son días del hotel, sin conversión de zona horaria. */
export interface StaySearch {
  start: string;
  end: string;
  guests: number;
  children?: number;
}
export interface AvailableRoom {
  habitacionId: number;
  edificioId: number;
  habitacion: string;
  piso: number;
  tipoHabitacionId: number;
  tipoHabitacionNombre: string;
  capacidadMaxima: number;
  noches: number;
  precioPromedioNoche: number;
  subtotalEstimado: number;
}
export interface BookingRequest {
  clienteId: number;
  fechaInicio: string;
  fechaFin: string;
  observaciones: string | null;
  habitaciones: {
    habitacionId: number;
    adultos: number;
    ninos: number;
    huespedes?: BookingGuest[];
  }[];
}
/** Huéspedes de una habitación que deben conservarse al editar una reserva. */
export interface BookingGuest {
  nombres: string;
  apellidos: string;
  tipoDocumentoId: number | null;
  numeroDocumento: string | null;
  fechaNacimiento: string | null;
  esTitular: boolean;
}
export interface BookingRoom {
  habitacionId: number;
  habitacion: string;
  tipoHabitacionNombre: string;
  huespedes?: BookingGuest[];
  adultos: number;
  ninos: number;
  total: number;
}
export interface HotelQuote {
  clienteId: number;
  fechaInicio: string;
  fechaFin: string;
  noches: number;
  subtotal: number;
  descuento: number;
  impuestos: number;
  total: number;
  anticipoRequerido: number;
  habitaciones: BookingRoom[];
}
export interface HotelBooking extends HotelQuote {
  id: number;
  codigo: string;
  estado: number;
  estadoNombre: string;
  clienteNombre?: string;
  observaciones?: string | null;
  cuentaId: number | null;
  montoPagado: number | null;
  saldo: number | null;
  fechaExpiracionPendienteUtc: string | null;
  motivoCancelacion: string | null;
}
/** Obtiene el día local sin desplazarlo al convertir a UTC. */
export function hotelDay(offset = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

/** Traduce el estado persistido a una etiqueta legible, sin modificar las reglas del servidor. */
export function bookingStatus(state: number): string {
  return (
    (
      {
        1: "Pendiente de pago",
        2: "Confirmada",
        3: "En curso",
        4: "Finalizada",
        5: "Cancelada",
      } as Record<number, string>
    )[state] ?? "Estado desconocido"
  );
}
