import { isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject, PLATFORM_ID } from '@angular/core';
import { AuthService } from '@auth0/auth0-angular';
import { catchError, type Observable, switchMap, take, throwError } from 'rxjs';
import type { HttpEvent } from '@angular/common/http';
import { API_BASE_URL } from '../http/api-base-url.token';
import { SessionExpiryHandler } from '../http/session-expiry';
import { buildAuthHeaders$ } from './dpop-headers';
import { isDpopFlagEnabled } from './dpop-flag';

const PUBLIC_AVATAR_PATH_RE = /\/v1\/users\/[^/]+\/avatar\/[^/]+$/;

/**
 * Attaches the Auth0 Bearer access token strictly to SadaFM `/api/*` requests and skips
 * public avatar image GET requests and server-side rendering.
 */
export const authBearerInterceptor: HttpInterceptorFn = (req, next) => {
  const platformId = inject(PLATFORM_ID);
  if (!isPlatformBrowser(platformId)) {
    return next(req);
  }

  const apiBase = inject(API_BASE_URL);
  const isApiRequest =
    req.url.startsWith(`${apiBase}/`) || req.url === apiBase || req.url.startsWith('/api/');

  if (!isApiRequest || (req.method === 'GET' && PUBLIC_AVATAR_PATH_RE.test(req.url))) {
    return next(req);
  }

  const auth = inject(AuthService, { optional: true });
  if (!auth) {
    return next(req);
  }

  const sessionExpiry = inject(SessionExpiryHandler);

  return auth.isAuthenticated$.pipe(
    take(1),
    switchMap((authenticated) => {
      if (!authenticated) {
        return next(req);
      }
      const attempt = (retried: boolean): Observable<HttpEvent<unknown>> =>
        buildAuthHeaders$(auth, retried, { method: req.method, url: req.url }).pipe(
          switchMap((headers) => {
            const setHeaders: Record<string, string> = {};
            if (headers.Authorization) {
              setHeaders['Authorization'] = headers.Authorization;
            }
            if (headers.DPoP) {
              setHeaders['DPoP'] = headers.DPoP;
            }
            return next(req.clone({ setHeaders })).pipe(
              catchError((error: unknown) => {
                if (error instanceof HttpErrorResponse && error.status === 401) {
                  if (isDpopFlagEnabled() && req.url.includes('/users/me')) {
                    console.info('[dpop] /users/me status', { status: 401, retried });
                  }
                  if (!retried) {
                    // One retry with a fresh token (cacheMode 'off') and a
                    // fresh proof before treating this as session expiry:
                    // a stale/bound first token must not log the user out.
                    return attempt(true);
                  }
                  sessionExpiry.handle();
                }
                return throwError(() => error);
              }),
            );
          }),
        );
      return attempt(false);
    }),
  );
};
