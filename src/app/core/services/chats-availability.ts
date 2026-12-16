import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { computed, inject, PLATFORM_ID, Service } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { catchError, map, of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { IdentityStore } from '../auth/identity';
import { API_BASE_URL } from '../http/api-base-url.token';

@Service()
export class ChatsAvailability {
  private readonly identity = inject(IdentityStore);
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_BASE_URL);
  readonly configured =
    isPlatformBrowser(inject(PLATFORM_ID)) && environment.messagingEnabled === true;
  private readonly currentAccount = computed(() =>
    this.configured && this.identity.isAuthenticated()
      ? (this.identity.userId() ?? undefined)
      : undefined,
  );
  private readonly capability = rxResource({
    params: () => this.currentAccount(),
    stream: ({ params }) =>
      this.http
        .get<{ readonly eligible: boolean; readonly readSnapshots?: boolean }>(`${this.api}/v1/conversations/privacy`, {
          transferCache: false,
        })
        .pipe(
          map((privacy) => ({ account: params, allowed: privacy?.eligible === true, readSnapshots: privacy?.readSnapshots === true })),
          catchError(() => of({ account: params, allowed: false, readSnapshots: false })),
        ),
  });
  readonly checking = this.capability.isLoading;
  readonly accountId = computed(() => {
    const current = this.currentAccount();
    const capability = this.capability.value();
    return current && capability?.account === current && capability.allowed ? current : null;
  });
  readonly available = computed(() => this.accountId() !== null);
  readonly readSnapshots = computed(() => this.available() && this.capability.value()?.readSnapshots === true);

  retry(): void {
    this.capability.reload();
  }
}
