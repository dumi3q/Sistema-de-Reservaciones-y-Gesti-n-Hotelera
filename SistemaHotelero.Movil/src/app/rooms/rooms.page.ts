import { CurrencyPipe } from '@angular/common';
import type { OnInit } from '@angular/core';
import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonInput,
  IonSelect,
  IonSelectOption,
  IonButton,
  IonCard,
  IonCardContent,
  IonBadge,
  IonModal,
  IonButtons,
  IonFooter,
  IonNote,
} from '@ionic/angular';

import { apiFailure } from '../../../../ContratosFrontend/api-error';
import { hotelDay } from '../../../../ContratosFrontend/hospedaje.models';
import type { HotelQuote } from '../../../../ContratosFrontend/hospedaje.models';
import { catalogPhotos, referenceRoomPhotos } from '../../../../ContratosFrontend/room-photos';
import { AuthSessionService } from '../core/auth/auth-session.service';
import { HospedajeApiService } from '../core/hospedaje/hospedaje-api.service';
import type { MobileRoom } from '../core/hotel-mobile.service';
import { HotelImageComponent } from '../shared/hotel-image/hotel-image.component';
import { ViewStateComponent } from '../shared/view-state/view-state.component';

/** Busca habitaciones por edificio y piso, y abre el resumen antes de reservar. */
@Component({
  selector: 'app-rooms',
  imports: [
    HotelImageComponent,
    FormsModule,
    ViewStateComponent,
    CurrencyPipe,
    RouterLink,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonInput,
    IonSelect,
    IonSelectOption,
    IonButton,
    IonCard,
    IonCardContent,
    IonBadge,
    IonModal,
    IonButtons,
    IonFooter,
    IonNote,
  ],
  templateUrl: './rooms.page.html',
  styleUrl: './rooms.page.scss',
})
export class RoomsPage implements OnInit {
  readonly today = hotelDay;
  private readonly route = inject(ActivatedRoute);

  /** Lee la ruta vigente porque Ionic puede reutilizar esta página después del login. */
  private get params() {
    return this.route.snapshot.queryParamMap;
  }
  private readonly api = inject(HospedajeApiService);
  private readonly auth = inject(AuthSessionService);
  readonly rooms = signal<MobileRoom[]>([]);
  private readonly catalogLoaded = signal(false);
  private readonly availableIds = signal<Set<number>>(new Set());
  readonly quote = signal<HotelQuote | null>(null);
  readonly saving = signal(false);
  private readonly modal = viewChild(IonModal);
  private readonly router = inject(Router);
  readonly start = signal(this.params.get('entrada') ?? hotelDay());
  readonly end = signal(this.params.get('salida') ?? hotelDay(2));
  readonly type = signal('Todas');
  readonly maxPrice = signal(1000);
  readonly children = signal(Number(this.params.get('ninos') ?? 0));
  readonly balcony = signal(false);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly gallery = signal(1);
  readonly stage = signal<'room' | 'guests'>('room');
  readonly formError = signal('');
  guestName = this.auth.fullName();
  guestEmail = this.auth.profile()?.emailContacto ?? this.auth.profile()?.email ?? '';
  note = '';
  readonly guests = signal(Number(this.params.get('adultos') ?? 1));
  readonly applied = signal({
    start: this.start(),
    end: this.end(),
    guests: 1,
    children: 0,
    type: 'Todas',
    maxPrice: 1000,
    balcony: false,
  });
  readonly building = signal('A');
  readonly floor = signal(1);
  readonly selected = signal<MobileRoom | null>(null);
  readonly message = signal('');
  readonly success = signal('');
  readonly floors = computed(() =>
    Array.from({ length: this.buildingFloors().get(this.building()) ?? 0 }, (_, i) => i + 1),
  );
  private readonly buildingFloors = signal(new Map<string, number>());
  readonly buildings = signal<string[]>([]);
  readonly types = computed(() => ['Todas', ...new Set(this.rooms().map((room) => room.type))]);
  readonly visible = computed(() =>
    this.rooms().filter((room) => room.building === this.building() && room.floor === this.floor()),
  );
  readonly pending = computed(
    () =>
      this.start() !== this.applied().start ||
      this.end() !== this.applied().end ||
      this.guests() !== this.applied().guests ||
      this.children() !== this.applied().children ||
      this.type() !== this.applied().type ||
      this.maxPrice() !== this.applied().maxPrice ||
      this.balcony() !== this.applied().balcony,
  );
  readonly nights = computed(() => (Date.parse(this.applied().end) - Date.parse(this.applied().start)) / 86400000);

