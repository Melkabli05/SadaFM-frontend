import { inject, Service, signal } from '@angular/core';
import type { Observable } from 'rxjs';
import { finalize, take } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '@auth0/auth0-angular';
import { closeNativeAuthBrowser } from './platform';
import { hasNativeAuthResponse, isNativeAuthCallbackUri } from './native.constants';

export interface NativeAuthCallbackClient {
  handleRedirectCallback(url: string): Observable<unknown>;
}

export function processNativeAuthCallback(
  rawUrl: string,
  domain: string,
  auth: NativeAuthCallbackClient,
  closeBrowser: () => Promise<void> = closeNativeAuthBrowser,
): boolean {
  if (!isNativeAuthCallbackUri(rawUrl, domain)) return false;

  if (!hasNativeAuthResponse(rawUrl)) {
    void closeBrowser().catch(() => undefined);
    return true;
  }

  auth
    .handleRedirectCallback(rawUrl)
    .pipe(
      take(1),
      finalize(() => void closeBrowser().catch(() => undefined)),
    )
    .subscribe({ error: () => undefined });
  return true;
}

@Service()
export class NativeAuthCallbackHandler {
  private readonly auth = inject(AuthService);
  private readonly lastHandledUrl = signal<string | null>(null);

  handle(url: string): void {
    if (this.lastHandledUrl() === url) return;
    if (processNativeAuthCallback(url, environment.auth0.domain, this.auth)) {
      this.lastHandledUrl.set(url);
    }
  }
}
