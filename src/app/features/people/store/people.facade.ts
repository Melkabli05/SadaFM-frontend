import {
  computed,
  DestroyRef,
  inject,
  type ResourceStatus,
  Service,
  type Signal,
} from '@angular/core';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { DiscoveredUserResponse } from '../../../core/auth/auth.models';
import { languageNameFor } from '../../../core/utils/language-codes';
import { IdentityStore } from '../../../core/auth/identity';
import { SocialRelationshipStore } from '../../../core/auth/social-relationship.store';
import { UsersApi } from '../../../core/auth/users-api';
import { errorMessage } from '../../../core/http/http-error.interceptor';
import { ToastNotifier } from '../../../core/services/toast-notifier';
import { GoogleAnalyticsService } from '../../../core/services/google-analytics';
import type { HostProfileDialogData } from '../../../shared/models/profile-preview.model';
import { ProfilePreviewService } from '../../../shared/services/profile-preview';
import { openHostProfileDialog } from '../../../shared/ui/host-profile-dialog/host-profile-dialog';
import { sanitizeUserText } from '../../../shared/utils/form-validators';
import { PeopleStore, type PeopleScrollPosition, type PeopleView } from './people.store';

/**
 * People feature facade: coordinates follow/block actions, profile preview loading,
 * query-param sync, and toast feedback on top of {@link PeopleStore}.
 */
