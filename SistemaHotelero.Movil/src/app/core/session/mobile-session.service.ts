import { computed, effect, inject, Injectable, signal } from '@angular/core';

import { AuthSessionService } from '../auth/auth-session.service';
import { HotelMobileService } from '../hotel-mobile.service';

/** Recorridos móviles disponibles; la API mantiene la autorización de cada operación. */
export type MobileRole = 'huesped' | 'mesero' | 'camarista';

/** Adapta la identidad de AuthSessionService a las pantallas móviles y separa los recorridos de muestra. */
@Injectable({ providedIn: 'root' })
export class MobileSessionService {
  private readonly hotel = inject(HotelMobileService);
  private readonly auth = inject(AuthSessionService);
  readonly demoMode = signal(false);

  /** Sincroniza la identidad de la API sin convertir los roles de muestra en permisos reales. */
  constructor() {
    effect(() => {
      this.auth.profile();
      if (!this.demoMode()) this.useAccount();
    });
  }

  /** Traduce los permisos del servidor al recorrido móvil disponible para ese trabajador. */
  useAccount(): void {
    this.demoMode.set(false);
    const profile = this.auth.profile();
    if (!profile) {
      this.role.set(null);
      this.name.set('Invitado');
      this.state.set('guest');
      return;
    }
    const role: MobileRole = this.auth.can('Pedidos.Gestionar')
      ? 'mesero'
      : this.auth.can('Solicitudes.Atender')
        ? 'camarista'
        : 'huesped';
    this.role.set(role);
    this.name.set(this.auth.fullName());
    this.state.set('active');
    this.hotel.profile.update((p) => ({
      ...p,
      name: this.auth.fullName(),
      email: profile.emailContacto ?? profile.email,
      phone: profile.telefono ?? '',
    }));
  }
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
    this.demoMode.set(true);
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
    this.demoMode.set(false);
    void this.auth.logout();
  }
}
