import type { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, switchMap, throwError } from 'rxjs';

import { apiTransportHeaders } from '../../../../../ContratosFrontend/api-transport';
import { apiFailure } from '../../../../../ContratosFrontend/api-error';
import { AuthSessionService } from '../auth/auth-session.service';
import { API_BASE_URL } from './api-config';

/** Adjunta identidad solo a nuestra API y reintenta una vez tras renovar un token vencido. */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthSessionService);
  const base = inject(API_BASE_URL).replace(/\/$/, '');
  const ownApi = request.url === base || request.url.startsWith(base + '/');
  if (!ownApi) return next(request);
  const apiRequest = request.clone({ setHeaders: apiTransportHeaders(base) });
  if (!auth.authenticated()) return next(apiRequest);
  return from(auth.accessToken()).pipe(
    switchMap((token) =>
      next(apiRequest.clone({ setHeaders: { Authorization: 'Bearer ' + token } })),
    ),
    catchError((error) => {
      if (apiFailure(error).status !== 401) return throwError(() => error);
      return from(auth.accessToken(true)).pipe(
        switchMap((token) =>
          next(apiRequest.clone({ setHeaders: { Authorization: 'Bearer ' + token } })),
        ),
      );
    }),
  );
};
