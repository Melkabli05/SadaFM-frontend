import type { AuthService } from '@auth0/auth0-angular';
import { firstValueFrom, from, map, type Observable, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { AppEnvironment } from '../../../environments/app-environment';
import { AUTH0_API_SCOPES } from './auth.constants';

export interface AuthHeaderSet {
  readonly Authorization: string;
  readonly DPoP: string;
}

interface DpopRequest {
  readonly method: string;
  readonly url: string;
}

/** Resolve the URL that the upstream service receives, not the local dev proxy URL. */
export function resolveDpopRequestUrl(
  url: string,
  config: Pick<
    AppEnvironment,
    'production' | 'userServiceOrigin' | 'voiceServiceOrigin'
  > = environment,
  pageOrigin = typeof window === 'undefined' ? 'http://localhost' : window.location.origin,
): string {
  const parsed = new URL(url, pageOrigin);
  if (config.production || parsed.origin !== pageOrigin || !parsed.pathname.startsWith('/api/')) {
    return parsed.toString();
  }

  const isInternalNotification = /^\/api\/v1\/notifications\/internal(?:\/|$)/.test(
    parsed.pathname,
  );
  const isUserService =
    /^\/api\/v1\/(conversations|message-requests|dm)(?:\/|$)/.test(parsed.pathname) ||
    /^\/api\/v1\/users(?:\/|$)/.test(parsed.pathname) ||
    (/^\/api\/v1\/notifications(?:\/|$)/.test(parsed.pathname) && !isInternalNotification);
  const upstreamOrigin = isUserService ? config.userServiceOrigin : config.voiceServiceOrigin;
  return new URL(`${parsed.pathname}${parsed.search}`, upstreamOrigin).toString();
}

/** True when the JWT payload carries a `cnf.jkt` confirmation (DPoP-bound). */
function hasCnfJkt(accessToken: string): boolean {
  try {
    const payload = accessToken.split('.')[1];
    if (!payload) return false;
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    const claims = JSON.parse(json) as { cnf?: { jkt?: unknown } };
    return typeof claims.cnf?.jkt === 'string' && claims.cnf.jkt.length > 0;
  } catch {
    return false;
  }
}

/**
 * Acquires a DPoP-bound API token and creates a new proof for this request.
 * A cached pre-DPoP token is refreshed once and is never sent to the API.
 */
export function buildAuthHeaders$(
  auth: AuthService,
  forceRefresh = false,
  request: DpopRequest,
): Observable<AuthHeaderSet> {
  const getToken = (refresh: boolean) =>
    auth.getAccessTokenSilently({
      ...(refresh ? { cacheMode: 'off' as const } : {}),
      authorizationParams: {
        audience: environment.auth0.audience,
        scope: AUTH0_API_SCOPES,
      },
      detailedResponse: true,
    });

  const makeHeaders = (
    tokenResponse:
      | {
          readonly access_token?: string;
          readonly token_type?: string;
        }
      | undefined,
  ): Observable<AuthHeaderSet> => {
    const accessToken = tokenResponse?.access_token ?? '';
    const isBound = tokenResponse?.token_type?.toLowerCase() === 'dpop' || hasCnfJkt(accessToken);
    if (!accessToken || !isBound) {
      return throwError(
        () => new Error('Auth0 did not provide a DPoP-bound API token. Sign in again and retry.'),
      );
    }

    return from(
      firstValueFrom(
        auth.generateDpopProof({
          accessToken,
          method: request.method,
          url: resolveDpopRequestUrl(request.url),
        }),
      ),
    ).pipe(map((proof): AuthHeaderSet => ({ Authorization: `DPoP ${accessToken}`, DPoP: proof })));
  };

  return getToken(forceRefresh).pipe(
    switchMap((tokenResponse) => {
      const accessToken = tokenResponse?.access_token ?? '';
      const isBound = tokenResponse?.token_type?.toLowerCase() === 'dpop' || hasCnfJkt(accessToken);
      if (accessToken && isBound) return makeHeaders(tokenResponse);
      if (forceRefresh) return makeHeaders(tokenResponse);
      return getToken(true).pipe(
        switchMap((freshTokenResponse) => makeHeaders(freshTokenResponse)),
      );
    }),
  );
}