@Service({ autoProvided: false })
export class PeopleFacade {
  private readonly store = inject(PeopleStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly usersApi = inject(UsersApi);
  private readonly identity = inject(IdentityStore);
  private readonly relationships = inject(SocialRelationshipStore);
  private readonly profilePreviews = inject(ProfilePreviewService);
  private readonly toast = inject(ToastNotifier, { optional: true });
  private readonly analytics = inject(GoogleAnalyticsService);
  private readonly dialog = inject(MatDialog, { optional: true });
  private readonly bottomSheet = inject(MatBottomSheet, { optional: true });
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly router = inject(Router, { optional: true });

  private exploreQuery = '';

  readonly query: Signal<string> = this.store.query;
  readonly view: Signal<PeopleView> = this.store.view;
  readonly searching: Signal<boolean> = this.store.searching;
  readonly hasQuery: Signal<boolean> = this.store.hasQuery;
  readonly status: Signal<ResourceStatus> = this.store.status;
  readonly loading: Signal<boolean> = this.store.loading;
  readonly error: Signal<string | null> = this.store.error;
  readonly needsLearningLanguage: Signal<boolean> = this.store.needsLearningLanguage;
  readonly hasMore: Signal<boolean> = this.store.hasMore;
  readonly busyIds: Signal<ReadonlySet<string>> = this.store.busyIds;
  readonly people: Signal<readonly DiscoveredUserResponse[]> = this.store.people;
  readonly spokenLanguageFilter = computed(() => this.store.spokenLanguageFilter() || null);
  readonly learningLanguageFilter = computed(() => this.store.learningLanguageFilter() || null);
  readonly spokenLanguageFilterLabel = computed(() =>
    this.spokenLanguageFilter() ? languageNameFor(this.spokenLanguageFilter()) : 'Any language',
  );
  readonly learningLanguageFilterLabel = computed(() =>
    this.learningLanguageFilter() ? languageNameFor(this.learningLanguageFilter()) : 'Any language',
  );
  readonly hasLanguageFilters = this.store.hasLanguageFilters;
  readonly languageFilterCount = computed(
    () =>
      Number(Boolean(this.spokenLanguageFilter())) + Number(Boolean(this.learningLanguageFilter())),
  );
  readonly spokenLanguageOptions = computed(() => {
    const profile = this.identity.me();
    return [...new Set(profile?.learningLanguages.map(({ languageCode }) => languageCode) ?? [])]
      .filter((code): code is string => Boolean(code))
      .map((code) => ({ code, label: languageNameFor(code) }));
  });
  readonly quickSpokenLanguageOptions = computed(() => this.spokenLanguageOptions().slice(0, 3));
  readonly learningLanguageOptions = computed(() => {
    const profile = this.identity.me();
    return [...new Set([profile?.nativeLanguage, ...(profile?.nativeLanguages ?? [])])]
      .filter((code): code is string => Boolean(code))
      .map((code) => ({ code, label: languageNameFor(code) }));
  });

  setQuery(raw: string): void {
    const cleaned = sanitizeUserText(raw);
    this.store.setQuery(cleaned);
    if (this.store.view() === 'explore') this.exploreQuery = cleaned;
    if (this.route && this.router) {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: {
          q: cleaned.length > 0 ? cleaned : null,
          view: cleaned.length === 0 && this.store.view() === 'explore' ? 'explore' : null,
        },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }
  }

  selectView(view: PeopleView): void {
    if (this.store.view() === view) return;
    if (this.store.view() === 'explore') this.exploreQuery = this.store.query();
    const q = view === 'explore' ? this.exploreQuery : '';
    this.store.setView(view, q);
    if (!this.route || !this.router) return;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { view: view === 'explore' && !q ? view : null, q: q || null },
      queryParamsHandling: 'merge',
    });
  }

  openConnections(): void {
    void this.router?.navigate(['/profile/connections'], {
      queryParams: {
        from: 'people',
        view: this.view() === 'explore' && !this.query() ? 'explore' : null,
        q: this.query() || null,
        speaks: this.spokenLanguageFilter(),
        learns: this.learningLanguageFilter(),
      },
    });
  }

  refresh(): void {
    this.store.refresh();
  }

  loadMore(): void {
    this.store.loadMore();
  }

  setSpokenLanguageFilter(languageCode: string | null): void {
    this.setLanguageFilters(languageCode, this.learningLanguageFilter());
  }

  setLearningLanguageFilter(languageCode: string | null): void {
    this.setLanguageFilters(this.spokenLanguageFilter(), languageCode);
  }

  clearLanguageFilters(): void {
    this.setLanguageFilters(null, null);
  }

  rememberScrollPosition(position: PeopleScrollPosition, view = this.view()): void {
    this.store.rememberScrollPosition(position, view);
  }

  takeScrollPosition(view = this.view()): PeopleScrollPosition | null {
    return this.store.takeScrollPosition(view);
  }

  toggleFollow(person: DiscoveredUserResponse): void {
    if (this.store.busyIds().has(person.id)) return;
    const current = this.relationships.followedByMe(person.id, person.followedByMe);
    void this.relationships.setFollowing(
      person.id,
      current,
      !current,
      this.store.searching() ? 'people_search' : 'people_list',
    );
  }

  async blockUser(person: DiscoveredUserResponse): Promise<boolean> {
    const accountId = this.identity.userId();
    if (!accountId || accountId === person.id || this.store.busyIds().has(person.id)) return false;
    const wasFollowing = this.relationships.followedByMe(person.id, person.followedByMe);
    const sameAccount = () => this.identity.userId() === accountId;
    const active = () => sameAccount() && !this.destroyRef.destroyed;
    this.store.setPending(person.id, true);
    try {
      await firstValueFrom(this.usersApi.block(person.id));
      if (!sameAccount()) return false;
      this.relationships.clearAfterBlock(person.id, wasFollowing);
      if (active()) {
        this.store.markBlocked(person.id);
        this.analytics.sendEvent('user_blocked');
        this.toast?.show(`Blocked ${person.displayName}.`);
      }
      return true;
    } catch (err: unknown) {
      if (active()) this.toast?.show(errorMessage(err, "Couldn't block this user."));
      return false;
    } finally {
      if (active()) this.store.setPending(person.id, false);
    }
  }

  openPersonProfile(person: DiscoveredUserResponse): void {
    const dialog = this.dialog;
    if (!dialog) return;
    // Same no-user-id rule as RoomsFacade.openUserProfile: the view itself
    // is profile_viewed, fired once in ProfilePreviewService.loadPreview.
    this.analytics.sendEvent('select_content', { content_type: 'profile' });
    const accountId = this.identity.userId();
    this.loadProfilePreview(person.id, (data) => {
      if (this.destroyRef.destroyed || this.identity.userId() !== accountId) return;
      openHostProfileDialog(
        dialog,
        {
          ...data,
          onBlock: () =>
            !this.destroyRef.destroyed && this.identity.userId() === accountId
              ? this.blockUser(person)
              : Promise.resolve(false),
        },
        (profileId?: string) => {
          if (!this.destroyRef.destroyed) {
            if (profileId) {
              void this.router?.navigate(['/people', profileId], {
                queryParamsHandling: 'preserve',
              });
            } else {
              void this.router?.navigate(['/profile']);
            }
          }
        },
        this.bottomSheet ?? undefined,
      );
    });
  }

  loadProfilePreview(id: string, onReady: (data: HostProfileDialogData) => void): void {
    this.profilePreviews.loadPreview({
      userId: id,
      target: { kind: 'member' },
      currentUserId: this.identity.userId(),
      destroyRef: this.destroyRef,
      onReady,
    });
  }

  setLanguageFilters(spoken: string | null, learning: string | null): void {
    this.store.setLanguageFilters(spoken, learning);
    if (!this.route || !this.router) return;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { speaks: spoken, learns: learning },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
