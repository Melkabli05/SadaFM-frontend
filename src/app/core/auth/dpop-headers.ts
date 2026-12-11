import type { AuthService } from '@auth0/auth0-angular';
import { firstValueFrom, from, map, type Observable, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface AuthHeaderSet {
  readonly Authorization: string;
  readonly DPoP?: string;
}

/** Absolute URL for the proof `htu` claim: the public URL the browser calls. */
function toAbsoluteUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  return `${window.location.origin}${url.startsWith('/') ? url : `/${url}`}`;
}

/**
 * Acquires the access token; when Auth0 issued it DPoP-bound
 * (`token_type: 'DPoP'`, via `useDpop: true`) and the caller names the
 * request, also mints the per-request proof (RFC 9449). Plain Bearer
 * tokens keep the previous behaviour, so old sessions survive rollout.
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
        if (!request || tokenResponse?.token_type?.toLowerCase() !== 'dpop') {
          return from(Promise.resolve<AuthHeaderSet>({ Authorization: `Bearer ${accessToken}` }));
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
