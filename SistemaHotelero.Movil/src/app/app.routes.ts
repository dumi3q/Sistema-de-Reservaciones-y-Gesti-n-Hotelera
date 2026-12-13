import type { Routes } from '@angular/router';

import { mobileRoleGuard, mobileSessionStateGuard } from './core/session/mobile-role.guard';

/** Carga cada página móvil dentro de la navegación por pestañas de Ionic. */
export const routes: Routes = [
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
  { path: 'recover', loadComponent: () => import('./recover/recover.page').then((module) => module.RecoverPage) },
  {
    path: 'app',
    canActivateChild: [mobileSessionStateGuard],
    loadComponent: () => import('./tabs/tabs.page').then((module) => module.TabsPage),
    children: [
      {
        path: 'waiter/tables/:id/order',
        canActivate: [mobileRoleGuard],
        data: { roles: ['mesero'] },
        loadComponent: () => import('./waiter-compose/waiter-compose.page').then((module) => module.WaiterComposePage),
      },
      {
        path: 'waiter/tables/:id',
        canActivate: [mobileRoleGuard],
        data: { roles: ['mesero'] },
        loadComponent: () => import('./waiter-table/waiter-table.page').then((module) => module.WaiterTablePage),
      },
      {
        path: 'waiter/orders/:id',
        canActivate: [mobileRoleGuard],
        data: { roles: ['mesero'] },
        loadComponent: () =>
          import('./waiter-order-detail/waiter-order-detail.page').then((module) => module.WaiterOrderDetailPage),
      },
      {
        path: 'waiter-orders',
        canActivate: [mobileRoleGuard],
        data: { roles: ['mesero'] },
        loadComponent: () => import('./waiter-orders/waiter-orders.page').then((module) => module.WaiterOrdersPage),
      },
      {
        path: 'waiter',
        canActivate: [mobileRoleGuard],
        data: { roles: ['mesero'] },
        loadComponent: () => import('./waiter/waiter.page').then((module) => module.WaiterPage),
      },
      {
        path: 'housekeeping/tasks/:id',
        canActivate: [mobileRoleGuard],
        data: { roles: ['camarista'] },
        loadComponent: () =>
          import('./housekeeping-task/housekeeping-task.page').then((module) => module.HousekeepingTaskPage),
      },
      {
        path: 'housekeeping-rooms',
        canActivate: [mobileRoleGuard],
        data: { roles: ['camarista'] },
        loadComponent: () =>
          import('./housekeeping-rooms/housekeeping-rooms.page').then((module) => module.HousekeepingRoomsPage),
      },
      {
        path: 'housekeeping',
        canActivate: [mobileRoleGuard],
        data: { roles: ['camarista'] },
        loadComponent: () => import('./housekeeping/housekeeping.page').then((module) => module.HousekeepingPage),
      },
      {
        path: 'work-notifications',
        canActivate: [mobileRoleGuard],
        data: { roles: ['mesero', 'camarista'] },
        loadComponent: () =>
          import('./work-notifications/work-notifications.page').then((module) => module.WorkNotificationsPage),
      },
      { path: 'help', loadComponent: () => import('./help/help.page').then((module) => module.HelpPage) },
      {
        path: 'bookings/:id',
        loadComponent: () => import('./booking-detail/booking-detail.page').then((module) => module.BookingDetailPage),
      },
      {
        path: 'orders/:id',
        loadComponent: () => import('./order-detail/order-detail.page').then((module) => module.OrderDetailPage),
      },

      {
        path: 'notifications',
        loadComponent: () => import('./notifications/notifications.page').then((module) => module.NotificationsPage),
      },
      {
        path: 'payments',
        loadComponent: () => import('./payments/payments.page').then((module) => module.PaymentsPage),
      },
      { path: 'home', loadComponent: () => import('./home/home.page').then((module) => module.HomePage) },
      { path: 'rooms', loadComponent: () => import('./rooms/rooms.page').then((module) => module.RoomsPage) },
      {
        path: 'bookings',
        loadComponent: () => import('./bookings/bookings.page').then((module) => module.BookingsPage),
      },
      { path: 'dining', loadComponent: () => import('./dining/dining.page').then((module) => module.DiningPage) },
      { path: 'cart', loadComponent: () => import('./cart/cart.page').then((module) => module.CartPage) },
      { path: 'profile', loadComponent: () => import('./profile/profile.page').then((module) => module.ProfilePage) },
      {
        path: 'requests',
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
