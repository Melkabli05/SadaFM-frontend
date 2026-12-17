import {
  computed,
  debounced,
  effect,
  inject,
  Injectable,
  linkedSignal,
  signal,
} from '@angular/core';
import type { UserSummaryResponse } from '../../../core/auth/auth.models';
import { IdentityStore } from '../../../core/auth/identity';
import { UsersApi } from '../../../core/auth/users-api';
import { SocialRelationshipStore } from '../../../core/auth/social-relationship.store';
import { sanitizeUserText } from '../../../shared/utils/form-validators';
import {
  PEOPLE_MIN_SEARCH_LENGTH,
  PEOPLE_SEARCH_DEBOUNCE_MS,
} from '../../people/constants/people.constants';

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

/** Account-scoped picker reads. The page owns showing the overlay and handling selection. */
export function createRecipientSearch() {
  const identity = inject(IdentityStore);
  const relationships = inject(SocialRelationshipStore);
  const suggestions = inject(ChatRecipientSuggestions);
  const scope = signal<{ account: string; recent: readonly PickerRecipient[] } | null>(null);
  const sameAccount = computed(() => {
    const account = scope()?.account;
    return !!account && identity.userId() === account && identity.isAuthenticated();
  });
  const query = linkedSignal({ source: scope, computation: () => '' });
  const term = computed(() => sanitizeUserText(query()));
  const canSearch = computed(() => term().length >= PEOPLE_MIN_SEARCH_LENGTH);
  const debouncedTerm = debounced(term, PEOPLE_SEARCH_DEBOUNCE_MS);
  const queryToRequest = computed(() =>
    sameAccount() && canSearch() && term() === debouncedTerm.value() ? term() : undefined,
  );
  const search = inject(UsersApi).searchResource(queryToRequest);

  const visible = (results: readonly PickerRecipient[], excluded: readonly string[] = []) => {
    const seen = new Set(excluded);
    const account = scope()?.account;
    return results.filter(({ id }) => {
      if (!id || id === account || seen.has(id) || relationships.isBlocked(id)) return false;
      seen.add(id);
      return true;
    });
  };
  const recent = computed(() => (sameAccount() ? visible(scope()?.recent ?? []).slice(0, 6) : []));
  const followed = computed(() =>
    sameAccount()
      ? visible(
          suggestions.people(),
          recent().map(({ id }) => id),
        ).slice(0, RECIPIENT_FOLLOWING_LIMIT)
      : [],
  );
  return {
    sameAccount,
    query,
    term,
    canSearch,
    recent,
    followed,
    loadingSuggestions: suggestions.loading,
    suggestionsFailed: computed(() => !!suggestions.error()),
    loading: computed(
      () => sameAccount() && canSearch() && (!queryToRequest() || search.isLoading()),
    ),
    failed: computed(() => !!queryToRequest() && !!search.error()),
    recipients: computed(() =>
      queryToRequest() && search.hasValue() ? visible(search.value()) : [],
    ),
    open(account: string, items: readonly PickerRecipient[]): void {
      scope.set({ account, recent: items });
      if (sameAccount()) suggestions.open(account);
    },
    close: () => scope.set(null),
    retrySearch: () => search.reload(),
    retrySuggestions: () => suggestions.refresh(),
    canSelect: ({ id }: PickerRecipient) =>
      sameAccount() && !!id && id !== scope()?.account && !relationships.isBlocked(id),
  };
}
