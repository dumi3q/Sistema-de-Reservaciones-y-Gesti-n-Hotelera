import { inject, Injectable } from '@angular/core';
import type {
  AdminPersonPage,
  AdminRole,
  AdminUser,
  AdminUserCreate,
  AdminUserPage,
  AdminUserWrite,
  AdminPermission,
  HotelSetting,
  HotelTax,
  SettingChange,
  TaxWrite,
} from '../../../../../ContratosFrontend/administracion.models';
import { ApiClientService } from '../api/api-client.service';

/** Adapta usuarios, roles, permisos y parámetros a la API; nunca guarda contraseñas en el cliente. */
@Injectable({ providedIn: 'root' })
export class AdministracionApiService {
  private readonly api = inject(ApiClientService);
  /** Busca y pagina en el servidor para no limitar la búsqueda a la página visible. */
  users(page: number, search: string, active: boolean): Promise<AdminUserPage> {
    return this.api.request(
      'GET',
      `Usuarios/Listar?pagina=${page}&tamanoPagina=20&buscar=${encodeURIComponent(search)}&soloActivos=${active}`,
    );
  }
  /** Catálogo real de roles activos e inactivos. */
  roles(): Promise<AdminRole[]> {
    return this.api.request('GET', 'Roles/Listar');
  }
  /** Personas sin cuenta, sin documentos personales en la respuesta. */
  people(search: string, page = 1): Promise<AdminPersonPage> {
    return this.api.request(
      'GET',
      `Usuarios/PersonasDisponibles?buscar=${encodeURIComponent(search)}&pagina=${page}`,
    );
  }
  /** La persona nueva y la cuenta se crean juntas en el servidor. */
  createUser(data: AdminUserCreate): Promise<AdminUser> {
    return this.api.request('POST', 'Usuarios/Crear', data);
  }
  /** Edita datos de acceso y roles; el estado tiene su propia operación explícita. */
  editUser(id: number, data: AdminUserWrite): Promise<void> {
    return this.api.request('PUT', 'Usuarios/Editar/' + id, data);
  }
  /** Desactivar revoca renovaciones y conserva la cuenta para auditoría. */
  userActive(id: number, activo: boolean): Promise<void> {
    return this.api.request('PATCH', 'Usuarios/Estado/' + id, { activo });
  }
  /** Guarda los datos del rol; los permisos se revisan y guardan en una acción separada. */
  saveRole(
    data: { nombre: string; descripcion: string | null; activo: boolean },
    id?: number,
  ): Promise<AdminRole> {
    return this.api.request(id ? 'PUT' : 'POST', id ? 'Roles/Editar/' + id : 'Roles/Crear', data);
  }
  /** Incluye las asignaciones actuales por identificador de permiso. */
  permissions(id: number): Promise<AdminPermission[]> {
    return this.api.request('GET', 'Roles/' + id + '/Permisos');
  }
  /** Reemplaza la lista completa que revisó el administrador. */
  savePermissions(id: number, permisoIds: number[]): Promise<void> {
    return this.api.request('PUT', 'Roles/' + id + '/Permisos', { permisoIds });
  }
  /** Solo retorna parámetros visibles; secretos y conexiones no pasan al frontend. */
  settings(): Promise<HotelSetting[]> {
    return this.api.request('GET', 'Configuracion/Listar');
  }
  /** Guarda únicamente valores cambiados, de forma atómica y comprobando los anteriores. */
  saveSettings(cambios: SettingChange[]): Promise<void> {
    return this.api.request('PUT', 'Configuracion/GuardarGrupo', { cambios });
  }
  /** El porcentaje se obtiene de impuestos con vigencia, no de una preferencia visual. */
  taxes(): Promise<HotelTax[]> {
    return this.api.request('GET', 'Impuesto/Listar');
  }
  /** Agrega una vigencia nueva; el servidor rechaza cruces de un mismo ámbito. */
  createTax(data: TaxWrite): Promise<{ id: number }> {
    return this.api.request('POST', 'Impuesto/Crear', data);
  }
  /** Cierra una vigencia sin reescribir importes ya usados por reservas o pedidos. */
  closeTax(id: number, date: string): Promise<void> {
    return this.api.request(
      'PATCH',
      `Impuesto/${id}/CerrarVigencia?hasta=${encodeURIComponent(date)}`,
    );
  }
}
