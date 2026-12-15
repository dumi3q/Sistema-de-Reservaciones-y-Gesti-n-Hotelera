/** Inventario público sin datos personales. Ubicaciones SQL: restaurante, piscina y bar. */
export interface AvailableTable {
  id: number;
  numero: string;
  capacidad: number;
  ubicacion: number;
}
export const tableAreas: Record<number, string> = {
  1: "Restaurante",
  2: "Piscina",
  3: "Bar",
};
export const tableBookingStates: Record<number, string> = {
  1: "Reservada",
  2: "Visita en curso",
  3: "Cancelada",
  4: "Finalizada",
};
export interface TableBooking {
  reservacionMesaId: number;
  mesaId: number;
  mesa: string;
  clienteId: number;
  clienteNombre: string;
  fechaInicioUtc: string;
  fechaFinUtc: string;
  cantidadPersonas: number;
  estado: number;
  observaciones: string | null;
}
export interface SalonTable extends AvailableTable {
  estado: string;
  reservacionMesaId: number | null;
  clienteNombre: string | null;
  personas: number;
  minutos: number;
  cuentaIds: number[];
  saldo: number;
}
export interface SalonMap {
  consultadoUtc: string;
  mesas: SalonTable[];
}
export interface TableBookingRequest {
  mesaId: number;
  clienteId: number;
  fechaInicioUtc: string;
  fechaFinUtc: string;
  cantidadPersonas: number;
  observaciones: string | null;
}
/** Convierte un horario de Costa Rica a UTC sin depender de la zona horaria del dispositivo. */
export function tableInterval(
  date: string,
  time: string,
  minutes: number,
): { start: string; end: string } | null {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !/^\d{2}:\d{2}$/.test(time) ||
    !Number.isInteger(minutes) ||
    minutes < 15 ||
    minutes > 720
  )
    return null;
  const instant = new Date(`${date}T${time}:00-06:00`);
  if (!Number.isFinite(instant.getTime())) return null;
  const local = new Date(instant.getTime() - 6 * 3600000).toISOString();
  if (local.slice(0, 10) !== date || local.slice(11, 16) !== time) return null;
  return {
    start: instant.toISOString(),
    end: new Date(instant.getTime() + minutes * 60000).toISOString(),
  };
}
