import { inject } from '@angular/core';
import type { CanActivateFn } from '@angular/router';
import { Router } from '@angular/router';

import { MobileSessionService } from '../session/mobile-session.service';

import { AuthSessionService } from './auth-session.service';

/** Las reservas reales requieren identidad de la API; un rol de muestra no abre datos personales. */
export const accountGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthSessionService);
  const router = inject(Router);
  await auth.restore();
  return auth.authenticated() || router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};

/** La operación real de meseros exige permiso de la API; una sesión de muestra no lo sustituye. */
export const restaurantGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthSessionService),
    router = inject(Router),
    session = inject(MobileSessionService);
  await auth.restore();
  if (!auth.authenticated()) return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
  if (session.demoMode()) return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
  return auth.can('PEDIDOS.GESTIONAR') || router.createUrlTree(['/access-denied']);
};

/** Los pedidos propios requieren una identidad real y nunca se ejecutan desde el recorrido de muestra. */
export const guestOrdersGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthSessionService),
    session = inject(MobileSessionService),
    router = inject(Router);
  await auth.restore();
  return (
    (auth.authenticated() && !session.demoMode()) ||
    router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } })
  );
};

/** Las tareas operativas requieren permiso real; seleccionar un rol de muestra no concede acceso. */
export const housekeepingGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthSessionService);
  const router = inject(Router);
  const session = inject(MobileSessionService);
  await auth.restore();
  if (!auth.authenticated() || session.demoMode())
    return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
  return auth.can('SOLICITUDES.ATENDER') || router.createUrlTree(['/access-denied']);
};

/** Las solicitudes propias exigen sesión real y excluyen la demostración. */
export const serviceGuestGuard: CanActivateFn = guestOrdersGuard;

/** Las bandejas reales excluyen sesiones de muestra. */
export const noticesGuard: CanActivateFn = guestOrdersGuard;
/** Los avisos operativos requieren permiso real de pedidos o solicitudes. */
export const workerNoticesGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthSessionService),
    router = inject(Router),
    session = inject(MobileSessionService);
  await auth.restore();
  if (!auth.authenticated() || session.demoMode())
    return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
  return auth.can('PEDIDOS.GESTIONAR') || auth.can('SOLICITUDES.ATENDER') || router.createUrlTree(['/access-denied']);
};
