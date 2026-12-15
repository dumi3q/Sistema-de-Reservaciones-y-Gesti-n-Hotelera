import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { IonTabs, IonTabBar, IonTabButton, IonLabel, IonIcon, IonBadge } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  homeOutline,
  bedOutline,
  restaurantOutline,
  personCircleOutline,
  notificationsOutline,
  clipboardOutline,
  receiptOutline,
} from 'ionicons/icons';
import { filter, map } from 'rxjs';

import { HotelMobileService } from '../core/hotel-mobile.service';
import { GuestRoomCartService } from '../core/restaurante/guest-room-cart.service';
import { MobileSessionService } from '../core/session/mobile-session.service';

/** Aloja las cuatro secciones principales y conserva la navegación inferior de Ionic. */
@Component({
  selector: 'app-tabs',
  imports: [IonTabs, IonTabBar, IonTabButton, IonLabel, IonIcon, IonBadge],
  templateUrl: './tabs.page.html',
  styleUrl: './tabs.page.scss',
})
export class TabsPage {
  private readonly router = inject(Router);
  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  readonly session = inject(MobileSessionService);
  readonly demo = inject(HotelMobileService);
  readonly guestCart = inject(GuestRoomCartService);
  /** Las cuatro opciones mantienen su posición y tamaño al cambiar el rol de muestra. */
  readonly navigation = computed(() => {
    if (this.session.staff()) {
      const waiter = this.session.role() === 'mesero';
      return [
        {
          id: waiter ? 'waiter' : 'housekeeping',
          href: this.session.home(),
          label: waiter ? 'Mesas' : 'Mis tareas',
          icon: waiter ? 'restaurant-outline' : 'clipboard-outline',
        },
        {
          id: waiter ? 'waiter-orders' : 'housekeeping-rooms',
          href: waiter ? '/app/waiter-orders' : '/app/housekeeping-rooms',
          label: waiter ? 'Comandas' : 'Habitaciones',
          icon: waiter ? 'receipt-outline' : 'bed-outline',
        },
        {
          id: waiter ? 'waiter-reservations' : 'housekeeping-history',
          href: waiter ? '/app/waiter-reservations' : '/app/housekeeping-history',
          label: waiter ? 'Agenda' : 'Historial',
          icon: waiter ? 'clipboard-outline' : 'notifications-outline',
        },
        { id: 'profile', href: '/app/profile', label: 'Mi cuenta', icon: 'person-circle-outline' },
      ];
    }
    return [
      { id: 'home', href: '/app/home', label: 'Inicio', icon: 'home-outline' },
      { id: 'rooms', href: '/app/rooms', label: 'Reservar', icon: 'bed-outline' },
      { id: 'dining', href: '/app/dining', label: 'Comer', icon: 'restaurant-outline' },
      { id: 'profile', href: '/app/profile', label: 'Mi cuenta', icon: 'person-circle-outline' },
    ];
  });

  /** Obtiene la sección real de la ruta para conservar la marca al abrir detalles o volver atrás. */
  readonly activeIndex = computed(() => {
    const url = this.currentUrl().split(/[?#]/)[0];
    if (this.session.staff()) {
      if (url.startsWith('/app/profile') || url.startsWith('/app/help')) {
        return 3;
      }
      if (
        url.startsWith('/app/housekeeping-history') ||
        url.startsWith('/app/work-notifications') ||
        url.startsWith('/app/waiter-reservations')
      ) {
        return 2;
      }
      if (
        url.startsWith('/app/waiter-orders') ||
        url.startsWith('/app/waiter/orders/') ||
        url.startsWith('/app/housekeeping-rooms')
      ) {
        return 1;
      }
      return 0;
    }
    if (/^\/app\/(rooms|bookings)(\/|$)/.test(url)) {
      return 1;
    }
    if (/^\/app\/(dining|cart|orders)(\/|$)/.test(url)) {
      return 2;
    }
    if (/^\/app\/(profile|help|requests|notifications|payments)(\/|$)/.test(url)) {
      return 3;
    }
    return 0;
  });

  /** Registra los iconos que usa la barra inferior. */
  constructor() {
    addIcons({
      homeOutline,
      bedOutline,
      restaurantOutline,
      personCircleOutline,
      notificationsOutline,
      clipboardOutline,
      receiptOutline,
    });
  }
}
