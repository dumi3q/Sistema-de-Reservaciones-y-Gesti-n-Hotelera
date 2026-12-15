import { inject } from '@angular/core';
import type { CanActivateFn } from '@angular/router';
import { Router } from '@angular/router';

import { AuthSessionService } from './auth-session.service';

/** Impide entrar en datos personales sin recuperar una sesiÃ³n vÃ¡lida del servidor. */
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

/** Adapta la navegaciÃ³n administrativa a los permisos que tambiÃ©n exige la API. */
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

/** Recupera la sesión antes de abrir la zona pública y devuelve al personal a su trabajo. */
export const guestAreaGuard: CanActivateFn = async () => {
  const auth = inject(AuthSessionService);
  const router = inject(Router);
  await auth.restore();
  return auth.staff() ? router.parseUrl(auth.home()) : true;
};
