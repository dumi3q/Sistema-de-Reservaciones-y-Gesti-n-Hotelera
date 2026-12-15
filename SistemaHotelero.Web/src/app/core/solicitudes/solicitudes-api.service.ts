import { inject, Injectable } from '@angular/core';

import type {
  NewServiceRequest,
  ServiceRequest,
  ServiceRoom,
  ServiceType,
  ServiceWorker,
} from '../../../../../ContratosFrontend/solicitudes.models';

import { ApiClientService } from '../api/api-client.service';

/** Comunica los formularios de servicio con la API; no simula estados ni confirma escrituras fallidas. */
@Injectable({ providedIn: 'root' })
export class SolicitudesApiService {
  private readonly api = inject(ApiClientService);

  /** Obtiene los tipos activos, sin depender de identificadores fijos en las pantallas. */
  types(): Promise<ServiceType[]> {
    return this.api.request('GET', 'Solicitud/Tipos');
  }

  /** Devuelve habitaciones propias, del trabajador o del catálogo autorizado de recepción. */
  rooms(scope: 'guest' | 'worker' | 'supervisor'): Promise<ServiceRoom[]> {
    const routes = {
      guest: 'HabitacionesPropias',
      worker: 'MisHabitaciones',
      supervisor: 'Habitaciones',
    };
    return this.api.request('GET', 'Solicitud/' + routes[scope]);
  }

  /** Lista personal activo con permiso real para atender solicitudes. */
  workers(): Promise<ServiceWorker[]> {
    return this.api.request('GET', 'Solicitud/Personal');
  }

  /** Consulta la bandeja autorizada. El historial del trabajador se solicita expresamente. */
  list(scope: 'guest' | 'worker' | 'supervisor', includeClosed = false): Promise<ServiceRequest[]> {
    const routes = {
      guest: 'Propias',
      worker: 'Asignadas?incluirCerradas=' + includeClosed,
      supervisor: 'Listar?soloAbiertas=' + !includeClosed,
    };
    return this.api.request('GET', 'Solicitud/' + routes[scope]);
  }

  /** Recupera el detalle con autorización de propiedad en el servidor. */
  detail(id: number, scope: 'guest' | 'worker' | 'supervisor'): Promise<ServiceRequest> {
    const routes = { guest: 'Propias', worker: 'Asignadas', supervisor: 'Obtener' };
    return this.api.request('GET', 'Solicitud/' + routes[scope] + '/' + id);
  }

  /** Registra una solicitud propia o una orden de trabajo de recepción. */
  create(data: NewServiceRequest, supervisor = false): Promise<ServiceRequest> {
    return this.api.request(
      'POST',
      supervisor ? 'Solicitud/Crear' : 'Solicitud/Propias/Crear',
      data,
    );
  }

  /** Incluye la versión revisada para rechazar asignaciones hechas sobre información vieja. */
  assign(task: ServiceRequest, workerId: number, comment: string): Promise<ServiceRequest> {
    return this.api.request('PATCH', 'Solicitud/Asignar/' + task.id, {
      asignadoAUsuarioId: workerId,
      comentario: comment,
      versionEsperada: task.version,
    });
  }

  /** Inicia únicamente el trabajo asignado al usuario autenticado. */
  start(task: ServiceRequest): Promise<ServiceRequest> {
    return this.api.request(
      'PATCH',
      'Solicitud/Iniciar/' + task.id + '?versionEsperada=' + encodeURIComponent(task.version),
    );
  }

  /** Cierra la tarea con comentario; no cambia la disponibilidad de la habitación. */
  complete(task: ServiceRequest, comment: string): Promise<ServiceRequest> {
    return this.api.request('PATCH', 'Solicitud/Completar/' + task.id, {
      comentario: comment,
      versionEsperada: task.version,
    });
  }

  /** Cancela con motivo y comprobación de versión; el servidor valida qué estados permite cada rol. */
  cancel(task: ServiceRequest, reason: string, supervisor = false): Promise<ServiceRequest> {
    return this.api.request(
      'PATCH',
      (supervisor ? 'Solicitud/Cancelar/' : 'Solicitud/Propias/Cancelar/') + task.id,
      {
        comentario: reason,
        versionEsperada: task.version,
      },
    );
  }

  /** Confirma la inspección explícita; la API comprueba ocupación, bloqueos y trabajos pendientes. */
  releaseRoom(task: ServiceRequest, comment: string): Promise<ServiceRoom> {
    return this.api.request('PATCH', 'Solicitud/LiberarHabitacion/' + task.id, {
      comentario: comment,
    });
  }
}
