import { inject } from '@angular/core';
import type { CanActivateFn } from '@angular/router';
import { Router } from '@angular/router';

import type { MobileRole } from './mobile-session.service';
import { MobileSessionService } from './mobile-session.service';

/** Controla la navegación de la demo. La autorización real deberá comprobarse en el servidor. */
export const mobileRoleGuard: CanActivateFn = (route) => {
  const session = inject(MobileSessionService);
  const router = inject(Router);
  if (session.state() === 'expired') {
    return router.createUrlTree(['/session-expired']);
  }
  if (!session.active()) {
    return router.createUrlTree(['/login']);
  }
  const roles = route.data['roles'] as MobileRole[] | undefined;
  return roles?.includes(session.role()!) ? true : router.createUrlTree(['/access-denied']);
};

/** Evita volver a páginas privadas o públicas dentro de una sesión vencida hasta cerrarla o entrar de nuevo. */
export const mobileSessionStateGuard: CanActivateFn = () => {
  const session = inject(MobileSessionService);
  return session.state() === 'expired' ? inject(Router).createUrlTree(['/session-expired']) : true;
};
