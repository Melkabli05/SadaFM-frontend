import type { AuthService } from '@auth0/auth0-angular';
import { map, type Observable, of, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface AuthHeaderSet {
  readonly Authorization: string;
  readonly DPoP?: string;
}

const USER_SERVICE_PATH_RE = /\/v1\/(?:users|notifications)(?:\/|$)/;

/** Returns true for endpoints backed by `user-service`, which enforces RFC 9449 DPoP proofs. */
export function isDpopProtectedUrl(url: string): boolean {
  const withoutQuery = url.split('?')[0] ?? url;
  if (USER_SERVICE_PATH_RE.test(withoutQuery)) {
    return true;
  }
  const streamBase = environment.notificationsStreamUrl.split('?')[0] ?? '';
  return streamBase.length > 0 && withoutQuery === streamBase;
}

/** Resolves an absolute RFC 9449 {@code htu} URL (scheme + host + path, without query or fragment). */
export function resolveDpopHtu(url: string, fallbackOrigin?: string): string {
  const origin =
    fallbackOrigin ?? (typeof window !== 'undefined' ? window.location.origin : 'http://localhost');
  const parsed = new URL(url, origin);
  return `${parsed.origin}${parsed.pathname}`;
}

/** Acquires the Auth0 access token and builds either DPoP headers or Bearer header for the target request. */
export function buildAuthHeaders$(
  auth: AuthService,
  url: string,
  method: string,
  requireDpop: boolean,
  forceRefresh = false,
): Observable<AuthHeaderSet> {
  return auth
    .getAccessTokenSilently({
      ...(forceRefresh ? { cacheMode: 'off' } : {}),
      authorizationParams: { audience: environment.auth0.audience },
    })
    .pipe(
      switchMap((token) => {
        if (!token) {
          return of({ Authorization: '' });
        }
        if (requireDpop && typeof auth.generateDpopProof === 'function') {
          return auth
            .generateDpopProof({
              url: resolveDpopHtu(url),
              method: method.toUpperCase(),
              accessToken: token,
            })
            .pipe(
              map((proof) => ({
                Authorization: `DPoP ${token}`,
                DPoP: proof,
              })),
            );
        }
        return of({ Authorization: `Bearer ${token}` });
      }),
    );
}
