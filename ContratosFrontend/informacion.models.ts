/** Resumen actual de recepción; las fechas del calendario solo filtran la agenda. */
export interface HotelPanel {
  consultadoUtc: string;
  hoy: string;
  totalHabitaciones: number;
  huespedesAlojados: number;
  porEstado: { estado: number; cantidad: number }[];
  edificios: {
    id: number;
    codigo: string;
    nombre: string;
    total: number;
    disponibles: number;
  }[];
  movimientos: PanelMovement[];
}
export interface PanelMovement {
  lineaId: number;
  reservacionId: number;
  codigoReserva: string;
  cliente: string;
  habitacion: string;
  personas: number;
  fecha: string;
  tipo: "Llegada" | "Salida";
  registroUtc: string | null;
}
export interface OccupancyDay {
  fecha: string;
  vendibles: number;
  ocupadas: number;
  bloqueadas: number;
  porcentaje: number;
}
export interface OccupancyGroup {
  id: number;
  nombre: string;
  habitaciones: number;
  nochesVendibles: number;
  nochesOcupadas: number;
  porcentaje: number;
}
export interface OccupancyReport {
  desde: string;
  hasta: string;
  dias: number;
  habitaciones: number;
  nochesVendibles: number;
  nochesOcupadas: number;
  nochesBloqueadas: number;
  porcentajeOcupacion: number;
  porDia: OccupancyDay[];
  porTipo: OccupancyGroup[];
  porEdificio: OccupancyGroup[];
}
/** Se agrupa por reservas cuya entrada cae en el intervalo; los ingresos no equivalen al dinero cobrado. */
export interface BookingReport {
  desde: string;
  hasta: string;
  total: number;
  canceladas: number;
  tasaCancelacion: number;
  nochesVendidas: number;
  ingresos: number;
  tarifaPromedioNoche: number;
  estanciaPromedioNoches: number;
  porEstado: { estado: number; nombre: string; cantidad: number }[];
  porTipo: {
    tipoHabitacionId: number;
    nombre: string;
    habitaciones: number;
    noches: number;
    ingresos: number;
  }[];
}
export interface FinancialReport {
  desde: string;
  hasta: string;
  totalCobrado: number;
  totalDevuelto: number;
  cobroNeto: number;
  totalFacturado: number;
  porMetodo: {
    metodoPago: number;
    cantidad: number;
    cobrado: number;
    devuelto: number;
  }[];
  porDia: { fecha: string; cobrado: number; devuelto: number }[];
}
export interface RestaurantReport {
  desde: string;
  hasta: string;
  cantidadPedidos: number;
  cantidadEntregados: number;
  importeEntregado: number;
  porEstado: { estado: number; cantidad: number; importe: number }[];
}
export interface AuditRecord {
  id: number;
  usuarioId: number | null;
  nombreUsuario: string | null;
  accion: string;
  entidad: string;
  entidadId: string | null;
  fechaUtc: string;
  resultado: number;
  datosNoSensibles: string | null;
}
export interface AuditPage {
  pagina: number;
  tamanoPagina: number;
  total: number;
  registros: AuditRecord[];
  entidades: string[];
  acciones: string[];
}
export interface ReportRange {
  desde: string;
  hasta: string;
  edificioId?: number;
  tipoHabitacionId?: number;
}
export interface AuditFilter {
  desde: string;
  hasta: string;
  entidad: string;
  accion: string;
  resultado: string;
  buscar: string;
}

/** Fecha civil de Costa Rica, independiente de la zona horaria del navegador. */
export function hotelToday(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "America/Costa_Rica",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}
/** Comprueba una fecha ISO existente, sin aceptar desbordamientos como 30 de febrero. */
export function isoDate(value: string): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value + "T12:00:00Z")) &&
    new Date(value + "T12:00:00Z").toISOString().slice(0, 10) === value &&
    value >= "0001-01-01"
  );
}
/** Suma días civiles en UTC para no introducir desplazamientos horarios. */
export function shiftDate(date: string, days: number): string {
  return new Date(Date.parse(date + "T12:00:00Z") + days * 86400000)
    .toISOString()
    .slice(0, 10);
}
/** Todos los formularios usan el extremo final exclusivo, hasta 366 noches/días. */
export function validReportRange(
  start: string,
  end: string,
  maxDays = 366,
): boolean {
  return (
    isoDate(start) &&
    isoDate(end) &&
    start < end &&
    (Date.parse(end) - Date.parse(start)) / 86400000 <= maxDays
  );
}
/** Escapa CSV y neutraliza fórmulas de hojas de cálculo en campos de texto. */
export function csvCell(value: string | number | null): string {
  let text = value == null ? "" : String(value);
  if (
    typeof value === "string" &&
    (/^\s*[=+@-]/.test(text) || /^[\t\r\n]/.test(text))
  )
    text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}
/** Descarga solo los datos confirmados y visibles del informe solicitado. */
export function downloadCsv(
  name: string,
  rows: (string | number | null)[][],
): void {
  const url = URL.createObjectURL(
    new Blob(
      ["\uFEFF", rows.map((row) => row.map(csvCell).join(",")).join("\r\n")],
      { type: "text/csv;charset=utf-8" },
    ),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
