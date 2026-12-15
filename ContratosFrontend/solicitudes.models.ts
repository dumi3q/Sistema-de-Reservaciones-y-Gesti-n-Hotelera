/** Contrato compartido por web e Ionic; los estados conservan los valores de SQL Server. */
export interface ServiceRoom {
  habitacionId: number;
  habitacion: string;
  edificio: string;
  estadoHabitacion: number;
  ocupada: boolean;
}

/** Persona elegible para una asignación, sin credenciales ni información del huésped. */
export interface ServiceWorker {
  usuarioId: number;
  nombre: string;
}

/** Tipo disponible; el identificador y el tiempo objetivo provienen del catálogo real. */
export interface ServiceType {
  id: number;
  nombre: string;
  descripcion: string | null;
  area: number;
  tiempoObjetivoMinutos: number;
  activo: boolean;
}

/** Historial persistido: completar una tarea y liberar una habitación son operaciones distintas. */
export interface ServiceHistory {
  id: number;
  usuarioId: number;
  estadoAnterior: number | null;
  estadoNuevo: number;
  fechaUtc: string;
  comentario: string | null;
}

/** Solicitud autorizada para el titular, trabajador asignado o supervisor. */
export interface ServiceRequest {
  id: number;
  version: string;
  habitacionId: number;
  habitacion: string | null;
  estadiaId: number | null;
  tipoSolicitudId: number;
  tipoSolicitudNombre: string | null;
  area: number;
  areaNombre: string | null;
  descripcion: string;
  prioridad: number;
  estado: number;
  estadoNombre: string | null;
  solicitadoPorUsuarioId: number;
  solicitadoPor: string | null;
  asignadoAUsuarioId: number | null;
  asignadoA: string | null;
  fechaSolicitudUtc: string;
  fechaPreferidaUtc: string | null;
  fechaAsignacionUtc: string | null;
  fechaInicioUtc: string | null;
  fechaCompletadaUtc: string | null;
  comentarioCierre: string | null;
  atrasada: boolean;
  historial: ServiceHistory[];
}

/** Datos del formulario; la API comprueba propiedad y estado de la estadía. */
export interface NewServiceRequest {
  habitacionId: number;
  tipoSolicitudId: number;
  descripcion: string;
  prioridad?: number;
  fechaPreferidaUtc?: string | null;
}
