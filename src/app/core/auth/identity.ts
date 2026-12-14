import { isPlatformBrowser } from '@angular/common';
import {
  computed,
  DestroyRef,
  effect,
  inject,
  linkedSignal,
  PLATFORM_ID,
  Service,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AuthService } from '@auth0/auth0-angular';
import { catchError, finalize, map, type Observable, of, switchMap, throwError } from 'rxjs';
import { ApiError, errorMessage, isAuthSessionError } from '../http/http-error.interceptor';
import { AUTH0_API_SCOPES, SadaFM_USER_ID_CLAIM } from './auth.constants';
import { environment } from '../../../environments/environment';
import {
  LEARNING_LANGUAGE_LIMIT_MESSAGE,
  MAX_LEARNING_LANGUAGES,
  type AccountActionResult,
  type CreateProfileRequest,
  type LanguageMatrixResponse,
  type NewFollowerNotice,
  type ProfileLoadStatus,
  type ProfileSaveInput,
  type ProfileSaveResult,
  type SocialStatsResponse,
  type UpdateProfileRequest,
  type UserProfileResponse,
  type UserSummaryResponse,
} from './auth.models';
import { isTransientProfileError, sanitizeReturnUrl } from './auth.utils';
import { UsersApi } from './users-api';
import { SessionExpiryHandler } from '../http/session-expiry';
import { GoogleAnalyticsService } from '../services/google-analytics';
import { authFunnelProvider, GrafanaFaroService } from '../services/grafana-faro';
import { PushNotificationsService } from '../../features/notifications/data-access/push-notifications.service';

const ME_RETRY_DELAYS_MS: readonly number[] = [2000, 4000];

/**
 * sessionStorage key for the sign-in intent, set just before the Auth0
 * redirect and consumed once when the sign-in completes. It is what lets a
 * real sign-in be told apart from a session restored on page load (refresh
 * tokens flip isAuthenticated() true with no redirect and no intent).
 * Value is "<mode>:<Date.now()>" where mode is 'login' or 'signup'.
 */
const AUTH_INTENT_STORAGE_KEY = 'sadafm_auth_intent';
const AUTH_INTENT_MAX_AGE_MS = 15 * 60 * 1000;

