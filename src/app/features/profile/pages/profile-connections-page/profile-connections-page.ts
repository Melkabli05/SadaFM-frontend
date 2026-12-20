import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router } from '@angular/router';
import type {
  ConnectionUserResponse,
  UserSummaryResponse,
} from '../../../../core/auth/auth.models';
import { IdentityStore } from '../../../../core/auth/identity';
import { ChatsAvailability } from '../../../../core/services/chats-availability';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import { SocialRelationshipStore } from '../../../../core/auth/social-relationship.store';
import { countryNameFor } from '../../../../core/utils/language-codes';
import { normalizeSearchText } from '../../../../core/utils/picker-search.utils';
import type { HostProfileDialogData } from '../../../../shared/models/profile-preview.model';
import { ProfilePreviewService } from '../../../../shared/services/profile-preview';
import { EmptyState } from '../../../../shared/ui/empty-state/empty-state';
import { SearchField } from '../../../../shared/ui/search-field/search-field';
import {
  SegmentedControl,
  type SegmentedOption,
} from '../../../../shared/ui/segmented-control/segmented-control';
import { PageHeader } from '../../../../shared/ui/page-header/page-header';
import { LoadingIndicator } from '../../../../shared/ui/loading-indicator/loading-indicator';
import { UserAvatar } from '../../../../shared/ui/user-avatar/user-avatar';
import { UserListItem } from '../../../../shared/ui/user-list-item/user-list-item';
import {
  profilePreviewLanguages,
  relationshipLabel,
} from '../../../../shared/utils/profile-preview.utils';
import type { ProfileConnectionList } from '../../models/profile.model';
import { ProfileStore } from '../../store/profile.store';
import { displayLanguageName, profileInitials } from '../../utils/profile-format.utils';

function connectionListFromQuery(value: string | null): ProfileConnectionList {
  return value === 'following' || value === 'blocks' ? value : 'followers';
}

