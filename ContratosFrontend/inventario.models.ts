/** Contratos administrativos de hospedaje; conservan identificadores y estados de SQL Server. */
export interface InventoryBuilding {
  id: number;
  codigo: string;
  nombre: string;
  cantidadPisos: number;
  activo: boolean;
}

/** El precio pertenece al tipo; las reservas existentes conservan su tarifa por noche. */
export interface InventoryType {
  id: number;
  nombre: string;
  descripcion: string;
  capacidadAdultos: number;
  capacidadNinos: number;
  capacidadMaxima: number;
  ocupacionBase: number;
  precioBasePorNoche: number;
  precioPersonaAdicional: number;
  activo: boolean;
}

/** Amenidad del catálogo global y su disponibilidad para nuevas asignaciones. */
export interface InventoryAmenity {
  id: number;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
}

/** Asignación por identificador, no por nombres libres que podrían duplicar el catálogo. */
export interface RoomAmenity {
  amenidadId: number;
  nombre?: string | null;
  cantidad: number;
}

/** Imagen enlazada; no implica que el sistema aloje o suba archivos. */
export interface RoomPhoto {
  id: number;
  habitacionId: number;
  url: string;
  descripcion: string | null;
  orden: number;
  esPrincipal: boolean;
}

/** El detalle incluye amenidades y fotos; el listado solo resume el inventario. */
export interface InventoryRoom {
  id: number;
  edificioId: number;
  edificioCodigo: string | null;
  tipoHabitacionId: number;
  tipoHabitacionNombre: string | null;
  numero: string;
  piso: number;
  estado: number;
  estadoNombre: string | null;
  amenidades: RoomAmenity[];
  fotos: RoomPhoto[];
}

/** Datos editables de habitación; edificio se elige al crear y no se cambia al modificar. */
export interface RoomWrite {
  edificioId: number;
  tipoHabitacionId: number;
  numero: string;
  piso: number;
}

/** Intervalo [inicio, fin): la fecha final es el primer día sin bloqueo. */
export interface RoomBlock {
  id: number;
  habitacionId: number;
  fechaInicio: string;
  fechaFin: string;
  tipo: number;
  motivo: string;
  usuarioId: number;
  activo: boolean;
}

/** Evidencia del cambio de estado operativo; las reservas y check-in controlan reservado/ocupado. */
export interface RoomStateHistory {
  id: number;
  habitacionId: number;
  usuarioId: number;
  estadoAnterior: number;
  estadoNuevo: number;
  fechaUtc: string;
  motivo: string | null;
}

/** Temporada inclusiva o día semanal (lunes=1), con ajuste porcentual o fijo. */
export interface InventoryRule {
  id: number;
  tipoHabitacionId: number | null;
  tipoHabitacionNombre?: string | null;
  nombre: string;
  tipo: number;
  fechaInicio: string | null;
  fechaFin: string | null;
  diaSemana: number | null;
  tipoAjuste: number;
  valor: number;
  prioridad: number;
  activo: boolean;
}

/** Valida importes con precisión de centavos antes de enviarlos al servidor. */
export function validMoney(value: number, minimum = 0): boolean {
  return (
    Number.isFinite(value) &&
    value >= minimum &&
    value <= 999999999 &&
    Math.abs(value * 100 - Math.round(value * 100)) < 0.00001
  );
}

/** Solo admite imágenes HTTPS o rutas locales absolutas; rechaza esquemas ejecutables y rutas externas relativas. */
export function validPhotoUrl(value: string): boolean {
  if (!value || value.length > 500 || /[\\\s]/.test(value)) return false;
  if (value.startsWith("/") && !value.startsWith("//"))
    return !/%(?:2f|5c)/i.test(value);
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}
