import { isPlatformBrowser } from '@angular/common';
import { computed, inject, PLATFORM_ID, Service } from '@angular/core';
import { IdentityStore } from '../auth/identity';
import { environment } from '../../../environments/environment';

@Service()
export class ChatsAvailability {
  private readonly identity = inject(IdentityStore);
  readonly configured =
    isPlatformBrowser(inject(PLATFORM_ID)) && environment.messagingEnabled === true;
  // The protected route is navigable before the application user ID has loaded.
  readonly canNavigate = computed(() => this.configured && this.identity.isAuthenticated());
  readonly accountId = computed(() => (this.canNavigate() ? this.identity.userId() : null));
  readonly available = computed(() => this.accountId() !== null);
}