@Component({
  selector: 'app-profile-connections-page',
  imports: [
    NgTemplateOutlet,
    MatButtonModule,
    AppButton,
    SegmentedControl,
    MatIconModule,
    EmptyState,
    SearchField,
    LoadingIndicator,
    UserAvatar,
    UserListItem,
    PageHeader,
  ],
  templateUrl: './profile-connections-page.html',
})
export class ProfileConnectionsPage {
  readonly store = inject(ProfileStore);
  readonly chats = inject(ChatsAvailability);
  readonly connectionTabs = computed<readonly SegmentedOption<ProfileConnectionList>[]>(() => [
    {
      value: 'followers',
      label: 'Followers',
      count: this.store.socialStats()?.followerCount ?? '—',
    },
    {
      value: 'following',
      label: 'Following',
      count: this.store.socialStats()?.followingCount ?? '—',
    },
  ]);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly identity = inject(IdentityStore);
  readonly relationships = inject(SocialRelationshipStore);
  private readonly previews = inject(ProfilePreviewService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly queryParams = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });

  readonly activeList = computed(() => connectionListFromQuery(this.queryParams().get('list')));
  readonly selectedProfileId = computed(() => this.queryParams().get('profile'));
  readonly searchQuery = computed(() => this.queryParams().get('q') ?? '');
  readonly isBlocks = computed(() => this.activeList() === 'blocks');
  readonly pageTitle = computed(() => (this.isBlocks() ? 'Blocked people' : 'Connections'));
  readonly detailTitle = computed(() => (this.selectedProfileId() ? 'Profile' : this.pageTitle()));
  readonly fromPeople = computed(() => this.queryParams().get('from') === 'people');
  readonly backLabel = computed(() =>
    this.selectedProfileId() ? this.pageTitle() : this.fromPeople() ? 'People' : 'Profile',
  );
  readonly connections = this.store.connections;
  readonly selectedBlockedAccount = computed(() => {
    const id = this.selectedProfileId();
    return this.isBlocks() && id
      ? (this.connections().find((account) => account.id === id) ?? null)
      : null;
  });
  readonly connectionStatus = this.store.connectionsStatus;
  readonly connectionError = this.store.connectionsError;
  readonly profileData = signal<HostProfileDialogData | null>(null);
  readonly profileError = signal<string | null>(null);

  readonly filteredConnections = computed(() => {
    const query = normalizeSearchText(this.searchQuery().replace(/^@/, ''));
    const rows = this.connections();
    if (!query) return rows;
    return rows.filter((account) => {
      const searchable = normalizeSearchText(
        [
          account.displayName,
          account.username,
          `@${account.username}`,
          this.languageLabel(account.nativeLanguage),
        ].join(' '),
      );
      return searchable.includes(query);
    });
  });

  readonly profile = computed(() => this.profileData()?.profile ?? null);
  readonly profileLanguages = computed(() => {
    const current = this.profile();
    return current ? profilePreviewLanguages(current) : [];
  });
  readonly profileFollowing = computed(() => {
    const data = this.profileData();
    return data ? this.relationships.followedByMe(data.profile.id, data.stats.followedByMe) : false;
  });
  readonly profileRelationship = computed(() => {
    const data = this.profileData();
    return data ? relationshipLabel(this.profileFollowing(), data.stats.followsMe) : '';
  });
  readonly displayedFollowerCount = computed(() => {
    const data = this.profileData();
    return data
      ? Math.max(
          0,
          data.stats.followerCount +
            Number(this.profileFollowing()) -
            Number(data.stats.followedByMe),
        )
      : 0;
  });
  readonly profileCountry = computed(() => countryNameFor(this.profile()?.countryCode));
  readonly profileFollowBusy = computed(() => {
    const id = this.profile()?.id;
    return id ? this.relationships.busyIds().has(id) : false;
  });

  constructor() {
    effect(() => {
      const list = this.activeList();
      // Track profile arrival: on direct load /profile/connections?list=following
      // me() is not ready yet, so loadConnections would no-op and never retry.
      const userId = this.store.me()?.id;
      untracked(() => {
        this.store.syncSocialStats(false);
        if (userId) this.store.loadConnections(list);
      });
    });
    effect(() => {
      const id = this.selectedProfileId();
      untracked(() => {
        this.profileData.set(null);
        this.profileError.set(null);
        if (id && !this.isBlocks()) this.loadProfile(id);
      });
    });
    this.destroyRef.onDestroy(() => this.store.closeConnections());
  }

  setList(list: ProfileConnectionList): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { list, profile: null },
      queryParamsHandling: 'merge',
    });
  }

  setSearch(value: string): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { q: value || null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  clearSearch(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { q: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  openAccount(account: UserSummaryResponse | ConnectionUserResponse): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { profile: account.id },
      queryParamsHandling: 'merge',
    });
  }

  backToList(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { profile: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  backToOrigin(): void {
    if (!this.fromPeople()) {
      void this.router.navigate(['/profile']);
      return;
    }
    const params = this.queryParams();
    void this.router.navigate(['/people'], {
      queryParams: {
        view: params.get('view') === 'explore' ? 'explore' : null,
        q: params.get('q'),
        speaks: params.get('speaks'),
        learns: params.get('learns'),
      },
    });
  }

  retryConnections(): void {
    this.store.retryConnections();
  }

  loadMore(): void {
    this.store.loadConnections(this.activeList(), true);
  }

  retryProfile(): void {
    const id = this.selectedProfileId();
    if (id) this.loadProfile(id);
  }

  toggleFollow(): void {
    const data = this.profileData();
    if (!data || this.profileFollowBusy()) return;
    void this.relationships.setFollowing(
      data.profile.id,
      this.profileFollowing(),
      !this.profileFollowing(),
    );
  }

  toggleFollowFor(account: UserSummaryResponse | ConnectionUserResponse): void {
    const following = this.isFollowing(account);
    void this.relationships.setFollowing(account.id, following, !following);
  }

  isFollowing(account: UserSummaryResponse | ConnectionUserResponse): boolean {
    const serverValue =
      'followedByMe' in account && typeof account.followedByMe === 'boolean'
        ? account.followedByMe
        : this.activeList() === 'following';
    return this.relationships.followedByMe(account.id, serverValue);
  }

  isFollowedBy(account: UserSummaryResponse | ConnectionUserResponse): boolean {
    if ('followsMe' in account && typeof account.followsMe === 'boolean') return account.followsMe;
    return this.activeList() === 'followers';
  }

  relationshipFor(account: UserSummaryResponse | ConnectionUserResponse): string {
    return relationshipLabel(this.isFollowing(account), this.isFollowedBy(account));
  }

  isNewFollower(account: UserSummaryResponse | ConnectionUserResponse): boolean {
    return this.activeList() === 'followers' && this.store.isNewFollower(account.id);
  }

  languageLabel(code: string): string {
    return code ? displayLanguageName(code) : '';
  }

  countryLabel(code: string): string {
    return countryNameFor(code);
  }

  initials(name: string): string {
    return profileInitials(name);
  }

  isSelf(account: UserSummaryResponse | ConnectionUserResponse): boolean {
    return account.id === this.identity.userId();
  }

  async block(account: Pick<UserSummaryResponse, 'id' | 'displayName'>): Promise<void> {
    if (this.isBlocks() || this.profile()?.id !== account.id || account.id === this.identity.userId()) return;
    const blocked = await this.store.block(account.id, account.displayName);
    if (blocked && this.selectedProfileId() === account.id) this.backToList();
  }

  async unblock(account: UserSummaryResponse | ConnectionUserResponse): Promise<void> {
    const unblocked = await this.store.unblock(account.id);
    if (unblocked && this.selectedProfileId() === account.id) this.backToList();
  }

  private loadProfile(id: string): void {
    this.previews.loadPreview({
      userId: id,
      target: { kind: 'member' },
      currentUserId: this.identity.userId(),
      destroyRef: this.destroyRef,
      onReady: (data) => {
        if (!this.destroyRef.destroyed && this.selectedProfileId() === id) {
          this.profileData.set(data);
        }
      },
      onError: () => {
        if (!this.destroyRef.destroyed && this.selectedProfileId() === id) {
          this.profileError.set("This profile isn't available right now.");
        }
      },
    });
  }
}
