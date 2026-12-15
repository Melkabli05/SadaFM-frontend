import { isPlatformBrowser } from '@angular/common';
import {
  computed,
  debounced,
  effect,
  inject,
  linkedSignal,
  PLATFORM_ID,
  type ResourceStatus,
  Service,
  type Signal,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import type { DiscoveredUserResponse, UserPageResponse } from '../../../core/auth/auth.models';
import { IdentityStore } from '../../../core/auth/identity';
import { SocialRelationshipStore } from '../../../core/auth/social-relationship.store';
import { UsersApi } from '../../../core/auth/users-api';
import { ApiError, errorMessage } from '../../../core/http/http-error.interceptor';
import { GoogleAnalyticsService } from '../../../core/services/google-analytics';
import { overlayUserSummary } from '../../../shared/utils/user-summary.utils';
import {
  PEOPLE_EXPLORE_PAGE_SIZE,
  PEOPLE_MATCHMAKING_PAGE_SIZE,
  PEOPLE_MIN_SEARCH_LENGTH,
  PEOPLE_SEARCH_DEBOUNCE_MS,
} from '../constants/people.constants';

export interface PeopleScrollPosition {
  readonly target: 'main' | 'viewport';
  readonly top: number;
}

export type PeopleView = 'for-you' | 'explore';

/** Query-length band for GA4: the raw term is a person's name, so it is
 *  never sent — only how long it was, in a bounded band. */
function queryLengthBand(length: number): string {
  if (length <= 3) return '1_3';
  if (length <= 6) return '4_6';
  if (length <= 10) return '7_10';
  if (length <= 20) return '11_20';
  return '21_plus';
}

/** Non-reversible in-memory dedupe key, so the raw term is not retained. */
function searchDedupeKey(term: string): string {
  let hash = 5381;
  for (let i = 0; i < term.length; i++) {
    hash = ((hash << 5) + hash + term.charCodeAt(i)) | 0;
  }
  return `${term.length}:${hash}`;
}

/**
 * People feature store: owns matchmaking pagination, debounced search,
 * optimistic follow/block overrides, and directory synchronization.
 */
@Service({ autoProvided: false })
export class PeopleStore {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly usersApi = inject(UsersApi);
  private readonly identity = inject(IdentityStore);
  private readonly relationships = inject(SocialRelationshipStore);
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly analytics = inject(GoogleAnalyticsService);

  private lastReportedSearchKey = '';

  private readonly queryParamMap = this.route
    ? toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap })
    : null;

  private readonly spokenLanguageFilterState = linkedSignal(
    () => this.queryParamMap?.().get('speaks') ?? '',
  );
  private readonly learningLanguageFilterState = linkedSignal(
    () => this.queryParamMap?.().get('learns') ?? '',
  );
  readonly spokenLanguageFilter = this.spokenLanguageFilterState.asReadonly();
  readonly learningLanguageFilter = this.learningLanguageFilterState.asReadonly();
  readonly hasLanguageFilters = computed(() =>
    Boolean(this.spokenLanguageFilter() || this.learningLanguageFilter()),
  );
  private readonly viewState = linkedSignal<PeopleView>(() => {
    const params = this.queryParamMap?.();
    return params?.get('view') === 'explore' || Boolean(params?.get('q')) ? 'explore' : 'for-you';
  });
  readonly view = this.viewState.asReadonly();
  private readonly matchmakingStarted = signal(this.view() === 'for-you');
  private readonly matchmakingCriteria = computed(() =>
    [
      this.identity.isAuthenticated(),
      this.identity.userId() ?? '',
      this.spokenLanguageFilter(),
      this.learningLanguageFilter(),
    ].join('|'),
  );

  private readonly cursor = linkedSignal<
    string,
    { afterCreatedAt: string; afterId: string } | null
  >({
    source: () => this.matchmakingCriteria(),
    computation: () => null,
  });
  private readonly matches = this.usersApi.matchmakingResource(() =>
    isPlatformBrowser(this.platformId) &&
    this.identity.isAuthenticated() &&
    this.matchmakingStarted()
      ? {
          size: String(PEOPLE_MATCHMAKING_PAGE_SIZE),
          ...(this.learningLanguageFilter() ? { nativeLang: this.learningLanguageFilter() } : {}),
          ...(this.spokenLanguageFilter() ? { learningLang: this.spokenLanguageFilter() } : {}),
          ...this.cursor(),
        }
      : undefined,
  );

  private readonly matchUsers = linkedSignal<
    {
      signedIn: boolean;
      view: PeopleView;
      criteria: string;
      cursor: { afterCreatedAt: string; afterId: string } | null;
      page: UserPageResponse | undefined;
    },
    readonly DiscoveredUserResponse[]
  >({
    source: () => ({
      signedIn: this.identity.isAuthenticated(),
      view: this.view(),
      criteria: this.matchmakingCriteria(),
      cursor: this.cursor(),
      page: this.matches.hasValue() ? this.matches.value() : undefined,
    }),
    computation: (
      { signedIn, criteria, cursor, page },
      previous,
    ): readonly DiscoveredUserResponse[] => {
      if (!signedIn) return [];
      if (!page) {
        return previous?.source.criteria === criteria
          ? previous.value
          : cursor
            ? (previous?.value ?? [])
            : [];
      }
      if (previous && page === previous.source.page) return previous.value;
      const previousResults = previous?.source.criteria === criteria ? previous.value : [];
      return cursor ? [...previousResults, ...page.content] : page.content;
    },
  });

  private readonly blockedIds = linkedSignal<boolean, ReadonlySet<string>>({
    source: () => this.identity.isAuthenticated(),
    computation: () => new Set(),
  });
  private readonly pendingIds = signal<ReadonlySet<string>>(new Set());

  private readonly queryState = linkedSignal<string>(() => this.queryParamMap?.().get('q') ?? '');
  readonly query: Signal<string> = this.queryState.asReadonly();
  private readonly normalizedQuery = computed(() => this.query().trim());
  readonly hasQuery = computed(() => this.normalizedQuery().length > 0);
  readonly searching: Signal<boolean> = computed(
    () => this.normalizedQuery().length >= PEOPLE_MIN_SEARCH_LENGTH,
  );

  private readonly debouncedQuery = debounced(
    () => (this.searching() ? this.normalizedQuery() : ''),
    PEOPLE_SEARCH_DEBOUNCE_MS,
  );
  private readonly settledQuery = computed(() =>
    this.debouncedQuery.hasValue() ? this.debouncedQuery.value() : '',
  );

  private readonly search = this.usersApi.searchResource(() => {
    const query = this.normalizedQuery();
    const settled = this.settledQuery();
    return isPlatformBrowser(this.platformId) &&
      this.identity.isAuthenticated() &&
      this.searching() &&
      query === settled
      ? settled
      : undefined;
  });

  // Temporary for testing: Explore shows all users without a search.
  // The backend /explore endpoint already returns general active-user
  // discovery with an optional query; typed search still uses /search.
  // Revert this block (and the explore branches below) later.
  private readonly exploreCriteria = computed(() =>
    [
      this.identity.isAuthenticated(),
      this.identity.userId() ?? '',
      this.spokenLanguageFilter(),
      this.learningLanguageFilter(),
    ].join('|'),
  );
  private readonly exploreCursor = linkedSignal<
    string,
    { afterCreatedAt: string; afterId: string } | null
  >({
    source: () => this.exploreCriteria(),
    computation: () => null,
  });
  private readonly explore = this.usersApi.exploreResource(() =>
    isPlatformBrowser(this.platformId) &&
    this.identity.isAuthenticated() &&
    this.view() === 'explore' &&
    !this.hasQuery()
      ? {
          size: String(PEOPLE_EXPLORE_PAGE_SIZE),
          ...(this.spokenLanguageFilter() ? { spokenLang: this.spokenLanguageFilter() } : {}),
          ...(this.learningLanguageFilter() ? { learningLang: this.learningLanguageFilter() } : {}),
          ...this.exploreCursor(),
        }
      : undefined,
  );
  private readonly exploreUsers = linkedSignal<
    {
      signedIn: boolean;
      criteria: string;
      cursor: { afterCreatedAt: string; afterId: string } | null;
      page: UserPageResponse | undefined;
    },
    readonly DiscoveredUserResponse[]
  >({
    source: () => ({
      signedIn: this.identity.isAuthenticated(),
      criteria: this.exploreCriteria(),
      cursor: this.exploreCursor(),
      page: this.explore.hasValue() ? this.explore.value() : undefined,
    }),
    computation: (
      { signedIn, criteria, cursor, page },
      previous,
    ): readonly DiscoveredUserResponse[] => {
      if (!signedIn) return [];
      if (!page) {
        return previous?.source.criteria === criteria
          ? previous.value
          : cursor
            ? (previous?.value ?? [])
            : [];
      }
      if (previous && page === previous.source.page) return previous.value;
      const previousResults = previous?.source.criteria === criteria ? previous.value : [];
      return cursor ? [...previousResults, ...page.content] : page.content;
    },
  });

  readonly status: Signal<ResourceStatus> = computed((): ResourceStatus => {
    if (this.hasQuery()) {
      if (!this.searching()) return 'local';
      return this.normalizedQuery() !== this.settledQuery() ? 'loading' : this.search.status();
    }
    if (this.view() === 'explore') return this.explore.status();
    return this.matches.status();
  });
  readonly loading: Signal<boolean> = computed(
    (): boolean => this.status() === 'loading' || this.status() === 'reloading',
  );
  readonly error: Signal<string | null> = computed((): string | null => {
    const err = this.hasQuery()
      ? this.searching()
        ? this.search.error()
        : null
      : this.view() === 'for-you'
        ? this.matches.error()
        : this.explore.error();
    return err
      ? errorMessage(err, this.searching() ? "Couldn't search right now." : "Couldn't load people.")
      : null;
  });
  readonly needsLearningLanguage: Signal<boolean> = computed((): boolean => {
    if (this.hasQuery() || this.view() !== 'for-you') return false;
    const err = this.matches.error();
    return err instanceof ApiError && err.type === 'urn:SadaFM:user:problem:no-learning-language';
  });
  readonly hasMore: Signal<boolean> = computed(
    (): boolean =>
      !this.hasQuery() &&
      (this.view() === 'for-you'
        ? this.matches.hasValue() && this.matches.value().hasNext
        : this.explore.hasValue() && this.explore.value().hasNext),
  );
  readonly busyIds: Signal<ReadonlySet<string>> = computed(
    () => new Set([...this.pendingIds(), ...this.relationships.busyIds()]),
  );

  readonly people: Signal<readonly DiscoveredUserResponse[]> = computed(
    (): readonly DiscoveredUserResponse[] => {
      const blocked = this.blockedIds();
      const directory = this.identity.userDirectory();
      const users = this.hasQuery()
        ? this.searching() &&
          this.normalizedQuery() === this.settledQuery() &&
          this.search.hasValue()
          ? this.search.value()
          : []
        : this.view() === 'for-you'
          ? this.matchUsers()
          : this.exploreUsers();

      return users
        .filter((u) => !blocked.has(u.id))
        .map((u) => {
          const synced = overlayUserSummary(u, directory);
          const followedByMe = this.relationships.followedByMe(u.id, synced.followedByMe);
          return followedByMe === synced.followedByMe ? synced : { ...synced, followedByMe };
        });
    },
  );

  constructor() {
    effect(() => {
      if (this.view() === 'for-you') this.matchmakingStarted.set(true);
    });

    effect(() => {
      if (this.matches.status() === 'resolved' && this.matches.hasValue()) {
        untracked(() => this.matchmakingStarted.set(true));
        const content = this.matches.value().content;
        untracked(() => this.identity.mergeUserSummaries(content));
      }
    });

    effect(() => {
      if (this.explore.hasValue()) {
        const content = this.explore.value().content;
        untracked(() => this.identity.mergeUserSummaries(content));
      }
    });

    effect(() => {
      if (this.search.hasValue()) {
        const results = this.search.value();
        untracked(() => this.identity.mergeUserSummaries(results));
      }
    });

    // The settled (debounced) query is the search the user actually ran —
    // setQuery itself fires per keystroke and must never be counted. The
    // event waits for the search resource to resolve so result_count is
    // real, and the raw term (a person's name) is never sent: only its
    // length band and the result count. A failed search fires nothing —
    // reporting result_count 0 for an error would be false. Clearing the
    // query re-arms the dedupe, so searching the same term again counts.
    effect(() => {
      if (!this.searching()) {
        this.lastReportedSearchKey = '';
        return;
      }
      const settled = this.settledQuery();
      if (this.normalizedQuery() !== settled || settled.length === 0) return;
      if (this.search.status() !== 'resolved' || !this.search.hasValue()) return;
      const key = searchDedupeKey(settled);
      if (key === this.lastReportedSearchKey) return;
      this.lastReportedSearchKey = key;
      const resultCount = this.search.value().length;
      this.analytics.sendEvent('search', {
        search_context: 'people',
        query_length_band: queryLengthBand(settled.length),
        result_count: resultCount,
        has_results: resultCount > 0 ? 1 : 0,
      });
    });
  }

  setQuery(raw: string): void {
    if (this.view() === 'for-you' || !raw.trim()) this.matchmakingStarted.set(true);
    this.queryState.set(raw);
    if (raw.trim()) this.viewState.set('explore');
  }

  setView(view: PeopleView, query = view === 'for-you' ? '' : this.query()): void {
    if (view === 'for-you') this.matchmakingStarted.set(true);
    this.viewState.set(view);
    this.queryState.set(query);
  }

  refresh(): void {
    if (this.hasQuery() && this.searching()) this.search.reload();
    else if (this.hasQuery()) return;
    else if (this.view() === 'explore') {
      if (this.exploreCursor()) this.exploreCursor.set(null);
      else this.explore.reload();
    } else if (this.cursor()) this.cursor.set(null);
    else this.matches.reload();
  }

  setLanguageFilters(spoken: string | null, learning: string | null): void {
    this.spokenLanguageFilterState.set(spoken ?? '');
    this.learningLanguageFilterState.set(learning ?? '');
  }

  private readonly scrollPositions = new Map<PeopleView, PeopleScrollPosition>();

  rememberScrollPosition(position: PeopleScrollPosition, view = this.view()): void {
    this.scrollPositions.set(view, position);
  }

  takeScrollPosition(view = this.view()): PeopleScrollPosition | null {
    const position = this.scrollPositions.get(view) ?? null;
    this.scrollPositions.delete(view);
    return position;
  }

  loadMore(): void {
    if (!this.hasMore()) return;
    if (this.view() === 'explore') {
      if (this.explore.isLoading() || !this.explore.hasValue()) return;
      const { nextAfterCreatedAt, nextAfterId } = this.explore.value();
      if (nextAfterCreatedAt && nextAfterId) {
        this.exploreCursor.set({ afterCreatedAt: nextAfterCreatedAt, afterId: nextAfterId });
      }
      return;
    }
    if (this.matches.isLoading() || !this.matches.hasValue()) return;
    const { nextAfterCreatedAt, nextAfterId } = this.matches.value();
    if (nextAfterCreatedAt && nextAfterId) {
      this.cursor.set({ afterCreatedAt: nextAfterCreatedAt, afterId: nextAfterId });
    }
  }

  markBlocked(userId: string): void {
    this.blockedIds.update((prev): ReadonlySet<string> => new Set(prev).add(userId));
  }

  setPending(userId: string, busy: boolean): void {
    this.pendingIds.update((prev): ReadonlySet<string> => {
      const next = new Set(prev);
      if (busy) next.add(userId);
      else next.delete(userId);
      return next;
    });
  }
}
