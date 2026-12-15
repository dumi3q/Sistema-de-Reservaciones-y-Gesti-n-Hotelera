import { inject, Injectable } from '@angular/core';
import type {
  BookingRequest,
  HotelBooking,
  HotelQuote,
} from '../../../../../ContratosFrontend/hospedaje.models';
import type {
  ActiveStay,
  BookingHistory,
  CheckInResult,
  CheckOutResult,
  DocumentType,
  HotelClient,
} from '../../../../../ContratosFrontend/recepcion.models';
import { ApiClientService } from '../api/api-client.service';

/** Contratos de recepción; los permisos y las reglas de operación pertenecen al backend. */
@Injectable({ providedIn: 'root' })
export class RecepcionApiService {
  private readonly api = inject(ApiClientService);
  /** Consulta el directorio real, sin formar clientes a partir de nombres de reservas. */
  clients(): Promise<HotelClient[]> {
    return this.api.request('GET', 'Cliente/Listar');
  }
  /** Obtiene la ficha autorizada del cliente. */
  client(id: number): Promise<HotelClient> {
    return this.api.request('GET', 'Cliente/Obtener/' + id);
  }
  /** Carga los identificadores reales del catálogo de documentos. */
  documentTypes(): Promise<DocumentType[]> {
    return this.api.request('GET', 'Cliente/TiposDocumento');
  }
  /** Crea una ficha de cliente, sin crearle una contraseña o un usuario de acceso. */
  createClient(client: HotelClient): Promise<HotelClient> {
    return this.api.request('POST', 'Cliente/Crear', client);
  }
  /** Envía la ficha completa para conservar campos que no se editan en la vista. */
  updateClient(client: HotelClient): Promise<HotelClient> {
    return this.api.request('PUT', 'Cliente/Modificar/' + client.id, client);
  }
  /** Cambia el estado lógico; el servidor impide desactivar clientes con reservas activas. */
  clientActive(id: number, activo: boolean): Promise<HotelClient> {
    return this.api.request('PATCH', 'Cliente/CambiarActivo/' + id, { activo });
  }
  /** Consulta las reservas permitidas al trabajador. */
  bookings(clientId?: number): Promise<HotelBooking[]> {
    return this.api.request(
      'GET',
      'Reservacion/Listar' + (clientId ? '?clienteId=' + clientId : ''),
    );
  }
  /** Lee el detalle completo antes de una operación de recepción. */
  booking(id: number): Promise<HotelBooking> {
    return this.api.request('GET', 'Reservacion/Obtener/' + id);
  }
  /** Consulta el historial real de estados y sus motivos. */
  history(id: number): Promise<BookingHistory[]> {
    return this.api.request('GET', 'Reservacion/Historial/' + id);
  }
  /** Cotiza una alta o una edición excluyendo solo las noches de la reserva autorizada. */
  quote(request: BookingRequest, editId?: number): Promise<HotelQuote> {
    return this.api.request(
      'POST',
      editId ? 'Reservacion/CotizarModificacion/' + editId : 'Reservacion/Cotizar',
      request,
    );
  }
  /** Guarda una reserva pendiente de pago para el cliente elegido por recepción. */
  create(request: BookingRequest): Promise<HotelBooking> {
    return this.api.request('POST', 'Reservacion/Crear', request);
  }
  /** Revalida y modifica sin cambiar el cliente original. */
  update(id: number, request: BookingRequest): Promise<HotelBooking> {
    return this.api.request('PUT', 'Reservacion/Modificar/' + id, request);
  }
  /** Confirma únicamente cuando el anticipo está cubierto y el plazo sigue vigente. */
  confirm(id: number): Promise<HotelBooking> {
    return this.api.request('POST', 'Reservacion/Confirmar/' + id);
  }
  /** Cancela con un motivo que queda registrado en el historial. */
  cancel(id: number, motivo: string): Promise<HotelBooking> {
    return this.api.request('POST', 'Reservacion/Cancelar/' + id, { motivo });
  }
  /** Registra el ingreso y devuelve los códigos una única vez. */
  checkIn(id: number): Promise<CheckInResult> {
    return this.api.request('POST', 'Estadia/CheckIn/' + id);
  }
  /** Registra salida, revoca accesos y deja habitaciones en limpieza según las reglas del servidor. */
  checkOut(id: number): Promise<CheckOutResult> {
    return this.api.request('POST', 'Estadia/CheckOut/' + id);
  }
  /** Lista las estadías activas, sin incluir códigos de acceso. */
  stays(): Promise<ActiveStay[]> {
    return this.api.request('GET', 'Estadia/Activas');
  }
}