  /** Carga edificios y pisos reales; el buscador nunca usa el inventario de demostración. */
  async ngOnInit(): Promise<void> {
    this.loading.set(true);
    try {
      const catalog = await this.api.catalog();
      this.catalogLoaded.set(true);
      this.buildings.set(catalog.edificios.map((e) => e.codigo));
      this.buildingFloors.set(new Map(catalog.edificios.map((e) => [e.codigo, e.cantidadPisos])));
      this.rooms.set(
        catalog.habitaciones.map((h) => ({
          id: String(h.id),
          building: h.edificioCodigo,
          floor: h.piso,
          type: h.tipo,
          adults: h.adultos,
          children: h.ninos,
          amenities: h.amenidades,
          description: h.descripcion,
          price: h.precioBase,
          maintenance: false,
          photos: catalogPhotos(h.fotos).length
            ? catalogPhotos(h.fotos)
            : referenceRoomPhotos(h.tipo, h.amenidades, 'assets/images/'),
          photosAreIllustrative: catalogPhotos(h.fotos).length === 0,
        })),
      );
      this.building.set(catalog.edificios[0]?.codigo ?? '');
      await this.search();
      const restored = this.rooms().find((room) => room.id === this.params.get('habitacion'));
      if (restored && this.available(restored)) this.open(restored);
    } catch (error) {
      this.error.set(apiFailure(error).message);
    } finally {
      this.loading.set(false);
    }
  }

  /** Refresca disponibilidad y recupera la selección cuando Ionic reutiliza la página. */
  async ionViewWillEnter(): Promise<void> {
    if (!this.catalogLoaded() || this.loading()) return;
    this.quote.set(null);
    const params = this.params;
    if (params.has('entrada')) this.start.set(params.get('entrada')!);
    if (params.has('salida')) this.end.set(params.get('salida')!);
    if (params.has('adultos')) this.guests.set(Number(params.get('adultos')));
    if (params.has('ninos')) this.children.set(Number(params.get('ninos')));
    await this.search();
    const restored = this.rooms().find((room) => room.id === params.get('habitacion'));
    if (restored && this.available(restored)) this.open(restored);
  }

  /** Obtiene una cotización vinculada al huésped antes de permitir crear la reserva. */
  async review(): Promise<void> {
    const room = this.selected();
    if (!room || this.saving()) return;
    if (!this.auth.authenticated()) {
      await this.modal()?.dismiss();
      this.selected.set(null);
      const selection = this.applied();
      const query = new URLSearchParams({
        habitacion: room.id,
        entrada: selection.start,
        salida: selection.end,
        adultos: String(selection.guests),
        ninos: String(selection.children),
      });
      await this.router.navigate(['/login'], { queryParams: { returnUrl: '/app/rooms?' + query } });
      return;
    }
    this.saving.set(true);
    this.formError.set('');
    this.quote.set(null);
    try {
      this.quote.set(await this.api.quote(this.api.request(Number(room.id), this.applied(), this.note)));
      this.guestName = this.auth.fullName();
      this.guestEmail = this.auth.profile()?.emailContacto ?? this.auth.profile()?.email ?? '';
      this.stage.set('guests');
    } catch (error) {
      this.formError.set(apiFailure(error).message);
    } finally {
      this.saving.set(false);
    }
  }

  /** Reintenta también el catálogo cuando la primera conexión falló. */
  async retry(): Promise<void> {
    if (this.catalogLoaded()) await this.search();
    else await this.ngOnInit();
  }

