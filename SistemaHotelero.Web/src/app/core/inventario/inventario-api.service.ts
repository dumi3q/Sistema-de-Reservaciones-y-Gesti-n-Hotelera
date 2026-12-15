import { inject, Injectable } from '@angular/core';
import type {
  InventoryAmenity,
  InventoryBuilding,
  InventoryRoom,
  InventoryRule,
  InventoryType,
  RoomAmenity,
  RoomBlock,
  RoomPhoto,
  RoomStateHistory,
  RoomWrite,
} from '../../../../../ContratosFrontend/inventario.models';
import { ApiClientService } from '../api/api-client.service';

/** Adapta las operaciones de inventario a los controladores existentes; el backend autoriza cada cambio. */
@Injectable({ providedIn: 'root' })
export class InventarioApiService {
  private readonly api = inject(ApiClientService);
  /** Lista edificios reales y sus pisos para validar el formulario. */
  buildings(): Promise<InventoryBuilding[]> {
    return this.api.request('GET', 'Edificio/Listar');
  }
  /** Incluye tipos inactivos para poder revisarlos y reactivarlos. */
  types(): Promise<InventoryType[]> {
    return this.api.request('GET', 'TipoHabitacion/Listar?soloActivos=false');
  }
  /** Catálogo completo para conservar asignaciones existentes aunque una amenidad esté inactiva. */
  amenities(): Promise<InventoryAmenity[]> {
    return this.api.request('GET', 'Amenidad/Listar?soloActivos=false');
  }
  /** Inventario administrativo; no usa el catálogo público de disponibilidad. */
  rooms(): Promise<InventoryRoom[]> {
    return this.api.request('GET', 'Habitacion/Listar');
  }
  /** Obtiene fotos y asignaciones actuales antes de habilitar el editor. */
  room(id: number): Promise<InventoryRoom> {
    return this.api.request('GET', 'Habitacion/Obtener/' + id);
  }
  /** Separa crear de modificar para no reenviar una creación confirmada. */
  saveRoom(data: RoomWrite, id?: number): Promise<InventoryRoom> {
    return this.api.request(
      id ? 'PUT' : 'POST',
      id ? 'Habitacion/Modificar/' + id : 'Habitacion/Crear',
      data,
    );
  }
  /** El cambio operativo conserva historial y no suplanta al check-in. */
  changeState(id: number, estadoNuevo: number, motivo: string): Promise<InventoryRoom> {
    return this.api.request('PATCH', 'Habitacion/CambiarEstado/' + id, { estadoNuevo, motivo });
  }
  /** Reemplaza expresamente las asignaciones; el formulario envía la lista completa revisada. */
  assignAmenities(id: number, data: RoomAmenity[]): Promise<InventoryRoom> {
    return this.api.request('PUT', 'Habitacion/Amenidades/' + id, data);
  }
  /** Guarda una URL, descripción y orden. La primera imagen pasa a ser principal en la API. */
  addPhoto(id: number, data: Pick<RoomPhoto, 'url' | 'descripcion' | 'orden'>): Promise<RoomPhoto> {
    return this.api.request('POST', 'Habitacion/Fotos/' + id, data);
  }
  /** Elimina solo el registro de imagen confirmado por el administrador. */
  deletePhoto(id: number): Promise<boolean> {
    return this.api.request('DELETE', 'Habitacion/Fotos/' + id);
  }
  /** La API cambia la portada en una transacción. */
  principalPhoto(id: number): Promise<RoomPhoto> {
    return this.api.request('PATCH', 'Habitacion/Fotos/' + id + '/Principal');
  }
  /** Incluye bloqueos desactivados para mantener visible su historial. */
  blocks(id: number): Promise<RoomBlock[]> {
    return this.api.request('GET', 'Habitacion/Bloqueos?habitacionId=' + id + '&soloActivos=false');
  }
  /** Bloquea fechas sin sobrescribir reservas o bloqueos existentes. */
  addBlock(
    id: number,
    data: Pick<RoomBlock, 'fechaInicio' | 'fechaFin' | 'tipo' | 'motivo'>,
  ): Promise<RoomBlock> {
    return this.api.request('POST', 'Habitacion/Bloqueos/' + id, data);
  }
  /** Desactiva sin borrar la evidencia del bloqueo. */
  deactivateBlock(id: number): Promise<RoomBlock> {
    return this.api.request('PATCH', 'Habitacion/Bloqueos/' + id + '/Desactivar');
  }
  /** Bitácora real de los estados de una habitación. */
  history(id: number): Promise<RoomStateHistory[]> {
    return this.api.request('GET', 'Habitacion/HistorialEstados/' + id);
  }
  /** Crea o modifica una amenidad del catálogo sin alterar sus asignaciones. */
  saveAmenity(
    data: Pick<InventoryAmenity, 'nombre' | 'descripcion'>,
    id?: number,
  ): Promise<InventoryAmenity> {
    return this.api.request(
      id ? 'PUT' : 'POST',
      id ? 'Amenidad/Modificar/' + id : 'Amenidad/Crear',
      data,
    );
  }
  /** Activación separada para no ocultar efectos parciales tras guardar el nombre. */
  amenityActive(id: number, activo: boolean): Promise<InventoryAmenity> {
    return this.api.request('PATCH', 'Amenidad/CambiarActivo/' + id, { activo });
  }
  /** Guarda capacidad y precios del tipo en una sola operación. */
  saveType(data: Omit<InventoryType, 'id' | 'activo'>, id?: number): Promise<InventoryType> {
    return this.api.request(
      id ? 'PUT' : 'POST',
      id ? 'TipoHabitacion/Modificar/' + id : 'TipoHabitacion/Crear',
      data,
    );
  }
  /** El estado del tipo se cambia por su endpoint específico. */
  typeActive(id: number, activo: boolean): Promise<InventoryType> {
    return this.api.request('PATCH', 'TipoHabitacion/CambiarActivo/' + id, { activo });
  }
  /** Reglas activas e inactivas, ordenadas por el servidor. */
  rules(): Promise<InventoryRule[]> {
    return this.api.request('GET', 'ReglaTarifa/Listar?soloActivos=false');
  }
  /** Las reglas guardadas afectan las cotizaciones nuevas, no las noches ya reservadas. */
  saveRule(data: Omit<InventoryRule, 'id' | 'activo'>, id?: number): Promise<InventoryRule> {
    return this.api.request(
      id ? 'PUT' : 'POST',
      id ? 'ReglaTarifa/Modificar/' + id : 'ReglaTarifa/Crear',
      data,
    );
  }
  /** Permite retirar una regla conservando su registro. */
  ruleActive(id: number, activo: boolean): Promise<InventoryRule> {
    return this.api.request('PATCH', 'ReglaTarifa/CambiarActivo/' + id, { activo });
  }
}
