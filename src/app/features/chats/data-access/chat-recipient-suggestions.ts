import { computed, effect, inject, Injectable, signal } from '@angular/core';
import type { UserSummaryResponse } from '../../../core/auth/auth.models';
import { IdentityStore } from '../../../core/auth/identity';
import { UsersApi } from '../../../core/auth/users-api';

export type ChatsRecipient = Pick<UserSummaryResponse, 'id' | 'displayName' | 'avatarUrl'>;
export type PickerRecipient = ChatsRecipient & { readonly username?: string | null };

const FRESH_FOR_MS = 20_000;
export const RECIPIENT_FOLLOWING_LIMIT = 12;

/** Keep one small list and one in-flight read per signed-in account, independent of the dialog. */
@Injectable({ providedIn: 'root' })
export class ChatRecipientSuggestions {
  private readonly identity = inject(IdentityStore);
  private readonly requestedAccount = signal<string | undefined>(undefined);
  private readonly account = computed(() => {
    const account = this.identity.userId();
    return this.identity.isAuthenticated() && account === this.requestedAccount()
      ? (account ?? undefined)
      : undefined;
  });
  private readonly snapshot = inject(UsersApi).connectionsResource(() => {
    const userId = this.account();
    return userId
      ? { userId, list: 'following', page: 0, size: RECIPIENT_FOLLOWING_LIMIT }
      : undefined;
  });
  private checkedAt = 0;

  readonly people = computed(() => {
    if (!this.account() || !this.snapshot.hasValue()) return [];
    const result = this.snapshot.value();
    return Array.isArray(result)
      ? result
      : [...result.content].sort(
          (first, second) => Number(second.followsMe) - Number(first.followsMe),
        );
  });
  readonly loading = this.snapshot.isLoading;
  readonly error = this.snapshot.error;

  constructor() {
    effect(() => {
      if (this.snapshot.status() === 'resolved') {
        this.snapshot.value();
        this.checkedAt = Date.now();
      }
    });
  }

  open(account: string): void {
    if (this.requestedAccount() !== account) {
      this.requestedAccount.set(account);
    } else if (!this.snapshot.hasValue() || Date.now() - this.checkedAt >= FRESH_FOR_MS) {
      this.refresh();
    }
  }

  refresh(): void {
    if (this.account() && !this.loading()) this.snapshot.reload();
  }
}
