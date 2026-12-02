import type { AuthService } from '@auth0/auth0-angular';
import { map, type Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface AuthHeaderSet {
  readonly Authorization: string;
}

/** Acquires the Auth0 Bearer access token for the target request. */
export function buildAuthHeaders$(
  auth: AuthService,
  forceRefresh = false,
): Observable<AuthHeaderSet> {
  return auth
    .getAccessTokenSilently({
      ...(forceRefresh ? { cacheMode: 'off' } : {}),
      authorizationParams: { audience: environment.auth0.audience },
    })
    .pipe(
      map((token) => ({
        Authorization: token ? `Bearer ${token}` : '',
      })),
    );
}
