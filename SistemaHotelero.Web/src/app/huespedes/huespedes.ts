import { normalizeReceptionSearch } from '../core/recepcion/recepcion-search';
import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import type { DocumentType, HotelClient } from '../../../../ContratosFrontend/recepcion.models';
import type { HotelBooking } from '../../../../ContratosFrontend/hospedaje.models';
import { bookingStatus, hotelDay } from '../../../../ContratosFrontend/hospedaje.models';
import { apiFailure } from '../../../../ContratosFrontend/api-error';
import { AuthSessionService } from '../core/auth/auth-session.service';
import { RecepcionApiService } from '../core/recepcion/recepcion-api.service';
import { ContactoCliente } from '../shared/contacto-cliente/contacto-cliente';
import { Skeleton } from '../shared/skeleton/skeleton';

/** Administra fichas reales de cliente y conserva el historial mediante desactivación lógica. */
@Component({
  selector: 'app-huespedes',
  imports: [DatePipe, FormsModule, RouterLink, ContactoCliente, Skeleton],
  templateUrl: './huespedes.html',
  styleUrls: ['../shared/explorer.css', '../shared/recepcion.css', './huespedes-real.css'],
})
export class Huespedes {
  private readonly api = inject(RecepcionApiService);
  readonly auth = inject(AuthSessionService);
  private readonly requested = Number(inject(ActivatedRoute).snapshot.queryParamMap.get('huesped'));
  readonly clients = signal<HotelClient[]>([]);
  readonly types = signal<DocumentType[]>([]);
  readonly selected = signal<HotelClient | null>(null);
  readonly bookings = signal<HotelBooking[]>([]);
  readonly loading = signal(true);
  readonly detailLoading = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly editing = signal(false);
  readonly togglePending = signal(false);
  readonly query = signal('');
  readonly showInactive = signal(false);
  readonly today = hotelDay();
  readonly status = bookingStatus;
  draft = this.empty();
  private selectionGeneration = 0;
  readonly filtered = computed(() => {
    const query = normalizeReceptionSearch(this.query());
    return this.clients().filter(
      (c) =>
        (this.showInactive() || c.activo) &&
        normalizeReceptionSearch(
          [c.nombres, c.apellidos, c.numeroDocumento, c.emailContacto, c.telefono].join(' '),
        ).includes(query),
    );
  });

  /** Construye un formulario vacío sin inventar identificadores del catálogo. */
  private empty(): HotelClient {
    return {
      id: 0,
      personaId: 0,
      nombres: '',
      apellidos: '',
      tipoDocumentoId: null,
      tipoDocumentoNombre: null,
      numeroDocumento: null,
      nacionalidad: null,
      fechaNacimiento: null,
      emailContacto: null,
      telefono: null,
      preferencias: null,
      porcentajeDescuento: 0,
      fechaRegistroUtc: '',
      activo: true,
    };
  }

  /** Carga directorio y catálogo necesarios para editar sin datos de demostración. */
  async ngOnInit(): Promise<void> {
    await this.load();
    const requested = this.clients().find((c) => c.id === this.requested);
    if (requested) await this.select(requested);
  }

  /** Refresca las fichas desde SQL Server y deja disponible el reintento. */
  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const [clients, types] = await Promise.all([this.api.clients(), this.api.documentTypes()]);
      this.clients.set(clients);
      this.types.set(types);
    } catch (error) {
      this.error.set(apiFailure(error).message);
    } finally {
      this.loading.set(false);
    }
  }

  /** Abre una ficha y su historial sin permitir que una respuesta anterior cambie la selección. */
  async select(client: HotelClient): Promise<void> {
    const generation = ++this.selectionGeneration;
    this.selected.set(client);
    this.bookings.set([]);
    this.editing.set(false);
    this.togglePending.set(false);
    this.detailLoading.set(true);
    this.error.set('');
    try {
      const bookings = this.auth.can('Reservaciones.Gestionar')
        ? await this.api.bookings(client.id)
        : [];
      if (generation === this.selectionGeneration) this.bookings.set(bookings);
    } catch (error) {
      if (generation === this.selectionGeneration) this.error.set(apiFailure(error).message);
    } finally {
      if (generation === this.selectionGeneration) this.detailLoading.set(false);
    }
  }

  /** Abre un alta o copia la ficha completa para conservar los campos que no cambian. */
  edit(client?: HotelClient): void {
    this.draft = client ? { ...client } : this.empty();
    this.editing.set(true);
    this.togglePending.set(false);
    this.error.set('');
    this.message.set('');
  }

  /** Crea o actualiza la ficha; los descuentos y documentos son validados por la API. */
  async save(): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    this.message.set('');
    try {
      const client = this.draft.id
        ? await this.api.updateClient(this.draft)
        : await this.api.createClient(this.draft);
      this.editing.set(false);
      this.message.set('Ficha de cliente guardada.');
      await this.load();
      await this.select(client);
    } catch (error) {
      this.error.set(apiFailure(error).message);
    } finally {
      this.saving.set(false);
    }
  }

  /** Confirma la activación o desactivación; una ficha con reservas activas se protege en el servidor. */
  async toggle(): Promise<void> {
    const client = this.selected();
    if (!client || this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      const updated = await this.api.clientActive(client.id, !client.activo);
      this.togglePending.set(false);
      this.message.set(
        updated.activo ? 'Cliente reactivado.' : 'Cliente desactivado; su historial se conserva.',
      );
      await this.load();
      await this.select(updated);
    } catch (error) {
      this.error.set(apiFailure(error).message);
    } finally {
      this.saving.set(false);
    }
  }
}
