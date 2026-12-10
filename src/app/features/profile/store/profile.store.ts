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
import { Router } from '@angular/router';
import {
  catchError,
  concat,
  finalize,
  last,
  map,
  type Observable,
  of,
  type Subscription,
} from 'rxjs';
import type {
  ConnectionUserResponse,
  FollowListResponse,
  LanguageMatrixResponse,
  NewFollowerNotice,
  ProfileLoadStatus,
  ProfileSaveInput,
  ProfileSaveResult,
  SocialStatsResponse,
  UpdateProfileRequest,
  UserProfileResponse,
  UserSummaryResponse,
} from '../../../core/auth/auth.models';
import { IdentityStore } from '../../../core/auth/identity';
import { UsersApi } from '../../../core/auth/users-api';
import { ApiError, errorMessage } from '../../../core/http/http-error.interceptor';
import {
  type ColorScheme,
  isColorScheme,
  isThemePreference,
  type ThemePreference,
} from '../../../core/models/theme.model';
import { PwaService } from '../../../core/services/pwa';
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
  ProfileConnectionsDialog,
  type ProfileConnectionsDialogData,
} from '../ui/profile-connections-dialog/profile-connections-dialog';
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
  private readonly usersApi = inject(UsersApi);
  private readonly profilePreviews = inject(ProfilePreviewService);
  private readonly theme = inject(ThemeService);
  private readonly pwa = inject(PwaService);
  private readonly wakeLock = inject(WakeLockService);
  private readonly roomStore = inject(LiveRoomStore);
  private readonly toast = inject(ToastNotifier, { optional: true });
  private readonly router = inject(Router, { optional: true });
  private readonly dialog = inject(MatDialog);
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

  private readonly followBusyIdsState = signal<ReadonlySet<string>>(new Set());
  readonly followBusyIds: Signal<ReadonlySet<string>> = this.followBusyIdsState.asReadonly();

  private readonly followOverridesState = signal<ReadonlyMap<string, boolean>>(new Map());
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
      ? { userId: req.userId, list: req.list, page: req.page, size: PROFILE_CONNECTIONS_PAGE_SIZE }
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
        return request.page > 0 ? [...(previous?.value ?? []), ...page.content] : page.content;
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
    this.followOverridesState.set(new Map());
    this.followBusyIdsState.set(new Set());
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
    if (!append && current?.list !== list) {
      this.followOverridesState.set(new Map());
    }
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
    const override = this.followOverridesState().get(account.id);
    if (override !== undefined) return override;
    if ('followedByMe' in account && typeof account.followedByMe === 'boolean') {
      return account.followedByMe;
    }
    return list === 'following' || this.knownFollowingIdsState().has(account.id);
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

  isPartnerConnection(
    account: UserSummaryResponse | ConnectionUserResponse,
    list: ProfileConnectionList,
  ): boolean {
    return this.isFollowingConnection(account, list) && this.isFollowsMeConnection(account, list);
  }

  setConnectionFollowOverride(userId: string, followed: boolean): void {
    this.followOverridesState.update((prev): ReadonlyMap<string, boolean> => {
      const next = new Map(prev);
      next.set(userId, followed);
      return next;
    });
  }

  toggleConnectionFollow(account: UserSummaryResponse, nextFollow: boolean): void {
    if (this.followBusyIdsState().has(account.id) || account.id === this.me()?.id) return;
    this.setFollowBusy(account.id, true);
    const req$ = nextFollow ? this.usersApi.follow(account.id) : this.usersApi.unfollow(account.id);
    req$.pipe(finalize(() => this.setFollowBusy(account.id, false))).subscribe({
      next: () => {
        this.setConnectionFollowOverride(account.id, nextFollow);
        this.identity.adjustFollowingCount?.(nextFollow ? 1 : -1);
        this.identity.refreshSocialStats();
      },
      error: (err: unknown) => {
        if (!this.destroyRef.destroyed) {
          this.toast?.show(errorMessage(err, "Couldn't update follow."));
        }
      },
    });
  }

  openConnectionProfile(account: UserSummaryResponse): void {
    this.profilePreviews.loadPreview({
      userId: account.id,
      target: { kind: 'member' },
      currentUserId: this.me()?.id,
      destroyRef: this.destroyRef,
      onFollowChanged: (profileId, followed) =>
        this.setConnectionFollowOverride(profileId, followed),
      onReady: (data) => {
        openHostProfileDialog(this.dialog, data, () => {
          void this.router?.navigate(['/profile']);
        });
      },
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
        openHostProfileDialog(this.dialog, data, () => {
          void this.router?.navigate(['/profile']);
        });
      },
    });
  }

  unblock(id: string): void {
    if (this.unblockingIdsState().has(id)) return;
    this.setUnblocking(id, true);
    this.usersApi.unblock(id).subscribe({
      next: () => {
        this.setUnblocking(id, false);
        if (this.connectionList() === 'blocks') this.loadConnections('blocks');
      },
      error: (err: unknown) => {
        this.setUnblocking(id, false);
        if (!this.destroyRef.destroyed) {
          this.toast?.show(errorMessage(err, "Couldn't unblock."));
        }
      },
    });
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
      return of({ ok: false, error: 'Load your profile before adding a photo.' });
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
      return of({ ok: false, error: 'Load your profile before editing languages.' });
    }
    const primaryDraft = draftRows.find((row) => row.role === 'NATIVE' && row.isPrimaryNative);
    if (!primaryDraft) {
      return of({ ok: false, error: 'Keep one primary native language.' });
    }

    const operations: Observable<unknown>[] = [];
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
      map((): ProfileSaveResult => ({ ok: true, profile: this.me() ?? undefined })),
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
      if (res.ok) {
        this.toast?.show('Profile created.');
        void this.router?.navigate(['/rooms']);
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
          this.toast?.show('Profile created.');
          void this.router?.navigate(['/rooms']);
        }
      } else {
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
    this.syncSocialStats(false);
    this.loadConnections(list);
    if (this.destroyRef.destroyed) return;
    const ref = this.dialog.open<ProfileConnectionsDialog, ProfileConnectionsDialogData, void>(
      ProfileConnectionsDialog,
      {
        data: {
          store: this,
          mode: list === 'blocks' ? 'blocks' : 'social',
        },
        width: '460px',
        maxWidth: 'calc(100vw - 24px)',
        maxHeight: '88dvh',
      },
    );
    ref.afterClosed().subscribe(() => {
      if (!this.destroyRef.destroyed) {
        this.closeConnections();
      }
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

  private setFollowBusy(id: string, busy: boolean): void {
    this.followBusyIdsState.update((prev): ReadonlySet<string> => {
      const next = new Set(prev);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });
  }
}
