import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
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

import type { MobileRoom } from '../core/hotel-mobile.service';
import { HotelMobileService } from '../core/hotel-mobile.service';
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
export class RoomsPage {
  readonly demo = inject(HotelMobileService);
  private readonly modal = viewChild(IonModal);
  private readonly router = inject(Router);
  readonly start = signal(this.demo.today());
  readonly end = signal(this.demo.today(2));
  readonly type = signal('Todas');
  readonly maxPrice = signal(300);
  readonly children = signal(0);
  readonly balcony = signal(false);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly gallery = signal(1);
  readonly stage = signal<'room' | 'guests'>('room');
  readonly formError = signal('');
  guestName = this.demo.profile().name === 'Invitado' ? '' : this.demo.profile().name;
  guestEmail = this.demo.profile().email;
  note = '';
  readonly guests = signal(1);
  readonly applied = signal({
    start: this.start(),
    end: this.end(),
    guests: 1,
    children: 0,
    type: 'Todas',
    maxPrice: 300,
    balcony: false,
  });
  readonly building = signal('A');
  readonly floor = signal(1);
  readonly selected = signal<MobileRoom | null>(null);
  readonly message = signal('');
  readonly success = signal('');
  readonly floors = [1, 2, 3, 4, 5, 6];
  readonly buildings = ['A', 'B', 'C', 'D'];
  readonly visible = computed(() =>
    this.demo.rooms.filter((room) => room.building === this.building() && room.floor === this.floor()),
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

  /** Comprueba una habitación contra los filtros de la última búsqueda aplicada. */
  available(room: MobileRoom): boolean {
    const selection = this.applied();
    return (
      (selection.type === 'Todas' || room.type === selection.type) &&
      room.price <= selection.maxPrice &&
      (!selection.balcony || room.amenities.includes('Balcón')) &&
      this.demo.available(room, selection.start, selection.end, selection.guests, selection.children)
    );
  }

  /** Aplica las fechas y anuncia cuántas habitaciones hay en el hotel. */
  async search(): Promise<void> {
    this.error.set('');
    this.message.set('');
    if (!this.demo.validDates(this.start(), this.end()) || !Number.isFinite(this.maxPrice()) || this.maxPrice() <= 0) {
      this.error.set('Elige fechas válidas desde hoy y un precio mayor que cero.');
      return;
    }
    if (!this.demo.online()) {
      this.error.set('No hay conexión. Conservamos la última búsqueda para que puedas consultarla.');
      return;
    }
    this.loading.set(true);
    try {
      // Cede un cuadro al navegador para pintar el skeleton antes de preparar el catálogo local.
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      this.applied.set({
        start: this.start(),
        end: this.end(),
        guests: this.guests(),
        children: this.children(),
        type: this.type(),
        maxPrice: this.maxPrice(),
        balcony: this.balcony(),
      });
      const rooms = this.demo.rooms.filter((room) => this.available(room));
      if (rooms.length) {
        this.building.set(rooms[0].building);
        this.floor.set(rooms[0].floor);
      }
      this.message.set(
        rooms.length
          ? rooms.length + ' habitaciones disponibles. Te mostramos el primer piso con opciones.'
          : 'No hay habitaciones con estos filtros. Prueba otras fechas, tipo o capacidad.',
      );
    } catch {
      this.error.set('No pudimos preparar las habitaciones. Vuelve a intentarlo.');
    } finally {
      this.loading.set(false);
    }
  }

  /** Cuenta las habitaciones del piso para mostrar opciones antes de seleccionarlo. */
  floorCount(floor: number): number {
    return this.demo.rooms.filter(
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
    return this.demo.rooms.filter((room) => room.building === building && this.available(room)).length;
  }

  /** Confirma una reserva ficticia y muestra su código sin realizar un cobro. */
  async reserve(): Promise<void> {
    const room = this.selected();
    if (!room) {
      return;
    }
    if (this.guestName.trim().length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.guestEmail.trim())) {
      this.formError.set('Escribe el nombre del titular y un correo válido.');
      return;
    }
    const selection = this.applied();
    const id = this.demo.reserve(
      room,
      selection.start,
      selection.end,
      selection.guests,
      selection.children,
      this.guestName.trim(),
      this.guestEmail.trim(),
      this.note.trim(),
    );
    this.success.set(id ? 'Reserva de prueba confirmada · ' + id : 'La habitación ya no está disponible.');
    if (id) {
      this.formError.set('');
      // Cierra la capa de Ionic antes de navegar para no dejar un modal encima de la ficha.
      await this.modal()?.dismiss();
      this.selected.set(null);
      await this.router.navigate(['/app/bookings', id]);
    }
  }
}
