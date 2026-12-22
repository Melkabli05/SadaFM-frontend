import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  computed,
  DestroyRef,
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
import { MatDialog } from '@angular/material/dialog';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { Router } from '@angular/router';
import {
  catchError,
  concat,
  finalize,
  firstValueFrom,
  last,
  map,
  type Observable,
  of,
  type Subscription,
} from 'rxjs';
import {
  LEARNING_LANGUAGE_LIMIT_MESSAGE,
  MAX_LEARNING_LANGUAGES,
  type ConnectionUserResponse,
  type FollowListResponse,
  type LanguageMatrixResponse,
  type NewFollowerNotice,
  type ProfileLoadStatus,
  type ProfileSaveInput,
  type ProfileSaveResult,
  type SocialStatsResponse,
  type UpdateProfileRequest,
  type UserProfileResponse,
  type UserSummaryResponse,
} from '../../../core/auth/auth.models';
import { IdentityStore } from '../../../core/auth/identity';
import { SocialRelationshipStore } from '../../../core/auth/social-relationship.store';
import { UsersApi } from '../../../core/auth/users-api';
import { ApiError, errorMessage } from '../../../core/http/http-error.interceptor';
import {
  type ColorScheme,
  isColorScheme,
  isThemePreference,
  type ThemePreference,
} from '../../../core/models/theme.model';
import { PwaService } from '../../../core/services/pwa';
import { GoogleAnalyticsService } from '../../../core/services/google-analytics';
import { ThemeService } from '../../../core/services/theme';
import { ToastNotifier } from '../../../core/services/toast-notifier';
import { WakeLockService } from '../../../core/services/wake-lock';
import { AppStore } from '../../../core/store/app.store';
import { ProfilePreviewService } from '../../../shared/services/profile-preview';
import { openHostProfileDialog } from '../../../shared/ui/host-profile-dialog/host-profile-dialog';
import { LiveRoomStore } from '../../room/store/live-room-store';
import {
  PROFILE_CONNECTIONS_PAGE_SIZE,
  PROFILE_MAX_LANGUAGES,
  PROFILE_USERNAME_PATTERN,
} from '../constants/profile.constants';
import type {
  ProfileConnectionList,
  ProfileEditSaveEvent,
  ProfileLanguageDraft,
} from '../models/profile.model';
import type {
  AvatarCropDialogData,
  AvatarCropDialogResult,
} from '../ui/avatar-crop-dialog/avatar-crop-dialog';
import {
  buildOrderedLanguageRows,
  languageBaseCode,
  normalizeUsername,
  type ProfileLanguageRow,
} from '../utils/profile-format.utils';

interface ConnectionsRequest {
  readonly userId: string;
  readonly list: ProfileConnectionList;
  readonly page: number;
}

const PROFILE_SOCIAL_SYNC_MIN_GAP_MS = 2_500;
const PROFILE_LIVE_POLL_MS = 8_000;

