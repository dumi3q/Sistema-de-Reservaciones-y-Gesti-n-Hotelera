/** Cliente y datos de persona que recepción puede administrar mediante su permiso. */
export interface HotelClient {
  id: number;
  personaId: number;
  nombres: string;
  apellidos: string;
  tipoDocumentoId: number | null;
  tipoDocumentoNombre: string | null;
  numeroDocumento: string | null;
  nacionalidad: string | null;
  fechaNacimiento: string | null;
  emailContacto: string | null;
  telefono: string | null;
  preferencias: string | null;
  porcentajeDescuento: number;
  fechaRegistroUtc: string;
  activo: boolean;
}
export interface DocumentType {
  id: number;
  nombre: string;
}
export interface ActiveStay {
  id: number;
  reservacionHabitacionId: number;
  reservacionId: number;
  codigoReserva: string;
  habitacionId: number;
  habitacion: string;
  clienteId: number;
  clienteNombre: string;
  cuentaId: number | null;
  checkInRealUtc: string;
  checkOutRealUtc: string | null;
  estado: number;
}
/** Credenciales de un solo uso visual: nunca se persisten en almacenamiento del frontend. */
export interface CheckInResult {
  reservacionId: number;
  codigo: string;
  accesos: {
    estadiaId: number;
    habitacion: string;
    codigoAcceso: string;
    expiraUtc: string;
  }[];
}
export interface CheckOutResult {
  reservacionId: number;
  codigo: string;
  checkOutUtc: string;
  cuentaId: number | null;
  habitacionesEnLimpieza: string[];
}
export interface BookingHistory {
  id: number;
  usuarioId: number;
  fechaUtc: string;
  estadoAnterior: number | null;
  estadoNuevo: number;
  motivo: string | null;
}
