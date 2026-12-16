import { isPlatformBrowser } from '@angular/common';
import { computed, inject, PLATFORM_ID, Service } from '@angular/core';
import { IdentityStore } from '../auth/identity';
import { environment } from '../../../environments/environment';

@Service()
export class ChatsAvailability {
  private readonly identity = inject(IdentityStore);
  readonly configured =
    isPlatformBrowser(inject(PLATFORM_ID)) && environment.messagingEnabled === true;
  readonly accountId = computed(() =>
    this.configured && this.identity.isAuthenticated() ? this.identity.userId() ?? null : null,
  );
  readonly available = computed(() => this.accountId() !== null);
  // Snapshot endpoints are supported by the deployed user service.
  readonly readSnapshots = this.available;
}