function readAuthUserString(user: unknown, key: string): string | null {
  if (!user || typeof user !== 'object') return null;
  const value: unknown = Reflect.get(user, key);
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function buildProfilePatch(
  current: UserProfileResponse,
  input: ProfileSaveInput,
): UpdateProfileRequest {
  const currentNativeBase = current.nativeLanguage.split('-')[0]?.toLowerCase() ?? '';
  const nextNative =
    input.nativeLanguage.toLowerCase() === currentNativeBase
      ? current.nativeLanguage
      : input.nativeLanguage;

  const currentLearning = current.learningLanguages[0]?.languageCode ?? null;
  const currentLearningBase = currentLearning?.split('-')[0]?.toLowerCase() ?? null;
  const nextLearning =
    currentLearning && input.learningLanguage?.toLowerCase() === currentLearningBase
      ? currentLearning
      : input.learningLanguage;

  const trimmedUsername = input.username?.trim() ?? '';
  const displayName = input.displayName.trim();
  const bio = input.bio.trim();

  return {
    ...(trimmedUsername && trimmedUsername !== current.username
      ? { username: trimmedUsername }
      : {}),
    ...(displayName && displayName !== current.displayName ? { displayName } : {}),
    ...(input.gender !== current.gender ? { gender: input.gender } : {}),
    ...(bio !== (current.bio ?? '') ? { bio } : {}),
    ...(nextNative !== current.nativeLanguage ? { nativeLanguage: nextNative } : {}),
    ...(nextLearning !== currentLearning
      ? {
          learningLanguages: [
            ...(nextLearning
              ? [
                  current.learningLanguages.find(
                    (entry) => entry.languageCode === nextLearning,
                  ) ?? {
                    languageCode: nextLearning,
                  },
                ]
              : []),
            ...current.learningLanguages
              .slice(1)
              .filter(
                (entry) => entry.languageCode !== nextLearning && entry.languageCode !== nextNative,
              ),
          ],
        }
      : {}),
    ...(input.countryCode !== undefined && (input.countryCode ?? '') !== (current.countryCode ?? '')
      ? { countryCode: input.countryCode ?? '' }
      : {}),
    ...(input.avatarUrl !== undefined && input.avatarUrl !== current.avatarUrl
      ? { avatarUrl: input.avatarUrl ?? '' }
      : {}),
  };
}

@Service()
export class IdentityStore {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService, { optional: true });
  private readonly usersApi = inject(UsersApi);
  private readonly sessionExpiry = inject(SessionExpiryHandler);
  private readonly analytics = inject(GoogleAnalyticsService);
  private readonly faro = inject(GrafanaFaroService, { optional: true });
  private readonly pushNotifications = inject(PushNotificationsService, { optional: true });

  readonly isLoading = this.auth
    ? toSignal(this.auth.isLoading$, { initialValue: isPlatformBrowser(this.platformId) })
    : signal(false).asReadonly();
  readonly isAuthenticated = this.auth
    ? toSignal(this.auth.isAuthenticated$, { initialValue: false })
    : signal(false).asReadonly();
  readonly authUser = this.auth
    ? toSignal(this.auth.user$, { initialValue: null })
    : signal<null>(null).asReadonly();
  private readonly authErrorSignal = this.auth
    ? toSignal(this.auth.error$, { initialValue: null })
    : signal<null>(null).asReadonly();

  private readonly signInErrorState = signal<string | null>(null);

  readonly authError = computed<string | null>(() => {
    const local = this.signInErrorState();
    if (local) return local;
    const err = this.authErrorSignal();
    return err ? errorMessage(err, "Sign-in didn't go through. Try again.") : null;
  });

  private readonly meEnabled = computed(
    () => isPlatformBrowser(this.platformId) && !this.isLoading() && this.isAuthenticated(),
  );
  private readonly meResource = this.usersApi.meResource(() => this.meEnabled());

  private readonly meRetryCount = signal(0);
  private readonly meRetryingState = signal(false);
  readonly meRetrying = this.meRetryingState.asReadonly();
  private meRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private lastRetriedError: unknown = null;

  private readonly meState = linkedSignal<
    { signedIn: boolean; profile: UserProfileResponse | undefined },
    UserProfileResponse | null
  >({
    source: () => ({
      signedIn: this.isAuthenticated(),
      profile: this.meResource.hasValue() ? this.meResource.value() : undefined,
    }),
    computation: ({ signedIn, profile }, previous) => {
      if (!signedIn) return null;
      return profile !== undefined ? profile : (previous?.value ?? null);
    },
  });
  readonly me = this.meState.asReadonly();

  readonly socialStats = computed<SocialStatsResponse | undefined>(
    () => this.me()?.socialStats ?? undefined,
  );

  readonly displayNameFallback = computed<string>(() => {
    const profileName = this.me()?.displayName?.trim();
    if (profileName) return profileName;
    const user = this.authUser();
    return (
      readAuthUserString(user, 'name') ??
      readAuthUserString(user, 'nickname') ??
      'Account'
    );
  });

  readonly profileStatus = computed<ProfileLoadStatus>(() => {
    if (this.me() !== null) return 'ready';
    if (!this.isAuthenticated()) return 'unauthenticated';
    if (this.meResource.isLoading() || this.meRetryingState()) return 'loading';
    const err = this.meResource.error();
    if (err instanceof ApiError && err.type === 'urn:SadaFM:user:problem:user-not-found') {
      return 'missing';
    }
    return err ? 'error' : 'loading';
  });

  readonly profileError = computed<string | null>(() => {
    if (this.profileStatus() !== 'error') return null;
    const err = this.meResource.error();
    return err ? errorMessage(err, "Couldn't load your profile.") : null;
  });

  private readonly savingProfileState = signal(false);
  readonly savingProfile = this.savingProfileState.asReadonly();

  private readonly deletingAccountState = signal(false);
  readonly deletingAccount = this.deletingAccountState.asReadonly();

  private readonly newFollowerNoticesState = signal<readonly NewFollowerNotice[]>([]);
  readonly newFollowerNotices = this.newFollowerNoticesState.asReadonly();
  private readonly followerNoticeAckHandlers = new Set<() => void>();
  private statsSnapshotInFlight = false;

  private readonly directoryCache = signal<ReadonlyMap<string, UserSummaryResponse>>(new Map());
  private readonly inFlightBatchIds = new Set<string>();

  readonly userDirectory = computed<ReadonlyMap<string, UserSummaryResponse>>(() => {
    const cache = this.directoryCache();
    const profile = this.me();
    if (!profile || cache.get(profile.id) === profile) return cache;
    const next = new Map(cache);
    next.set(profile.id, profile);
    return next;
  });

  readonly userId = computed<string | null>(() => {
    const profileId = this.me()?.id;
    if (profileId) return profileId;
    const user = this.authUser();
    const claimId: unknown =
      user && typeof user === 'object' ? Reflect.get(user, SadaFM_USER_ID_CLAIM) : null;
    return typeof claimId === 'string' && claimId.length > 0 ? claimId : null;
  });

  readonly hasProfile = computed(() => this.profileStatus() === 'ready' && this.me() !== null);
  readonly needsOnboarding = computed(
    () =>
      this.isAuthenticated() &&
      (this.profileStatus() === 'missing' || (this.me() !== null && !this.me()?.gender)),
  );

  constructor() {
    let wasAuthenticated = false;
    effect(() => {
      const signedIn = this.isAuthenticated();
      if (!wasAuthenticated && signedIn) {
        this.trackSignIn();
      }
      if (wasAuthenticated && !signedIn) {
        this.clearCachedState();
      }
      wasAuthenticated = signedIn;
    });
    let lastAuthError: unknown = null;
    effect(() => {
      const err = this.authErrorSignal();
      if (err && err !== lastAuthError) {
        lastAuthError = err;
        // Category only, never the Auth0 message text (may contain PII).
        const rawCode: unknown =
          typeof err === 'object' ? Reflect.get(err, 'error') : null;
        const code =
          typeof rawCode === 'string' && /^[a-z0-9_-]{1,40}$/.test(rawCode)
            ? rawCode
            : isAuthSessionError(err)
              ? 'session_expired'
              : 'auth_error';
        // Consume the intent once and reuse it for both funnels: its mode
        // (login|signup, never anything user-typed) is the only extra
        // context, and its presence is what marks a real sign-in attempt.
        // Peek, do not consume: a transient callback failure followed by
        // "Try again" must still report login/sign_up on the eventual
        // success. trackSignIn consumes the intent; it expires by age
        // if the user never completes sign-in.
        const intentMode = this.peekAuthIntent();
        this.analytics.sendEvent('sign_in_failed', {
          reason: code,
          ...(intentMode ? { auth_intent: intentMode } : {}),
        });
        // Faro funnel failure only for an actual sign-in attempt (fresh
        // intent recorded in signIn), so a session expiring on page load
        // does not count as a funnel drop-off. Provider is unknown here:
        // the error carries no connection, and none was requested.
        if (intentMode) {
          this.faro?.trackAuthFunnel('failure', 'unknown');
        }
      }
      if (err && isAuthSessionError(err)) {
        this.clearCachedState();
        this.sessionExpiry.handle();
      }
    });
    effect(() => {
      const profile = this.me();
      if (!profile) return;
      const learning = profile.learningLanguages[0];
      const props: Record<string, string> = {};
      if (profile.nativeLanguage) props['native_language'] = profile.nativeLanguage;
      if (learning?.languageCode) props['target_language'] = learning.languageCode;
      if (learning?.proficiencyLevel) {
        props['level'] = learning.proficiencyLevel.toLowerCase();
      }
      if (Object.keys(props).length > 0) this.analytics.setUserProperties(props);
    });
    // Bounded funnel user properties, derived only from auth/profile state
    // already in this store (no PII, no ids). Transient loading/error
    // profile states set nothing, so a slow /me never overwrites a known
    // state with a guess. speaker_state is deliberately not set here: this
    // store has no mic/stage signal, so it belongs to the room seam.
    effect(() => {
      if (this.isLoading()) return;
      const props: Record<string, string> = {};
      if (!this.isAuthenticated()) {
        props['onboarding_state'] = 'unauthenticated';
        props['activation_state'] = 'not_activated';
      } else {
        const provider = authFunnelProvider(readAuthUserString(this.authUser(), 'sub'));
        if (provider !== 'unknown') props['auth_provider'] = provider;
        if (this.needsOnboarding()) {
          props['onboarding_state'] = 'needs_onboarding';
          props['activation_state'] = 'profile_incomplete';
        } else if (this.hasProfile()) {
          props['onboarding_state'] = 'complete';
          props['activation_state'] =
            (this.me()?.socialStats?.followingCount ?? 0) > 0 ? 'connected' : 'profile_complete';
        }
      }
      if (Object.keys(props).length > 0) this.analytics.setUserProperties(props);
    });
    effect(() => {
      const enabled = this.meEnabled();
      const loaded = this.me() !== null;
      const loading = this.meResource.isLoading();
      const err = this.meResource.error();
      untracked(() => {
        if (!enabled || loaded) {
          this.resetMeRetry();
          return;
        }
        if (loading || !err || err === this.lastRetriedError) return;
        if (!isTransientProfileError(err)) {
          this.cancelMeRetryTimer();
          return;
        }
        const attempt = this.meRetryCount();
        const delay = ME_RETRY_DELAYS_MS[attempt];
        if (delay === undefined) {
          this.meRetryingState.set(false);
          return;
        }
        this.lastRetriedError = err;
        this.meRetryCount.set(attempt + 1);
        this.meRetryingState.set(true);
        this.cancelMeRetryTimer();
        this.meRetryTimer = setTimeout(() => {
          this.meRetryTimer = null;
          this.meRetryingState.set(false);
          if (this.meEnabled() && this.me() === null) {
            this.meResource.reload();
          }
        }, delay);
      });
    });
    this.destroyRef.onDestroy(() => this.cancelMeRetryTimer());
  }

  /**
   * Report a completed sign-in to GA4. Only fires when a sign-in intent was
   * recorded just before the Auth0 redirect (see signIn), so a session
   * restored from refresh tokens on page load is not counted as a sign-in.
   * New vs returning is best-effort: Auth0 sets created_at and updated_at
   * together at registration, so an account whose two timestamps are within
   * 10 minutes is treated as a fresh sign_up; when the claims are not
   * available yet, the mode the user clicked ('signup' vs 'login') decides.
   */
  /**
   * Consume the sign-in intent recorded in signIn. Returns the mode when a
   * fresh intent was present, null otherwise (session restore, stale
   * intent, storage unavailable).
   */
  private peekAuthIntent(): string | null {
    if (!isPlatformBrowser(this.platformId)) return null;
    let intent: string | null = null;
    try {
      intent = window.sessionStorage.getItem(AUTH_INTENT_STORAGE_KEY);
    } catch {
      return null;
    }
    if (!intent) return null;
    const [mode, atRaw] = intent.split(':');
    const ageMs = Date.now() - Number(atRaw ?? 0);
    if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs > AUTH_INTENT_MAX_AGE_MS) return null;
    return mode ?? null;
  }

  private consumeAuthIntent(): string | null {
    const mode = this.peekAuthIntent();
    try {
      window.sessionStorage.removeItem(AUTH_INTENT_STORAGE_KEY);
    } catch {
      // Storage unavailable — peek already returned null in that case.
    }
    return mode;
  }

  private trackSignIn(): void {
    const mode = this.consumeAuthIntent();
    if (!mode) return;

    const user = this.authUser();
    const createdMs = Date.parse(readAuthUserString(user, 'created_at') ?? '');
    const updatedMs = Date.parse(readAuthUserString(user, 'updated_at') ?? '');
    let eventName: string;
    if (Number.isFinite(createdMs) && Number.isFinite(updatedMs)) {
      eventName = updatedMs - createdMs <= 10 * 60 * 1000 ? 'sign_up' : 'login';
    } else {
      eventName = mode === 'signup' ? 'sign_up' : 'login';
    }
    // Bounded provider from the sub prefix only (google-oauth2|... ->
    // google, auth0|... -> password, anything else -> other, no sub ->
    // unknown). The sub itself never leaves the browser, and the method is
    // the provider the user actually used — never hardcoded.
    const provider = authFunnelProvider(readAuthUserString(user, 'sub'));
    this.analytics.sendEvent(eventName, { method: provider });
    if (provider !== 'unknown') {
      this.analytics.setUserProperties({ auth_provider: provider });
    }
    this.faro?.trackAuthFunnel('success', provider);
  }

  loadMe(): void {
    this.resetMeRetry();
    if (this.meEnabled()) {
      this.meResource.reload();
    }
  }

  setProfile(profile: UserProfileResponse | null): void {
    this.meState.set(profile);
  }

  applyLanguageMatrix(matrix: LanguageMatrixResponse): void {
    this.meState.update((profile): UserProfileResponse | null =>
      profile?.id === matrix.userId
        ? {
            ...profile,
            nativeLanguages: matrix.nativeLanguages,
            learningLanguages: matrix.learningLanguages,
            dailyDiscovery: undefined,
          }
        : profile,
    );
  }

  refreshSocialStats(): void {
    this.loadMe();
  }

  adjustFollowingCount(delta: number): void {
    if (!delta) return;
    this.meState.update((profile): UserProfileResponse | null => {
      if (!profile) return profile;
      const current = profile.socialStats ?? {
        followerCount: 0,
        followingCount: 0,
        followedByMe: false,
        followsMe: false,
      };
      return {
        ...profile,
        socialStats: {
          ...current,
          followingCount: Math.max(0, current.followingCount + delta),
        },
      };
    });
  }

  syncSocialStatsSnapshot(): void {
    if (!this.meEnabled() || this.statsSnapshotInFlight) return;
    const userId = this.me()?.id;
    if (!userId) {
      this.loadMe();
      return;
    }
    this.statsSnapshotInFlight = true;
    this.usersApi
      .getSocialStats(userId)
      .pipe(
        finalize(() => {
          this.statsSnapshotInFlight = false;
        }),
      )
      .subscribe({
        next: (stats) => {
          this.meState.update((profile): UserProfileResponse | null => {
            if (!profile || profile.id !== userId) return profile;
            const prev = profile.socialStats;
            if (
              prev &&
              prev.followerCount === stats.followerCount &&
              prev.followingCount === stats.followingCount &&
              prev.followedByMe === stats.followedByMe &&
              prev.followsMe === stats.followsMe
            ) {
              return profile;
            }
            return { ...profile, socialStats: stats };
          });
        },
        error: () => {
          // Non-fatal: the next focus or interval sync will retry cleanly.
        },
      });
  }

  syncNewFollowerNotices(notices: readonly NewFollowerNotice[]): void {
    this.newFollowerNoticesState.set(notices);
  }

  registerFollowerNoticeAckHandler(handler: () => void): () => void {
    this.followerNoticeAckHandlers.add(handler);
    return () => {
      this.followerNoticeAckHandlers.delete(handler);
    };
  }

  acknowledgeNewFollowerNotices(): void {
    for (const handler of this.followerNoticeAckHandlers) {
      handler();
    }
  }

  patchMe(patch: UpdateProfileRequest): Observable<UserProfileResponse> {
    const current = this.me();
    return this.usersApi.updateMe(patch).pipe(
      map((updated) => {
        const merged = this.withPreservedSocialStats(current, updated);
        this.meState.set(merged);
        return merged;
      }),
    );
  }

  uploadAvatar(avatarBlob: Blob, onDone?: (result: ProfileSaveResult) => void): void {
    if (this.savingProfileState()) {
      onDone?.({ ok: false, error: 'Still saving your profile.' });
      return;
    }
    if (!this.hasProfile()) {
      onDone?.({ ok: false, error: 'Load your profile before adding a photo.' });
      return;
    }

    this.savingProfileState.set(true);
    const current = this.me();
    this.usersApi
      .uploadAvatar(avatarBlob)
      .pipe(
        map((updated) => this.withPreservedSocialStats(current, updated)),
        finalize(() => this.savingProfileState.set(false)),
      )
      .subscribe({
        next: (saved) => {
          this.meState.set(saved);
          onDone?.({ ok: true, profile: saved });
        },
        error: (err: unknown) => {
          onDone?.({
            ok: false,
            error: errorMessage(err, "Couldn't upload photo."),
            ...(err instanceof ApiError ? { errorType: err.type } : {}),
          });
        },
      });
  }

  saveProfile(
    input: ProfileSaveInput,
    avatarBlob?: Blob | null,
    onDone?: (result: ProfileSaveResult) => void,
  ): void {
    if (this.savingProfileState()) {
      onDone?.({ ok: false, error: 'Still saving your profile.' });
      return;
    }
    if (!this.hasProfile() && !this.needsOnboarding()) {
      onDone?.({ ok: false, error: 'Load your profile before making changes.' });
      return;
    }

    if ((input.learningLanguages?.length ?? 0) > MAX_LEARNING_LANGUAGES) {
      onDone?.({ ok: false, error: LEARNING_LANGUAGE_LIMIT_MESSAGE });
      return;
    }

    this.savingProfileState.set(true);
    const current = this.me();
    // Captured before the save: completing onboarding through this central
    // path (new profile, or an existing profile still missing gender) is
    // the one profile_completed seam for both createProfile and the
    // profile-edit save. A plain edit of a complete profile is not a
    // completion and fires none of these.
    const wasOnboarding = this.needsOnboarding();
    let avatarUploadFailed = false;

    const save$ = (
      current ? this.updateExistingProfile(current, input) : this.createInitialProfile(input)
    ).pipe(
      map((saved) => this.withPreservedSocialStats(current, saved)),
      switchMap((saved) => {
        if (!avatarBlob) return of(saved);
        // Keep onboarding mounted until the optional upload settles. A photo
        // failure must not turn an already-created profile into a failed signup.
        if (!wasOnboarding) this.meState.set(saved);
        return this.usersApi.uploadAvatar(avatarBlob).pipe(
          map((updated) => this.withPreservedSocialStats(current, updated)),
          catchError((err: unknown) => {
            if (!wasOnboarding) return throwError(() => err);
            avatarUploadFailed = true;
            return of(saved);
          }),
        );
      }),
      finalize(() => this.savingProfileState.set(false)),
    );

    save$.subscribe({
      next: (saved) => {
        this.meState.set(saved);
        if (wasOnboarding) {
          // profile_setup is the only onboarding step identifiable in this
          // seam — there is no multi-step sequence here to report finer
          // steps from. Bounded params only, nothing from the form input.
          this.analytics.sendEvent('onboarding_step_completed', {
            step_name: 'profile_setup',
          });
          this.analytics.sendEvent('profile_completed', {
            source: current ? 'existing_profile' : 'new_profile',
          });
          this.analytics.sendEvent('tutorial_complete');
          this.analytics.setUserProperties({
            onboarding_state: 'complete',
            activation_state:
              (saved.socialStats?.followingCount ?? 0) > 0 ? 'connected' : 'profile_complete',
          });
        }
        onDone?.({ ok: true, profile: saved, ...(avatarUploadFailed ? { avatarUploadFailed } : {}) });
      },
      error: (err: unknown) => {
        onDone?.({
          ok: false,
          error: errorMessage(err, "Couldn't save profile."),
          ...(err instanceof ApiError ? { errorType: err.type } : {}),
        });
      },
    });
  }

  private withPreservedSocialStats(
    current: UserProfileResponse | null,
    profile: UserProfileResponse,
  ): UserProfileResponse {
    return profile.socialStats !== undefined
      ? profile
      : current?.socialStats
        ? { ...profile, socialStats: current.socialStats }
        : profile;
  }

  deleteAccount(onDone?: (result: AccountActionResult) => void): void {
    if (this.deletingAccountState()) {
      onDone?.({ ok: false, error: 'Already deleting your account.' });
      return;
    }
    this.deletingAccountState.set(true);
    this.usersApi
      .deleteMe()
      .pipe(finalize(() => this.deletingAccountState.set(false)))
      .subscribe({
        next: () => {
          this.clearCachedState();
          this.signOut();
          onDone?.({ ok: true });
        },
        error: (err: unknown) => {
          onDone?.({ ok: false, error: errorMessage(err, "Couldn't delete account.") });
        },
      });
  }

  signIn(mode: 'login' | 'signup' = 'login', targetPath = '/rooms'): void {
    // Never gate an explicit sign-in click on the background session check:
    // checkSession can sit in the silent-auth iframe for seconds, and the
    // click must still redirect.
    if (!this.auth || !isPlatformBrowser(this.platformId)) return;
    this.sessionExpiry.clear();
    // Record the intent so the sign-in can be reported once the redirect
    // returns (see trackSignIn). Session restores on page load set no intent.
    try {
      window.sessionStorage.setItem(AUTH_INTENT_STORAGE_KEY, `${mode}:${Date.now()}`);
    } catch {
      // storage unavailable — the sign-in simply goes untracked
    }
    // Funnel start. Provider is honestly 'unknown': no connection parameter
    // is sent, so the user picks Google vs password on Auth0's hosted page
    // and this seam cannot know which. Best-effort delivery -- the redirect
    // navigation follows immediately, so verify the start events land in
    // Grafana after deploy (see NOTES).
    this.faro?.trackAuthFunnel('start', 'unknown');
    // GA4 funnel start, same honesty rule: method is 'unknown' because no
    // connection is requested and the user picks Google vs password on
    // Auth0's hosted page; the real provider lands on sign_up/login. The
    // collect POST uses keepalive, so it survives the redirect navigation
    // best-effort (verify auth_started lands after deploy, like Faro).
    // auth_intent is the clicked mode only — no return path, which can
    // carry room/profile ids.
    this.analytics.sendEvent('auth_started', { method: 'unknown', auth_intent: mode });
    const safeTarget = sanitizeReturnUrl(targetPath, '/rooms');
    this.signInErrorState.set(null);
    let fallbackStarted = false;
    const fallback = (): void => {
      if (fallbackStarted) return;
      fallbackStarted = true;
      void this.directAuthorizeRedirect(mode, safeTarget).catch(() => {
        this.signInErrorState.set(
          "Sign-in didn't start. Check your connection, hard-refresh the page, and try again.",
        );
      });
    };
    // loginWithRedirect can hang before navigation (DPoP key/thumbprint or
    // silent-auth state on some origins/browsers) and its error was
    // swallowed, leaving a dead Sign in button. If we are still here after
    // a few seconds, or it errors, go to Auth0 directly.
    const timer = window.setTimeout(fallback, 3500);
    try {
      const redirect$ = this.auth.loginWithRedirect({
        appState: { target: safeTarget },
        ...(mode === 'signup' ? { authorizationParams: { screen_hint: 'signup' } } : {}),
      });
      redirect$?.subscribe?.({
        error: () => {
          window.clearTimeout(timer);
          fallback();
        },
      });
    } catch {
      window.clearTimeout(timer);
      fallback();
    }
  }

  /**
   * Direct Auth0 /authorize redirect with PKCE, replicating the SDK's
   * transaction cookie (a0.spajs.txs.<clientId>) so handleRedirectCallback
   * on return can exchange the code. redirect_uri is the current origin,
   * so jtalk-mocha.vercel.app, sadafm.com and www all work with their own
   * allowed callback. No dpop_jkt is sent: this path exists precisely
   * because DPoP preparation may be what hung.
   */
  private async directAuthorizeRedirect(
    mode: 'login' | 'signup',
    safeTarget: string,
  ): Promise<void> {
    const { domain, clientId, audience } = environment.auth0;
    if (!domain || !clientId || domain.startsWith('YOUR_')) {
      throw new Error('Auth0 is not configured');
    }
    const random = (): string => {
      const bytes = new Uint8Array(32);
      window.crypto.getRandomValues(bytes);
      return btoa(String.fromCharCode(...bytes))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
    };
    const state = random();
    const nonce = random();
    const codeVerifier = random();
    const digest = await window.crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(codeVerifier),
    );
    const codeChallenge = btoa(String.fromCharCode(...new Uint8Array(digest)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    const redirectUri = window.location.origin;
    const transaction = {
      nonce,
      code_verifier: codeVerifier,
      scope: AUTH0_API_SCOPES,
      audience,
      redirect_uri: redirectUri,
      state,
      appState: { target: safeTarget },
      response_type: 'code',
    };
    const cookieValue = encodeURIComponent(JSON.stringify(transaction));
    const secure = window.location.protocol === 'https:' ? '; Secure; SameSite=None' : '';
    const expires = new Date(Date.now() + 24 * 60 * 60 * 1000).toUTCString();
    document.cookie = `a0.spajs.txs.${clientId}=${cookieValue}; Path=/; Expires=${expires}${secure}`;
    document.cookie = `_legacy_a0.spajs.txs.${clientId}=${cookieValue}; Path=/; Expires=${expires}${secure}`;
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      redirect_uri: redirectUri,
      audience,
      scope: AUTH0_API_SCOPES,
      state,
      nonce,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      ...(mode === 'signup' ? { screen_hint: 'signup' } : {}),
    });
    window.location.assign(`https://${domain}/authorize?${params.toString()}`);
  }

  signOut(): void {
    const auth = this.auth;
    const isBrowser = isPlatformBrowser(this.platformId);
    const cleanup = this.pushNotifications
      ? Promise.race([
          this.pushNotifications.unsubscribeOnLogout(),
          new Promise<void>((resolve) => setTimeout(resolve, 1500)),
        ])
      : Promise.resolve();

    void cleanup.finally(() => {
      this.clearCachedState();
      if (!auth || !isBrowser) return;
      auth.logout({ logoutParams: { returnTo: window.location.origin } }).subscribe({
        error: () => window.location.assign('/'),
      });
    });
  }

  private clearCachedState(): void {
    this.analytics.clearUserProperties();
    this.resetMeRetry();
    this.meState.set(null);
    this.newFollowerNoticesState.set([]);
    this.directoryCache.set(new Map());
    this.inFlightBatchIds.clear();
    this.statsSnapshotInFlight = false;
  }

  private cancelMeRetryTimer(): void {
    if (this.meRetryTimer !== null) {
      clearTimeout(this.meRetryTimer);
      this.meRetryTimer = null;
    }
  }

  private resetMeRetry(): void {
    this.cancelMeRetryTimer();
    this.meRetryCount.set(0);
    this.meRetryingState.set(false);
    this.lastRetriedError = null;
  }

  resolveUsers(ids: readonly string[], force = false): void {
    if (!this.isAuthenticated() || ids.length === 0) return;

    const currentMap = this.userDirectory();
    const missing = Array.from(
      new Set(
        ids.filter(
          (id) => id && !this.inFlightBatchIds.has(id) && (force || !currentMap.has(id)),
        ),
      ),
    );
    if (missing.length === 0) return;

    for (const id of missing) {
      this.inFlightBatchIds.add(id);
    }

    for (let i = 0; i < missing.length; i += 500) {
      const chunk = missing.slice(i, i + 500);
      this.usersApi
        .getBatch(chunk)
        .pipe(
          finalize(() => {
            for (const id of chunk) this.inFlightBatchIds.delete(id);
          }),
        )
        .subscribe({
          next: (summaries) => this.mergeUserSummaries(summaries),
          error: () => {
            // Non-fatal: fallback display names remain until the next lookup.
          },
        });
    }
  }

  mergeUserSummaries(summaries: readonly UserSummaryResponse[]): void {
    if (summaries.length === 0) return;
    this.directoryCache.update((existing): ReadonlyMap<string, UserSummaryResponse> => {
      const next = new Map(existing);
      for (const user of summaries) next.set(user.id, user);
      return next;
    });
  }

  updateCachedAvatar(userId: string, avatarUrl: string): void {
    this.updateCachedProfile(userId, { avatarUrl });
  }

  updateCachedProfile(
    userId: string,
    patch: { readonly avatarUrl?: string | null; readonly displayName?: string | null },
  ): void {
    const nextAvatar = patch.avatarUrl !== undefined ? patch.avatarUrl : undefined;
    const nextName = patch.displayName?.trim() ? patch.displayName.trim() : undefined;
    if (nextAvatar === undefined && nextName === undefined) return;

    if (this.me()?.id === userId) {
      this.meState.update((profile): UserProfileResponse | null =>
        profile
          ? {
              ...profile,
              ...(nextAvatar !== undefined ? { avatarUrl: nextAvatar } : {}),
              ...(nextName !== undefined ? { displayName: nextName } : {}),
            }
          : profile,
      );
    }
    this.directoryCache.update((existing): ReadonlyMap<string, UserSummaryResponse> => {
      const current = existing.get(userId);
      if (!current) return existing;
      return new Map(existing).set(userId, {
        ...current,
        ...(nextAvatar !== undefined ? { avatarUrl: nextAvatar } : {}),
        ...(nextName !== undefined ? { displayName: nextName } : {}),
      });
    });
  }

  private createInitialProfile(input: ProfileSaveInput): Observable<UserProfileResponse> {
    const trimmedUsername = input.username?.trim() ?? '';
    const learningList =
      input.learningLanguages && input.learningLanguages.length > 0
        ? input.learningLanguages
        : input.learningLanguage
          ? [{ languageCode: input.learningLanguage }]
          : undefined;
    const createReq: CreateProfileRequest = {
      ...(trimmedUsername ? { username: trimmedUsername } : {}),
      displayName: input.displayName.trim(),
      nativeLanguage: input.nativeLanguage,
      gender: input.gender,
      ...(learningList ? { learningLanguages: learningList } : {}),
      ...(input.bio.trim() ? { bio: input.bio.trim() } : {}),
      ...(input.avatarUrl ? { avatarUrl: input.avatarUrl } : {}),
      ...(input.countryCode ? { countryCode: input.countryCode } : {}),
      ...(input.interests?.length ? { interests: input.interests } : {}),
      ...(input.learningObjectives?.length ? { learningObjectives: input.learningObjectives } : {}),
      ...(input.availability?.length ? { availability: input.availability, timezone: input.timezone } : {}),
    };
    return this.usersApi.createMe(createReq).pipe(
      catchError((err: unknown) => {
        if (
          err instanceof ApiError &&
          err.type === 'urn:SadaFM:user:problem:profile-already-exists'
        ) {
          this.loadMe();
        }
        return throwError(() => err);
      }),
    );
  }

  private updateExistingProfile(
    current: UserProfileResponse,
    input: ProfileSaveInput,
  ): Observable<UserProfileResponse> {
    const patch = buildProfilePatch(current, input);
    return Object.keys(patch).length > 0 ? this.usersApi.updateMe(patch) : of(current);
  }
}
