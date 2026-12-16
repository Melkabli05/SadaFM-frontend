import { isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject, PLATFORM_ID } from '@angular/core';
import { AuthService } from '@auth0/auth0-angular';
import { catchError, defer, type Observable, switchMap, take, throwError } from 'rxjs';
import type { HttpEvent } from '@angular/common/http';
import { API_BASE_URL } from '../http/api-base-url.token';
import { SessionExpiryHandler } from '../http/session-expiry';
import { PRIVATE_MESSAGING_API } from '../http/private-messaging-path';
import { buildAuthHeaders$ } from './dpop-headers';

const PUBLIC_AVATAR_PATH_RE = /\/v1\/users\/[^/]+\/avatar\/[^/]+$/;

/**
 * Attaches a fresh DPoP proof and bound Auth0 token to SadaFM API requests.
 * Public avatar image GET requests and server-side rendering stay anonymous.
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
  const privateMessaging = PRIVATE_MESSAGING_API.test(req.url);
  const socketTicket = req.method === 'POST' && /\/conversations\/socket-ticket(?:\?|$)/.test(req.url);
  // Private API traffic must go straight to the network; keep PWA asset caching intact.
  const request = privateMessaging ? req.clone({
    setHeaders: { 'ngsw-bypass': 'true' }, transferCache: false, cache: 'no-store',
  }) : req;

  return auth.isAuthenticated$.pipe(
    take(1),
    switchMap((authenticated) => {
      if (!authenticated) {
        return next(request);
      }
      const attempt = (stage: 0 | 1 | 2): Observable<HttpEvent<unknown>> =>
        defer(() => buildAuthHeaders$(auth, stage === 2, { method: request.method, url: request.url })).pipe(
          switchMap((headers) => {
            const setHeaders: Record<string, string> = {};
            if (headers.Authorization) {
              setHeaders['Authorization'] = headers.Authorization;
            }
            if (headers.DPoP) {
              setHeaders['DPoP'] = headers.DPoP;
            }
            return next(request.clone({ setHeaders })).pipe(
              catchError((error: unknown) => {
                if (error instanceof HttpErrorResponse && error.status === 401) {
                  // A rejected proof does not necessarily mean the access token expired.
                  // For the single-use ticket endpoint, try a fresh proof before refreshing Auth0.
                  if (stage === 0 && socketTicket) return attempt(1);
                  if (stage !== 2) return attempt(2);
                  sessionExpiry.handle();
                }
                return throwError(() => error);
              }),
            );
          }),
        );
      return attempt(0);
    }),
  );
};
