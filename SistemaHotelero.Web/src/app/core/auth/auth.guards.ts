import { inject } from '@angular/core';
import type { CanActivateFn } from '@angular/router';
import { Router } from '@angular/router';

import { AuthSessionService } from './auth-session.service';

/** Impide entrar en datos personales sin recuperar una sesión válida del servidor. */
export const sessionGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthSessionService),
    router = inject(Router);
  await auth.restore();
  return (
    auth.authenticated() ||
    router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } })
  );
};

/** El panel de trabajo requiere permisos reales; la API vuelve a verificarlos. */
export const staffGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthSessionService),
    router = inject(Router);
  await auth.restore();
  if (!auth.authenticated())
    return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
  return auth.staff() || router.createUrlTree(['/acceso-denegado']);
};

/** Adapta la navegación administrativa a los permisos que también exige la API. */
export const permissionGuard: CanActivateFn = async (route, state) => {
  const auth = inject(AuthSessionService),
    router = inject(Router);
  await auth.restore();
  if (!auth.authenticated())
    return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
  const permissions = route.data['permissions'] as string[] | undefined;
  return (
    ((!route.data['administratorOnly'] || auth.administrator()) &&
      permissions?.every((permission) => auth.can(permission)) !== false) ||
    router.createUrlTree(['/acceso-denegado'])
  );
};
