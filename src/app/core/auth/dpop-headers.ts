import type { AuthService } from '@auth0/auth0-angular';
import { firstValueFrom, from, map, type Observable, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { isDpopFlagEnabled } from './dpop-flag';

export interface AuthHeaderSet {
  readonly Authorization: string;
  readonly DPoP?: string;
}

/** Absolute URL for the proof `htu` claim: the public URL the browser calls. */
function toAbsoluteUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  return `${window.location.origin}${url.startsWith('/') ? url : `/${url}`}`;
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
 * Acquires the access token; when Auth0 issued it DPoP-bound and the caller
 * names the request, also mints the per-request proof (RFC 9449). Bound is
 * detected by `token_type: 'DPoP'` OR a `cnf.jkt` claim in the token itself,
 * so a bound token is never sent as plain Bearer (which backends reject and
 * which previously surfaced as a sign-in logout). Plain Bearer tokens keep
 * the previous behaviour, so old sessions survive rollout.
 */
export function buildAuthHeaders$(
  auth: AuthService,
  forceRefresh = false,
  request?: { readonly method: string; readonly url: string },
): Observable<AuthHeaderSet> {
  return auth
    .getAccessTokenSilently({
      ...(forceRefresh ? { cacheMode: 'off' as const } : {}),
      authorizationParams: { audience: environment.auth0.audience },
      detailedResponse: true,
    })
    .pipe(
      switchMap((tokenResponse) => {
        const accessToken = tokenResponse?.access_token ?? '';
        const cnf = hasCnfJkt(accessToken);
        const bound = tokenResponse?.token_type?.toLowerCase() === 'dpop' || cnf;
        if (isDpopFlagEnabled()) {
          console.info('[dpop] token', {
            token_type: tokenResponse?.token_type ?? null,
            cnf,
            htu: request ? toAbsoluteUrl(request.url) : null,
          });
        }
        if (!bound) {
          return from(Promise.resolve<AuthHeaderSet>({ Authorization: `Bearer ${accessToken}` }));
        }
        if (!request) {
          // Bound token without a named request: DPoP scheme, no proof.
          // Never downgrade to Bearer.
          return from(Promise.resolve<AuthHeaderSet>({ Authorization: `DPoP ${accessToken}` }));
        }
        return from(
          firstValueFrom(
            auth.generateDpopProof({
              accessToken,
              method: request.method,
              url: toAbsoluteUrl(request.url),
            }),
          ),
        ).pipe(
          map((proof): AuthHeaderSet => ({ Authorization: `DPoP ${accessToken}`, DPoP: proof })),
        );
      }),
    );
}
