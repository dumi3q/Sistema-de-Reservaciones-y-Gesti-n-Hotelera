import { inject, Injectable } from '@angular/core';
import type {
  AvailableRoom,
  BookingRequest,
  HotelBooking,
  HotelCatalog,
  HotelQuote,
  StaySearch,
} from '../../../../../ContratosFrontend/hospedaje.models';
import { ApiFailure } from '../../../../../ContratosFrontend/api-error';
import { ApiClientService } from '../api/api-client.service';
import { AuthSessionService } from '../auth/auth-session.service';

/** Consulta el catálogo y ejecuta reservas mediante la API; no utiliza los servicios de muestra. */
@Injectable({ providedIn: 'root' })
export class HospedajeApiService {
  private readonly api = inject(ApiClientService);
  private readonly auth = inject(AuthSessionService);

  /** Lee edificios, pisos y características visibles para cualquier visitante. */
  catalog(): Promise<HotelCatalog> {
    return this.api.request('GET', 'Disponibilidad/Catalogo');
  }

  /** Consulta disponibilidad y tarifa estimada para todo el hotel en un único intervalo. */
  search(selection: StaySearch): Promise<AvailableRoom[]> {
    const params = new URLSearchParams({
      fechaInicio: selection.start,
      fechaFin: selection.end,
      adultos: String(selection.guests),
      ninos: String(selection.children ?? 0),
    });
    return this.api.request('GET', 'Disponibilidad/Buscar?' + params);
  }

  /** Construye el cuerpo usando el cliente de la cuenta autenticada, nunca un id escrito en el formulario. */
  request(roomId: number, selection: StaySearch, notes = ''): BookingRequest {
    const clientId = this.auth.profile()?.clienteId;
    if (!clientId)
      throw new ApiFailure(401, 'Inicia sesión con una cuenta de huésped para reservar.');
    return {
      clienteId: clientId,
      fechaInicio: selection.start,
      fechaFin: selection.end,
      observaciones: notes.trim() || null,
      habitaciones: [
        { habitacionId: roomId, adultos: selection.guests, ninos: selection.children ?? 0 },
      ],
    };
  }

  /** Obtiene importes, descuento, impuestos y anticipo calculados por el servidor. */
  quote(request: BookingRequest): Promise<HotelQuote> {
    return this.api.request('POST', 'Reservacion/Cotizar', request);
  }

  /** Crea una reserva pendiente de pago. Este paso no registra un pago ni garantiza su confirmación. */
  create(request: BookingRequest): Promise<HotelBooking> {
    return this.api.request('POST', 'Reservacion/Crear', request);
  }

  /** El backend limita la lista al huésped o aplica los permisos operativos del personal. */
  list(): Promise<HotelBooking[]> {
    return this.api.request('GET', 'Reservacion/Listar');
  }

  /** Consulta la reserva; el servidor verifica que pertenezca a la cuenta. */
  get(id: number): Promise<HotelBooking> {
    return this.api.request('GET', 'Reservacion/Obtener/' + id);
  }

  /** Confirma una reserva cuyo anticipo ya está cubierto; la API revalida importe y plazo. */
  confirm(id: number): Promise<HotelBooking> {
    return this.api.request('POST', 'Reservacion/Confirmar/' + id);
  }

  /** Solicita cancelación con motivo; las reglas de negocio determinan si se permite. */
  cancel(id: number, motivo: string): Promise<HotelBooking> {
    return this.api.request('POST', 'Reservacion/Cancelar/' + id, { motivo });
  }
}
