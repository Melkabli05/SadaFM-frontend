import { isPlatformBrowser } from '@angular/common';
import {
  HttpErrorResponse,
  HttpEvent,
  HttpHandlerFn,
  HttpInterceptorFn,
  HttpRequest,
  HttpResponse,
} from '@angular/common/http';
import { inject, PLATFORM_ID } from '@angular/core';
import { AuthService, UseDpopNonceError } from '@auth0/auth0-angular';
import {
  catchError,
  firstValueFrom,
  from,
  Observable,
  switchMap,
  take,
  tap,
  throwError,
} from 'rxjs';
import { environment } from '../../../environments/environment';
import { API_BASE_URL } from '../http/api-base-url.token';
import { SessionExpiryHandler } from '../http/session-expiry';

const PUBLIC_AVATAR_PATH_RE = /\/v1\/users\/[^/]+\/avatar\/[^/]+$/;

/**
 * Nonce-storage id for the SadaFM API. The Auth0 SDK keeps one DPoP nonce per
 * id, so the API gets its own slot (distinct from the nonce the SDK uses for
 * Auth0's own token endpoint).
 */
export const DPOP_NONCE_ID = 'sadafm-api';

/** Response header carrying a fresh DPoP nonce (RFC 9449, Section 4.3). */
const DPOP_NONCE_HEADER = 'DPoP-Nonce';

/**
 * Attaches the Auth0 access token strictly to same-origin SadaFM `/api/*`
 * requests (never leaking tokens to third-party origins) and skips public avatar
 * image GET requests and server-side rendering.
 *
 * When the token is DPoP-bound (`token_type: 'DPoP'`, enabled via
 * `useDpop: true`), every request also carries a fresh per-request DPoP proof
 * JWT in the `DPoP` header and uses the `DPoP` authorization scheme
 * (RFC 9449). Bearer tokens keep the previous `Authorization: Bearer ...`
 * behaviour as a fallback until the backends enforce DPoP.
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
      return sendWithAuth(req, auth, sessionExpiry, next, false);
    }),
  );
};

/** Absolute URL of the request — the `htu` claim of a DPoP proof must be the public URL. */
function toAbsoluteUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) {
    return url;
  }
  return `${window.location.origin}${url.startsWith('/') ? url : `/${url}`}`;
}

/**
 * Fetches the access token (verbose response, so we know whether it is
 * DPoP-bound) and returns the request with the matching auth headers:
 * `Authorization: DPoP <token>` + `DPoP: <proof>` for DPoP tokens,
 * `Authorization: Bearer <token>` otherwise.
 */
async function buildAuthenticatedRequest(
  req: HttpRequest<unknown>,
  auth: AuthService,
): Promise<HttpRequest<unknown>> {
  const tokenResponse = await firstValueFrom(
    auth.getAccessTokenSilently({
      authorizationParams: { audience: environment.auth0.audience },
      detailedResponse: true,
    }),
  );
  const accessToken = tokenResponse?.access_token;
  if (!tokenResponse || !accessToken) {
    return req;
  }

  if (tokenResponse.token_type?.toLowerCase() !== 'dpop') {
    return req.clone({
      setHeaders: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
  }

  const nonce = await firstValueFrom(auth.getDpopNonce(DPOP_NONCE_ID));
  const proof = await firstValueFrom(
    auth.generateDpopProof({
      accessToken,
      method: req.method,
      nonce,
      url: toAbsoluteUrl(req.url),
    }),
  );
  return req.clone({
    setHeaders: {
      Authorization: `DPoP ${accessToken}`,
      DPoP: proof,
    },
  });
}

/**
 * Fresh nonce carried by a failed request, if any:
 * - `UseDpopNonceError` (thrown by the SDK when its own nonce retry is
 *   exhausted) exposes it as `newDpopNonce`;
 * - a resource server rejects a stale proof with HTTP 400/401
 *   `{ "error": "use_dpop_nonce" }` plus a `DPoP-Nonce` response header
 *   (RFC 9449, Section 4.3).
 */
function nonceFromError(error: unknown): string | null {
  if (error instanceof UseDpopNonceError) {
    return error.newDpopNonce ?? null;
  }
  if (error instanceof HttpErrorResponse) {
    const body = error.error as { error?: unknown } | null;
    if (
      (error.status === 400 || error.status === 401) &&
      !!body &&
      typeof body === 'object' &&
      body.error === 'use_dpop_nonce'
    ) {
      return error.headers.get(DPOP_NONCE_HEADER);
    }
  }
  return null;
}

/** Stores a fresh nonce the server sent back, without failing the request if it errors. */
function storeDpopNonce(nonce: string | null, auth: AuthService): void {
  if (nonce) {
    void firstValueFrom(auth.setDpopNonce(nonce, DPOP_NONCE_ID)).catch(() => undefined);
  }
}

/** Stores the fresh nonce, then runs the single retry. */
function retryWithNonce(
  nonce: string,
  auth: AuthService,
  retry: () => Observable<HttpEvent<unknown>>,
): Observable<HttpEvent<unknown>> {
  return from(firstValueFrom(auth.setDpopNonce(nonce, DPOP_NONCE_ID))).pipe(
    switchMap(() => retry()),
  );
}

/**
 * Sends the request with auth headers, retrying exactly once when the server
 * rejects the DPoP proof for a stale nonce: the fresh nonce is stored first so
 * the retry's proof is generated with it. Any other failure keeps the previous
 * behaviour (401 triggers session expiry, everything else propagates).
 */
function sendWithAuth(
  req: HttpRequest<unknown>,
  auth: AuthService,
  sessionExpiry: SessionExpiryHandler,
  next: HttpHandlerFn,
  retried: boolean,
): Observable<HttpEvent<unknown>> {
  return from(buildAuthenticatedRequest(req, auth)).pipe(
    switchMap((authedReq) =>
      next(authedReq).pipe(
        tap((event) => {
          if (event instanceof HttpResponse) {
            storeDpopNonce(event.headers.get(DPOP_NONCE_HEADER), auth);
          }
        }),
        catchError((error: unknown) => {
          if (!retried) {
            const nonce = nonceFromError(error);
            if (nonce) {
              return retryWithNonce(nonce, auth, () =>
                sendWithAuth(req, auth, sessionExpiry, next, true),
              );
            }
          }
          if (error instanceof HttpErrorResponse && error.status === 401) {
            sessionExpiry.handle();
          }
          return throwError(() => error);
        }),
      ),
    ),
    catchError((error: unknown) => {
      // Token acquisition / proof generation failed (e.g. UseDpopNonceError
      // from the SDK): same single retry with the fresh nonce, if it has one.
      if (!retried) {
        const nonce = nonceFromError(error);
        if (nonce) {
          return retryWithNonce(nonce, auth, () =>
            sendWithAuth(req, auth, sessionExpiry, next, true),
          );
        }
      }
      return throwError(() => error);
    }),
  );
}
