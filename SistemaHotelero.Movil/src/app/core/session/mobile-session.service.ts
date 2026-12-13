import { computed, inject, Injectable, signal } from '@angular/core';

import { HotelMobileService } from '../hotel-mobile.service';

/** Roles disponibles únicamente para recorrer la maqueta, sin identidad ni permisos reales. */
export type MobileRole = 'huesped' | 'mesero' | 'camarista';

/** Presenta los estados de sesión sin guardar contraseñas, tokens ni acceder a una API. */
@Injectable({ providedIn: 'root' })
export class MobileSessionService {
  private readonly hotel = inject(HotelMobileService);
  readonly state = signal<'guest' | 'active' | 'expired'>('guest');
  readonly role = signal<MobileRole | null>(null);
  readonly name = signal('Invitado');
  readonly active = computed(() => this.state() === 'active');
  readonly staff = computed(() => this.active() && this.role() !== 'huesped');
  readonly roleLabel = computed(
    () => ({ huesped: 'Huésped', mesero: 'Mesero', camarista: 'Camarista' })[this.role() ?? 'huesped'],
  );
  readonly home = computed(() =>
    this.active() && this.role() === 'mesero'
      ? '/app/waiter'
      : this.active() && this.role() === 'camarista'
        ? '/app/housekeeping'
        : '/app/home',
  );

  /** Abre una sesión de muestra elegida explícitamente desde la presentación de roles. */
  enter(role: MobileRole, name?: string): void {
    if (role === 'huesped') {
      const guestName =
        name?.trim() || (this.hotel.profile().name === 'Invitado' ? 'Huésped de prueba' : this.hotel.profile().name);
      this.hotel.profile.update((profile) => ({ ...profile, name: guestName }));
      name = guestName;
    }
    this.role.set(role);
    this.name.set(
      name?.trim() ||
        { huesped: 'Huésped de prueba', mesero: 'Alex · Restaurante', camarista: 'Sam · Habitaciones' }[role],
    );
    this.state.set('active');
  }

  /** Simula expiración para revisar el mensaje y la vuelta al acceso. */
  expire(): void {
    this.state.set('expired');
  }

  /** Cierra la sesión visual y limpia los datos personales y consumos locales del huésped. */
  logout(): void {
    this.role.set(null);
    this.name.set('Invitado');
    this.state.set('guest');
    this.hotel.resetSession();
  }
}