  /** Genera los controles para las fotos reales o las fotografías sintéticas de referencia. */
  photoNumbers(room: MobileRoom): number[] {
    return Array.from({ length: room.photos?.length || 1 }, (_, index) => index + 1);
  }

  /** Comprueba una habitación contra los filtros de la última búsqueda aplicada. */
  available(room: MobileRoom): boolean {
    const selection = this.applied();
    return (
      !this.loading() &&
      !this.pending() &&
      (selection.type === 'Todas' || room.type === selection.type) &&
      room.price <= selection.maxPrice &&
      (!selection.balcony || room.amenities.includes('Balcón')) &&
      this.availableIds().has(Number(room.id))
    );
  }

  /** Aplica las fechas y anuncia cuántas habitaciones hay en el hotel. */
  async search(): Promise<void> {
    this.error.set('');
    this.message.set('');
    if (
      this.start() < hotelDay() ||
      !Number.isFinite(Date.parse(this.start())) ||
      !Number.isFinite(Date.parse(this.end())) ||
      this.end() <= this.start() ||
      !Number.isFinite(this.maxPrice()) ||
      this.maxPrice() <= 0
    ) {
      this.error.set('Elige fechas válidas desde hoy y un precio mayor que cero.');
      return;
    }
    this.loading.set(true);
    try {
      const results = await this.api.search({
        start: this.start(),
        end: this.end(),
        guests: this.guests(),
        children: this.children(),
      });
      this.availableIds.set(new Set(results.map((h) => h.habitacionId)));
      const prices = new Map(results.map((h) => [h.habitacionId, h.precioPromedioNoche]));
      this.rooms.update((rooms) =>
        rooms.map((room) => ({ ...room, price: prices.get(Number(room.id)) ?? room.price })),
      );
      this.applied.set({
        start: this.start(),
        end: this.end(),
        guests: this.guests(),
        children: this.children(),
        type: this.type(),
        maxPrice: this.maxPrice(),
        balcony: this.balcony(),
      });
      this.loading.set(false);
      const rooms = this.rooms().filter((room) => this.available(room));
      if (rooms.length) {
        this.building.set(rooms[0].building);
        this.floor.set(rooms[0].floor);
      }
      this.message.set(
        rooms.length
          ? rooms.length + ' habitaciones disponibles. Te mostramos el primer piso con opciones.'
          : 'No hay habitaciones con estos filtros. Prueba otras fechas, tipo o capacidad.',
      );
    } catch (error) {
      this.availableIds.set(new Set());
      this.error.set(apiFailure(error).message);
    } finally {
      this.loading.set(false);
    }
  }

  /** Cuenta las habitaciones del piso para mostrar opciones antes de seleccionarlo. */
  floorCount(floor: number): number {
    return this.rooms().filter(
      (room) => room.building === this.building() && room.floor === floor && this.available(room),
    ).length;
  }

  /** Abre la ficha con la galería y reinicia el paso de huéspedes. */
  open(room: MobileRoom): void {
    this.selected.set(room);
    this.gallery.set(1);
    this.stage.set('room');
    this.success.set('');
    this.formError.set('');
  }

  /** Cuenta la disponibilidad del edificio para mostrarla en el selector. */
  count(building: string): number {
    return this.rooms().filter((room) => room.building === building && this.available(room)).length;
  }

  /** Crea una reserva pendiente de pago; la API evita solapamientos y calcula el anticipo. */
  async reserve(): Promise<void> {
    const room = this.selected();
    if (!room || !this.quote() || this.saving()) return;
    this.saving.set(true);
    this.formError.set('');
    try {
      const reservation = await this.api.create(this.api.request(Number(room.id), this.applied(), this.note));
      await this.modal()?.dismiss();
      this.selected.set(null);
      await this.router.navigate(['/app/payments'], { queryParams: { booking: reservation.id } });
    } catch (error) {
      this.formError.set(apiFailure(error).message);
    } finally {
      this.saving.set(false);
    }
  }
}