function readAuthString(user: unknown, key: string): string | null {
  if (!user || typeof user !== 'object') return null;
  const value: unknown = Reflect.get(user, key);
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

/** Bounded level value for GA4: lowercase snake_case token or 'unknown',
 *  so a server value can never leak free text into an event param. */
function boundedLevel(value: string | null | undefined): string {
  const normalized = (value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  return /^[a-z][a-z0-9_]{0,23}$/.test(normalized) ? normalized : 'unknown';
}

/** Rank for direction/level_up detection across CEFR and named levels.
 *  Unknown levels still fire level_changed, just never level_up. */
const LEVEL_RANK: Readonly<Record<string, number>> = {
  beginner: 1,
  a1: 1,
  elementary: 2,
  a2: 2,
  intermediate: 3,
  b1: 3,
  upper_intermediate: 4,
  b2: 4,
  advanced: 5,
  c1: 5,
  proficient: 6,
  fluent: 6,
  c2: 6,
};

function toSaveError(err: unknown, fallback: string): ProfileSaveResult {
  return {
    ok: false,
    error: errorMessage(err, fallback),
    ...(err instanceof ApiError ? { errorType: err.type } : {}),
  };
}

/**
 * Profile feature store: owns profile state, connections pagination, per-section
 * partial updates, language matrix synchronization, avatar uploads, and account actions.
 */
@Service({ autoProvided: false })
export class ProfileStore {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly app = inject(AppStore);
  private readonly identity = inject(IdentityStore);
  private readonly relationships = inject(SocialRelationshipStore);
  private readonly usersApi = inject(UsersApi);
  private readonly profilePreviews = inject(ProfilePreviewService);
  private readonly theme = inject(ThemeService);
  private readonly analytics = inject(GoogleAnalyticsService);
  private readonly pwa = inject(PwaService);
  private readonly wakeLock = inject(WakeLockService);
  private readonly roomStore = inject(LiveRoomStore);
  private readonly toast = inject(ToastNotifier, { optional: true });
  private readonly router = inject(Router, { optional: true });
  private readonly dialog = inject(MatDialog);
  private readonly bottomSheet = inject(MatBottomSheet, { optional: true });
  private readonly destroyRef = inject(DestroyRef);

  private readonly languageBusyState = signal(false);
  readonly languageBusy: Signal<boolean> = this.languageBusyState.asReadonly();

  private readonly usernameCheckingState = signal(false);
  readonly usernameChecking: Signal<boolean> = this.usernameCheckingState.asReadonly();

  private readonly usernameAvailabilityState = signal<'available' | 'taken' | null>(null);
  readonly usernameAvailability: Signal<'available' | 'taken' | null> =
    this.usernameAvailabilityState.asReadonly();

  private usernameTimer: ReturnType<typeof setTimeout> | null = null;
  private usernameSub: Subscription | null = null;

  private readonly unblockingIdsState = signal<ReadonlySet<string>>(new Set());
  readonly unblockingIds: Signal<ReadonlySet<string>> = this.unblockingIdsState.asReadonly();

  private readonly blockingIdsState = signal<ReadonlySet<string>>(new Set());
  readonly blockingIds: Signal<ReadonlySet<string>> = this.blockingIdsState.asReadonly();

  readonly followBusyIds = this.relationships.busyIds;
  private readonly profilePageActiveState = signal(false);
  private readonly pageVisibleState = signal(
    isPlatformBrowser(this.platformId) ? this.document.visibilityState !== 'hidden' : true,
  );
  private readonly liveFollowerGainState = signal(0);
  private readonly sessionNewFollowerIdsState = signal<ReadonlySet<string>>(new Set());

  private observedProfileId: string | null = null;
  private baselineFollowerCount: number | null = null;
  private openFollowersDialogCount: number | null = null;
  private lastSocialSyncMs = 0;

  private readonly connectionsRequest = signal<ConnectionsRequest | null>(null);
  private readonly connectionsRes = this.usersApi.connectionsResource(() => {
    const req = this.connectionsRequest();
    return req
      ? {
          userId: req.userId,
          list: req.list,
          page: req.page,
          size: PROFILE_CONNECTIONS_PAGE_SIZE,
        }
      : undefined;
  });

  private readonly knownFollowingIdsState = linkedSignal<
    {
      list: ProfileConnectionList | null;
      page: FollowListResponse | UserSummaryResponse[] | undefined;
    },
    ReadonlySet<string>
  >({
    source: () => ({
      list: this.connectionsRequest()?.list ?? null,
      page: this.connectionsRes.hasValue() ? this.connectionsRes.value() : undefined,
    }),
    computation: ({ list, page }, previous) => {
      const prev = previous?.value ?? new Set<string>();
      if (list === null) return new Set<string>();
      if (list !== 'following' || !page) return prev;
      const rows = Array.isArray(page) ? page : page.content;
      if (rows.length === 0) return prev;
      const next = new Set(prev);
      for (const row of rows) next.add(row.id);
      return next;
    },
  });

  readonly me: Signal<UserProfileResponse | null> = this.app.me;
  readonly socialStats: Signal<SocialStatsResponse | undefined> = this.app.socialStats;
  readonly profileStatus: Signal<ProfileLoadStatus> = this.app.profileStatus;
  readonly meRetrying: Signal<boolean> = this.app.meRetrying;
  readonly profileError: Signal<string | null> = this.app.profileError;
  readonly hasProfile: Signal<boolean> = this.app.hasProfile;
  readonly needsOnboarding: Signal<boolean> = this.app.needsOnboarding;
  readonly savingProfile: Signal<boolean> = this.app.savingProfile;
  readonly deletingAccount: Signal<boolean> = this.app.deletingAccount;
  readonly colorScheme: Signal<ColorScheme> = this.app.colorScheme;
  readonly themePreference: Signal<ThemePreference> = this.app.themePreference;
  readonly canInstall: Signal<boolean> = this.app.canInstall;
  readonly isIosInstallable: Signal<boolean> = this.app.isIosInstallable;
  readonly isInLiveRoom: Signal<boolean> = this.app.inRoom;
  readonly activeRoom = this.roomStore.room;
  readonly keepScreenOn: Signal<boolean> = this.wakeLock.keepScreenOn;
  readonly wakeLockSupported: boolean = this.wakeLock.supported;

  readonly authEmail: Signal<string | null> = computed(() =>
    readAuthString(this.identity.authUser(), 'email'),
  );

  readonly suggestedDisplayName: Signal<string> = computed(() => {
    const user = this.identity.authUser();
    const candidate =
      readAuthString(user, 'name') ??
      readAuthString(user, 'given_name') ??
      readAuthString(user, 'nickname');
    if (!candidate || candidate.includes('@')) return '';
    return candidate.slice(0, 60);
  });

  readonly maxLanguages = PROFILE_MAX_LANGUAGES;
  readonly languageRows: Signal<readonly ProfileLanguageRow[]> = computed(() => {
    const me = this.me();
    return me ? buildOrderedLanguageRows(me) : [];
  });
  readonly totalLanguages: Signal<number> = computed(() => this.languageRows().length);

  readonly connectionList: Signal<ProfileConnectionList | null> = computed(
    (): ProfileConnectionList | null => this.connectionsRequest()?.list ?? null,
  );
  readonly connectionsStatus: Signal<ResourceStatus> = this.connectionsRes.status;
  readonly connectionsBusy: Signal<boolean> = this.connectionsRes.isLoading;
  readonly connectionsError: Signal<string | null> = computed((): string | null => {
    const err = this.connectionsRes.error();
    return err ? errorMessage(err, "Couldn't load accounts.") : null;
  });

  readonly connections: Signal<readonly (UserSummaryResponse | ConnectionUserResponse)[]> =
    linkedSignal<
      {
        request: ConnectionsRequest | null;
        page: FollowListResponse | UserSummaryResponse[] | undefined;
      },
      readonly (UserSummaryResponse | ConnectionUserResponse)[]
    >({
      source: () => ({
        request: this.connectionsRequest(),
        page: this.connectionsRes.hasValue() ? this.connectionsRes.value() : undefined,
      }),
      computation: ({ request, page }, previous) => {
        if (!request) return [];
        if (!page) return request.page > 0 ? (previous?.value ?? []) : [];
        if (previous && page === previous.source.page) return previous.value;
        if (Array.isArray(page)) return page;
        if (request.page === 0) return page.content;
        return [
          ...new Map(
            [...(previous?.value ?? []), ...page.content].map((account) => [account.id, account]),
          ).values(),
        ];
      },
    });

  readonly moreConnections: Signal<boolean> = computed((): boolean => {
    if (!this.connectionsRes.hasValue()) return false;
    const page = this.connectionsRes.value();
    return !Array.isArray(page) && (page.page + 1) * page.size < page.total;
  });

  readonly unreadFollowerNotices: Signal<readonly NewFollowerNotice[]> = computed(
    () => this.identity.newFollowerNotices?.() ?? [],
  );

  readonly newFollowersCount: Signal<number> = computed(() =>
    Math.max(this.unreadFollowerNotices().length, this.liveFollowerGainState()),
  );

  readonly recentNewFollowers: Signal<readonly NewFollowerNotice[]> = computed(() => {
    const notices = this.unreadFollowerNotices();
    if (notices.length === 0) return [];
    const seen = new Set<string>();
    const unique: NewFollowerNotice[] = [];
    for (const notice of notices) {
      if (!seen.has(notice.id)) {
        seen.add(notice.id);
        unique.push(notice);
        if (unique.length >= 3) break;
      }
    }
    return unique;
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.cancelUsernameCheck());

    effect(() => {
      const profile = this.me();
      const stats = this.socialStats();
      untracked(() => {
        const nextId = profile?.id ?? null;
        if (nextId !== this.observedProfileId) {
          this.observedProfileId = nextId;
          this.baselineFollowerCount = stats?.followerCount ?? null;
          this.liveFollowerGainState.set(0);
          this.sessionNewFollowerIdsState.set(new Set());
          return;
        }
        if (!stats) return;
        if (this.baselineFollowerCount === null) {
          this.baselineFollowerCount = stats.followerCount;
          return;
        }
        const delta = stats.followerCount - this.baselineFollowerCount;
        if (delta === 0) return;
        this.baselineFollowerCount = stats.followerCount;
        if (delta > 0) {
          if (this.connectionList() !== 'followers') {
            this.liveFollowerGainState.update((prev) => prev + delta);
          }
        } else {
          this.liveFollowerGainState.update((prev) => Math.max(0, prev + delta));
        }

        if (
          this.connectionList() === 'followers' &&
          this.connectionsRes.hasValue() &&
          this.openFollowersDialogCount !== stats.followerCount
        ) {
          this.openFollowersDialogCount = stats.followerCount;
          this.loadConnections('followers');
        }
      });
    });

    if (isPlatformBrowser(this.platformId)) {
      const onVisibilityChange = (): void => {
        const visible = this.document.visibilityState !== 'hidden';
        this.pageVisibleState.set(visible);
        if (visible && (this.profilePageActiveState() || this.connectionList() !== null)) {
          this.syncSocialStats(false);
        }
      };
      const onFocus = (): void => {
        if (this.profilePageActiveState() || this.connectionList() !== null) {
          this.syncSocialStats(false);
        }
      };
      this.document.addEventListener('visibilitychange', onVisibilityChange);
      const win = this.document.defaultView;
      win?.addEventListener('focus', onFocus);
      this.destroyRef.onDestroy(() => {
        this.document.removeEventListener('visibilitychange', onVisibilityChange);
        win?.removeEventListener('focus', onFocus);
      });
    }

    effect((onCleanup) => {
      if (
        !this.hasProfile() ||
        !this.pageVisibleState() ||
        (!this.profilePageActiveState() && this.connectionList() === null)
      ) {
        return;
      }
      const timer = setInterval(() => {
        untracked(() => this.syncSocialStats(true));
      }, PROFILE_LIVE_POLL_MS);
      onCleanup(() => clearInterval(timer));
    });
  }

  checkUsernameAvailability(rawUsername: string): void {
    this.cancelUsernameCheck();
    const normalized = normalizeUsername(rawUsername);
    const current = normalizeUsername(this.me()?.username ?? '');
    if (!normalized || !PROFILE_USERNAME_PATTERN.test(normalized) || normalized === current) {
      this.usernameCheckingState.set(false);
      this.usernameAvailabilityState.set(null);
      return;
    }

    this.usernameCheckingState.set(true);
    this.usernameAvailabilityState.set(null);
    this.usernameTimer = setTimeout(() => {
      this.usernameTimer = null;
      this.usernameSub = this.usersApi.isUsernameAvailable(normalized).subscribe({
        next: (res) => {
          this.usernameCheckingState.set(false);
          this.usernameAvailabilityState.set(res.available ? 'available' : 'taken');
        },
        error: () => {
          this.usernameCheckingState.set(false);
          this.usernameAvailabilityState.set(null);
        },
      });
    }, 350);
  }

  private cancelUsernameCheck(): void {
    if (this.usernameTimer !== null) {
      clearTimeout(this.usernameTimer);
      this.usernameTimer = null;
    }
    this.usernameSub?.unsubscribe();
    this.usernameSub = null;
  }

  setProfilePageActive(active: boolean): void {
    this.profilePageActiveState.set(active);
    if (active) {
      this.analytics.sendEvent('profile_viewed', { profile_type: 'own' });
    }
    if (active && this.hasProfile()) {
      this.syncSocialStats(false);
    }
  }

  syncSocialStats(force = false): void {
    if (!this.hasProfile()) return;
    const now = Date.now();
    if (!force && now - this.lastSocialSyncMs < PROFILE_SOCIAL_SYNC_MIN_GAP_MS) {
      return;
    }
    this.lastSocialSyncMs = now;
    this.identity.syncSocialStatsSnapshot?.();
  }

  isNewFollower(userId: string): boolean {
    if (this.sessionNewFollowerIdsState().has(userId)) return true;
    return this.unreadFollowerNotices().some((notice) => notice.id === userId);
  }

  acknowledgeNewFollowers(): void {
    const unreadIds = this.unreadFollowerNotices().map((notice) => notice.id);
    if (unreadIds.length > 0 && this.connectionList() === 'followers') {
      this.sessionNewFollowerIdsState.update((prev) => {
        const next = new Set(prev);
        for (const id of unreadIds) next.add(id);
        return next;
      });
    }
    this.liveFollowerGainState.set(0);
    this.identity.acknowledgeNewFollowerNotices?.();
  }

  loadMe(): void {
    this.identity.loadMe();
  }

  retryConnections(): void {
    this.connectionsRes.reload();
  }

  closeConnections(): void {
    this.connectionsRequest.set(null);
    this.sessionNewFollowerIdsState.set(new Set());
    this.openFollowersDialogCount = null;
  }

  loadConnections(list: ProfileConnectionList, append = false): void {
    const userId = this.me()?.id;
    if (!userId) return;

    const current = this.connectionsRequest();
    if (append && (!this.moreConnections() || this.connectionsBusy() || current?.list !== list)) {
      return;
    }
    const previousPage = this.connectionsRes.hasValue() ? this.connectionsRes.value() : undefined;
    const page = append && previousPage && !Array.isArray(previousPage) ? previousPage.page + 1 : 0;
    if (!append && list === 'followers') {
      this.openFollowersDialogCount = this.socialStats()?.followerCount ?? null;
      const unreadIds = this.unreadFollowerNotices().map((notice) => notice.id);
      if (unreadIds.length > 0) {
        this.sessionNewFollowerIdsState.update((prev) => {
          const next = new Set(prev);
          for (const id of unreadIds) next.add(id);
          return next;
        });
      }
      if (this.newFollowersCount() > 0) {
        this.liveFollowerGainState.set(0);
        this.identity.acknowledgeNewFollowerNotices?.();
      }
    }
    if (current?.userId === userId && current.list === list && current.page === page) {
      this.connectionsRes.reload();
    } else {
      this.connectionsRequest.set({ userId, list, page });
    }
  }

  isFollowingConnection(
    account: UserSummaryResponse | ConnectionUserResponse,
    list: ProfileConnectionList,
  ): boolean {
    const serverValue =
      'followedByMe' in account && typeof account.followedByMe === 'boolean'
        ? account.followedByMe
        : list === 'following' || this.knownFollowingIdsState().has(account.id);
    return this.relationships.followedByMe(account.id, serverValue);
  }

  isFollowsMeConnection(
    account: UserSummaryResponse | ConnectionUserResponse,
    list: ProfileConnectionList,
  ): boolean {
    if ('followsMe' in account && typeof account.followsMe === 'boolean') {
      return account.followsMe;
    }
    return list === 'followers';
  }

  isMutualFollowConnection(
    account: UserSummaryResponse | ConnectionUserResponse,
    list: ProfileConnectionList,
  ): boolean {
    return this.isFollowingConnection(account, list) && this.isFollowsMeConnection(account, list);
  }

  toggleConnectionFollow(account: UserSummaryResponse, nextFollow: boolean): void {
    if (account.id === this.me()?.id) return;
    const current = this.isFollowingConnection(account, this.connectionList() ?? 'followers');
    void this.relationships.setFollowing(account.id, current, nextFollow, 'profile_connections');
  }

  openConnectionProfile(account: UserSummaryResponse): void {
    const list = this.connectionList();
    if (!list) return;
    void this.router?.navigate(['/profile/connections'], {
      queryParams: { list, profile: account.id },
    });
  }

  openMyProfilePreview(): void {
    const userId = this.me()?.id;
    if (!userId) return;
    this.profilePreviews.loadPreview({
      userId,
      target: { kind: 'member' },
      currentUserId: userId,
      destroyRef: this.destroyRef,
      onReady: (data) => {
        openHostProfileDialog(
          this.dialog,
          data,
          (profileId?: string) => {
            void this.router?.navigate(profileId ? ['/people', profileId] : ['/profile']);
          },
          this.bottomSheet ?? undefined,
        );
      },
    });
  }

  async block(id: string, displayName: string): Promise<boolean> {
    if (this.blockingIdsState().has(id)) return false;
    this.setBlocking(id, true);
    const wasFollowing = this.relationships.followedByMe(id, false);
    try {
      await firstValueFrom(this.usersApi.block(id));
      if (!this.destroyRef.destroyed) {
        this.relationships.clearAfterBlock(id, wasFollowing);
        this.toast?.show(`Blocked ${displayName}.`);
        const list = this.connectionList();
        if (list === 'followers' || list === 'following') {
          this.loadConnections(list);
        }
      }
      return true;
    } catch (err: unknown) {
      if (!this.destroyRef.destroyed)
        this.toast?.show(errorMessage(err, "Couldn't block this user."));
      return false;
    } finally {
      if (!this.destroyRef.destroyed) this.setBlocking(id, false);
    }
  }

  async unblock(id: string): Promise<boolean> {
    if (this.unblockingIdsState().has(id)) return false;
    this.setUnblocking(id, true);
    try {
      await firstValueFrom(this.usersApi.unblock(id));
      if (!this.destroyRef.destroyed) {
        this.relationships.clearAfterUnblock(id);
        if (this.connectionList() === 'blocks') this.loadConnections('blocks');
      }
      return true;
    } catch (err: unknown) {
      if (!this.destroyRef.destroyed) this.toast?.show(errorMessage(err, "Couldn't unblock."));
      return false;
    } finally {
      if (!this.destroyRef.destroyed) this.setUnblocking(id, false);
    }
  }

  patchSection(patch: UpdateProfileRequest): Observable<ProfileSaveResult> {
    if (Object.keys(patch).length === 0) {
      return of({ ok: true, profile: this.me() ?? undefined });
    }
    return this.identity.patchMe(patch).pipe(
      map((profile): ProfileSaveResult => ({ ok: true, profile })),
      catchError((err: unknown) => of(toSaveError(err, "Couldn't save changes."))),
    );
  }

  uploadAvatar$(blob: Blob): Observable<ProfileSaveResult> {
    const current = this.me();
    if (!current) {
      return of({
        ok: false,
        error: 'Load your profile before adding a photo.',
      });
    }
    return this.usersApi.uploadAvatar(blob).pipe(
      map((updated): ProfileSaveResult => {
        const merged =
          updated.socialStats !== undefined
            ? updated
            : current.socialStats
              ? { ...updated, socialStats: current.socialStats }
              : updated;
        this.identity.setProfile(merged);
        return { ok: true, profile: merged };
      }),
      catchError((err: unknown) => of(toSaveError(err, "Couldn't upload photo."))),
    );
  }

  syncLanguages(draftRows: readonly ProfileLanguageDraft[]): Observable<ProfileSaveResult> {
    const current = this.me();
    if (!current) {
      return of({
        ok: false,
        error: 'Load your profile before editing languages.',
      });
    }
    if (draftRows.filter((row) => row.role === 'LEARNING').length > MAX_LEARNING_LANGUAGES) {
      return of({ ok: false, error: LEARNING_LANGUAGE_LIMIT_MESSAGE });
    }
    const primaryDraft = draftRows.find((row) => row.role === 'NATIVE' && row.isPrimaryNative);
    if (!primaryDraft) {
      return of({ ok: false, error: 'Keep one primary native language.' });
    }

    const operations: Observable<unknown>[] = [];
    // Languages the user newly picked in this save; reported on success so
    // a failed save never counts as a selection.
    const addedLanguageCodes: string[] = [];
    // True level edits on an already-learned language (not a new pick, not
    // a demoted native), reported on success like language_selected.
    const levelChanges: { language: string; from: string; to: string }[] = [];
    const draftByKey = new Map(draftRows.map((row) => [row.code.toLowerCase(), row]));
    const currentPrimaryKey = current.nativeLanguage.toLowerCase();
    const nextPrimaryKey = primaryDraft.code.toLowerCase();

    for (const entry of current.learningLanguages) {
      const key = entry.languageCode.toLowerCase();
      const target = draftByKey.get(key);
      if (!target || target.role !== 'LEARNING') {
        operations.push(
          this.usersApi
            .removeMyLanguage(entry.languageCode)
            .pipe(
              map((matrix: LanguageMatrixResponse) => this.identity.applyLanguageMatrix(matrix)),
            ),
        );
      }
    }

    for (const code of current.nativeLanguages) {
      const key = code.toLowerCase();
      if (key === currentPrimaryKey) continue;
      const target = draftByKey.get(key);
      if (!target || target.role !== 'NATIVE') {
        operations.push(
          this.usersApi
            .removeMyLanguage(code)
            .pipe(
              map((matrix: LanguageMatrixResponse) => this.identity.applyLanguageMatrix(matrix)),
            ),
        );
      }
    }

    const primaryChanged = nextPrimaryKey !== currentPrimaryKey;
    if (primaryChanged) {
      operations.push(this.identity.patchMe({ nativeLanguage: primaryDraft.code }));
      addedLanguageCodes.push(primaryDraft.code);
      const oldPrimaryTarget = draftByKey.get(currentPrimaryKey);
      if (!oldPrimaryTarget || oldPrimaryTarget.role !== 'NATIVE') {
        operations.push(
          this.usersApi
            .removeMyLanguage(current.nativeLanguage)
            .pipe(
              map((matrix: LanguageMatrixResponse) => this.identity.applyLanguageMatrix(matrix)),
            ),
        );
      }
    }

    const existingNativeKeys = new Set(
      [current.nativeLanguage, ...current.nativeLanguages]
        .filter(Boolean)
        .map((c) => c.toLowerCase()),
    );
    const existingLearningByKey = new Map(
      current.learningLanguages.map((entry) => [entry.languageCode.toLowerCase(), entry]),
    );

    for (const row of draftRows) {
      const key = row.code.toLowerCase();
      if (row.role === 'NATIVE') {
        if (!row.isPrimaryNative && !existingNativeKeys.has(key)) {
          addedLanguageCodes.push(row.code);
          operations.push(
            this.usersApi
              .addMyLanguage({ languageCode: row.code, languageType: 'NATIVE' })
              .pipe(
                map((matrix: LanguageMatrixResponse) => this.identity.applyLanguageMatrix(matrix)),
              ),
          );
        }
        continue;
      }

      const prev = existingLearningByKey.get(key);
      const nextLevel = row.level ?? 'BEGINNER';
      const wasPrimaryDemotedToLearning =
        primaryChanged && languageBaseCode(row.code) === languageBaseCode(current.nativeLanguage);
      if (!prev || wasPrimaryDemotedToLearning || prev.proficiencyLevel !== nextLevel) {
        // A level change on a language already learned is not a new pick.
        if (!prev || wasPrimaryDemotedToLearning) addedLanguageCodes.push(row.code);
        if (prev && !wasPrimaryDemotedToLearning && prev.proficiencyLevel) {
          levelChanges.push({
            language: row.code,
            from: prev.proficiencyLevel,
            to: nextLevel,
          });
        }
        operations.push(
          this.usersApi
            .addMyLanguage({
              languageCode: row.code,
              languageType: 'LEARNING',
              proficiencyLevel: nextLevel,
            })
            .pipe(
              map((matrix: LanguageMatrixResponse) => this.identity.applyLanguageMatrix(matrix)),
            ),
        );
      }
    }

    if (operations.length === 0) {
      return of({ ok: true, profile: current });
    }

    this.languageBusyState.set(true);
    return concat(...operations).pipe(
      last(),
      map((): ProfileSaveResult => {
        for (const code of [...new Set(addedLanguageCodes)].slice(0, 5)) {
          this.analytics.sendEvent('language_selected', { language: code });
        }
        for (const change of levelChanges.slice(0, 5)) {
          const previous = boundedLevel(change.from);
          const level = boundedLevel(change.to);
          const fromRank = LEVEL_RANK[previous];
          const toRank = LEVEL_RANK[level];
          const direction =
            fromRank !== undefined && toRank !== undefined
              ? toRank > fromRank
                ? 'up'
                : toRank < fromRank
                  ? 'down'
                  : 'same'
              : 'unknown';
          this.analytics.sendEvent('level_changed', {
            language: change.language,
            previous_cefr: previous,
            level,
            direction,
          });
          if (direction === 'up') {
            this.analytics.sendEvent('level_up', {
              language: change.language,
              previous_cefr: previous,
              level,
            });
          }
        }
        return { ok: true, profile: this.me() ?? undefined };
      }),
      catchError((err: unknown) => of(toSaveError(err, "Couldn't update languages."))),
      finalize(() => this.languageBusyState.set(false)),
    );
  }

  createProfile(
    input: ProfileSaveInput,
    avatarBlob: Blob | null,
    onResult?: (res: ProfileSaveResult) => void,
  ): void {
    this.identity.saveProfile(input, avatarBlob, (res) => {
      if (this.destroyRef.destroyed) return;
      onResult?.(res);
      if (!res.ok) {
        this.analytics.sendEvent('profile_save_failed', {
          stage: 'create',
          error_type: (res.errorType ?? 'unknown').split(':').pop() ?? 'unknown',
        });
      }
      if (res.ok) {
        // onboarding_step_completed / profile_completed / tutorial_complete
        // fire centrally in IdentityStore.saveProfile, which this path and
        // the edit-save onboarding path both go through — firing them here
        // too would double-count.
        if (res.avatarUploadFailed) {
          this.toast?.show('Profile created without a photo. You can add one in Edit profile.');
        }
        void this.router?.navigate(['/rooms'], { info: 'profile-created' });
      }
    });
  }

  saveProfile(event: ProfileEditSaveEvent, onResult?: (res: ProfileSaveResult) => void): void {
    const wasOnboarding = this.identity.needsOnboarding();
    this.identity.saveProfile(event.input, event.avatarBlob, (res) => {
      if (this.destroyRef.destroyed) return;
      onResult?.(res);
      if (res.ok) {
        if (wasOnboarding) {
          // Completion events fire in IdentityStore.saveProfile (see
          // createProfile); this path previously missed profile_completed.
          void this.router?.navigate(['/rooms'], { info: 'profile-created' });
        }
      } else {
        this.analytics.sendEvent('profile_save_failed', {
          stage: wasOnboarding ? 'create' : 'edit',
          error_type: (res.errorType ?? 'unknown').split(':').pop() ?? 'unknown',
        });
        this.toast?.show(res.error ?? "Couldn't save profile.");
      }
    });
  }

  setThemePreference(value: unknown): void {
    if (isThemePreference(value)) {
      this.theme.setPreference(value);
    }
  }

  setColorScheme(value: unknown): void {
    if (isColorScheme(value)) {
      this.theme.setColorScheme(value);
    }
  }

  promptInstall(): void {
    this.pwa.promptInstall();
  }

  setKeepScreenOn(enabled: boolean): void {
    void this.wakeLock.setKeepScreenOn(enabled);
  }

  signOut(): void {
    this.roomStore.signOut();
  }

  deleteAccount(): void {
    this.identity.deleteAccount((res) => {
      if (res.ok) {
        this.roomStore.rememberRoom(null);
      } else if (res.error && !this.destroyRef.destroyed) {
        this.toast?.show(res.error);
      }
    });
  }

  async openAvatarCropDialog(
    file: File,
    onCropped: (result: AvatarCropDialogResult) => void,
  ): Promise<void> {
    const { AvatarCropDialog } = await import('../ui/avatar-crop-dialog/avatar-crop-dialog');
    if (this.destroyRef.destroyed) return;
    const ref = this.dialog.open<
      InstanceType<typeof AvatarCropDialog>,
      AvatarCropDialogData,
      AvatarCropDialogResult | undefined
    >(AvatarCropDialog, {
      data: { file },
      width: '400px',
      maxWidth: 'calc(100vw - 24px)',
    });
    ref.afterClosed().subscribe((result) => {
      if (result && !this.destroyRef.destroyed) {
        onCropped(result);
      }
    });
  }

  openConnectionsDialog(list: ProfileConnectionList): void {
    void this.router?.navigate(['/profile/connections'], {
      queryParams: { list },
    });
  }

  private setBlocking(id: string, busy: boolean): void {
    this.blockingIdsState.update((prev): ReadonlySet<string> => {
      const next = new Set(prev);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  private setUnblocking(id: string, busy: boolean): void {
    this.unblockingIdsState.update((prev): ReadonlySet<string> => {
      const next = new Set(prev);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });
  }
}
