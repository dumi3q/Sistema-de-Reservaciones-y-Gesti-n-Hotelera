import type { Routes } from '@angular/router';

import {
  accountGuard,
  restaurantGuard,
  guestOrdersGuard,
  housekeepingGuard,
  serviceGuestGuard,
  noticesGuard,
  workerNoticesGuard,
} from './core/auth/auth.guards';
import { mobileSessionStateGuard } from './core/session/mobile-role.guard';

/** Carga cada página móvil dentro de la navegación por pestañas de Ionic. */
export const routes: Routes = [
  { path: 'verify-email', redirectTo: 'login', pathMatch: 'full' },
  {
    path: 'demo-access',
    loadComponent: () => import('./demo-access/demo-access.page').then((module) => module.DemoAccessPage),
  },
  {
    path: 'access-denied',
    loadComponent: () => import('./access-denied/access-denied.page').then((module) => module.AccessDeniedPage),
  },
  {
    path: 'session-expired',
    loadComponent: () => import('./session-expired/session-expired.page').then((module) => module.SessionExpiredPage),
  },

  { path: 'login', loadComponent: () => import('./login/login.page').then((module) => module.LoginPage) },
  { path: 'recover', redirectTo: 'login', pathMatch: 'full' },
  {
    path: 'app',
    canActivateChild: [mobileSessionStateGuard],
    loadComponent: () => import('./tabs/tabs.page').then((module) => module.TabsPage),
    children: [
      {
        path: 'waiter/tables/:id/order',
        canActivate: [restaurantGuard],
        data: { roles: ['mesero'] },
        loadComponent: () => import('./waiter-compose/waiter-compose.page').then((module) => module.WaiterComposePage),
      },
      {
        path: 'waiter/tables/:id',
        canActivate: [restaurantGuard],
        data: { roles: ['mesero'] },
        loadComponent: () => import('./waiter-table/waiter-table.page').then((module) => module.WaiterTablePage),
      },
      {
        path: 'waiter/orders/:id',
        canActivate: [restaurantGuard],
        data: { roles: ['mesero'] },
        loadComponent: () =>
          import('./waiter-order-detail/waiter-order-detail.page').then((module) => module.WaiterOrderDetailPage),
      },
      {
        path: 'waiter-orders',
        canActivate: [restaurantGuard],
        data: { roles: ['mesero'] },
        loadComponent: () => import('./waiter-orders/waiter-orders.page').then((module) => module.WaiterOrdersPage),
      },
      {
        path: 'waiter',
        canActivate: [restaurantGuard],
        data: { roles: ['mesero'] },
        loadComponent: () => import('./waiter/waiter.page').then((module) => module.WaiterPage),
      },
      {
        path: 'waiter-reservations',
        canActivate: [restaurantGuard],
        loadComponent: () =>
          import('./waiter-reservations/waiter-reservations.page').then((m) => m.WaiterReservationsPage),
      },
      {
        path: 'housekeeping/tasks/:id',
        canActivate: [housekeepingGuard],
        data: { roles: ['camarista'] },
        loadComponent: () =>
          import('./housekeeping-task/housekeeping-task.page').then((module) => module.HousekeepingTaskPage),
      },
      {
        path: 'housekeeping-rooms',
        canActivate: [housekeepingGuard],
        data: { roles: ['camarista'] },
        loadComponent: () =>
          import('./housekeeping-rooms/housekeeping-rooms.page').then((module) => module.HousekeepingRoomsPage),
      },
      {
        path: 'housekeeping-history',
        canActivate: [housekeepingGuard],
        data: { history: true },
        loadComponent: () => import('./housekeeping/housekeeping.page').then((module) => module.HousekeepingPage),
      },
      {
        path: 'housekeeping',
        canActivate: [housekeepingGuard],
        data: { roles: ['camarista'] },
        loadComponent: () => import('./housekeeping/housekeeping.page').then((module) => module.HousekeepingPage),
      },
      {
        path: 'work-notifications',
        canActivate: [workerNoticesGuard],
        data: { roles: ['mesero', 'camarista'] },
        loadComponent: () =>
          import('./work-notifications/work-notifications.page').then((module) => module.WorkNotificationsPage),
      },
      { path: 'help', loadComponent: () => import('./help/help.page').then((module) => module.HelpPage) },
      {
        path: 'bookings/:id',
        canActivate: [accountGuard],
        loadComponent: () => import('./booking-detail/booking-detail.page').then((module) => module.BookingDetailPage),
      },
      {
        path: 'orders/:id',
        canActivate: [guestOrdersGuard],
        loadComponent: () => import('./order-detail/order-detail.page').then((module) => module.OrderDetailPage),
      },

      {
        path: 'notifications',
        canActivate: [noticesGuard],
        loadComponent: () => import('./notifications/notifications.page').then((module) => module.NotificationsPage),
      },
      {
        path: 'invoices/:id',
        canActivate: [accountGuard],
        loadComponent: () => import('./invoice-detail/invoice-detail.page').then((module) => module.InvoiceDetailPage),
      },
      {
        path: 'payments',
        canActivate: [accountGuard],
        loadComponent: () => import('./payments/payments.page').then((module) => module.PaymentsPage),
      },
      { path: 'home', loadComponent: () => import('./home/home.page').then((module) => module.HomePage) },
      { path: 'rooms', loadComponent: () => import('./rooms/rooms.page').then((module) => module.RoomsPage) },
      {
        path: 'bookings',
        canActivate: [accountGuard],
        loadComponent: () => import('./bookings/bookings.page').then((module) => module.BookingsPage),
      },
      { path: 'dining', loadComponent: () => import('./dining/dining.page').then((module) => module.DiningPage) },
      {
        path: 'cart',
        canActivate: [guestOrdersGuard],
        loadComponent: () => import('./cart/cart.page').then((module) => module.CartPage),
      },
      { path: 'profile', loadComponent: () => import('./profile/profile.page').then((module) => module.ProfilePage) },
      {
        path: 'requests',
        canActivate: [serviceGuestGuard],
        loadComponent: () => import('./requests/requests.page').then((module) => module.RequestsPage),
      },
      { path: '', redirectTo: 'home', pathMatch: 'full' },
      { path: '**', loadComponent: () => import('./not-found/not-found.page').then((module) => module.NotFoundPage) },
    ],
  },
  { path: 'home', redirectTo: 'app/home', pathMatch: 'full' },
  { path: '', redirectTo: 'app/home', pathMatch: 'full' },
  { path: '**', loadComponent: () => import('./not-found/not-found.page').then((module) => module.NotFoundPage) },
];
