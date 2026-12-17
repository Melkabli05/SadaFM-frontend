import { computed, inject, Injectable, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { IdentityStore } from '../../../core/auth/identity';
import { UsersApi } from '../../../core/auth/users-api';

const FRESH_FOR_MS = 20_000;
export const RECIPIENT_FOLLOWING_LIMIT = 12;

/** Keep one small list and one in-flight read per signed-in account, independent of the dialog. */
@Injectable({ providedIn: 'root' })
export class ChatRecipientSuggestions {
  private readonly identity = inject(IdentityStore);
  private readonly users = inject(UsersApi);
  private readonly requestedAccount = signal<string | undefined>(undefined);
  private readonly account = computed(() => {
    const account = this.identity.userId();
    return this.identity.isAuthenticated() && account === this.requestedAccount()
      ? (account ?? undefined)
      : undefined;
  });
  private readonly snapshot = rxResource({
    params: this.account,
    stream: ({ params: account }) =>
      this.users.followingPage(account, RECIPIENT_FOLLOWING_LIMIT).pipe(
        map((result) => ({
          account,
          checkedAt: Date.now(),
          people: Array.isArray(result)
            ? result
            : [...result.content].sort(
                (first, second) => Number(second.followsMe) - Number(first.followsMe),
              ),
        })),
      ),
  });

  readonly people = computed(() => {
    const value = this.snapshot.hasValue() ? this.snapshot.value() : undefined;
    return value?.account === this.account() ? (value?.people ?? []) : [];
  });
  readonly loading = this.snapshot.isLoading;
  readonly error = this.snapshot.error;

  open(account: string): void {
    if (this.requestedAccount() !== account) {
      this.requestedAccount.set(account);
      return;
    }
    const current = this.snapshot.hasValue() ? this.snapshot.value() : undefined;
    if (!current || Date.now() - current.checkedAt >= FRESH_FOR_MS) this.refresh();
  }

  refresh(): void {
    if (this.account() && !this.loading()) this.snapshot.reload();
  }
}
