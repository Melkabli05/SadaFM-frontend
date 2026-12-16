import { isPlatformBrowser } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import {
  computed,
  DestroyRef,
  effect,
  inject,
  linkedSignal,
  PLATFORM_ID,
  Service,
  signal,
} from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  catchError,
  concatMap,
  debounceTime,
  EMPTY,
  fromEvent,
  map,
  merge,
  Subject,
  tap,
} from 'rxjs';
import { UI_LANGUAGE_STORAGE_KEY } from '../../shared/constants/storage-keys.constants';
import { IdentityStore } from '../auth/identity';
import { API_BASE_URL } from '../http/api-base-url.token';
import { BrowserStorage } from '../services/browser-storage';
import { ThemeService } from '../services/theme';
import { ToastNotifier } from '../services/toast-notifier';
import type { EngagementPreferenceCategoryId } from './engagement-preference-categories';

interface QuietHours {
  readonly start: string;
  readonly end: string;
  readonly timezone: string;
}

export type MessagingContactPolicy = 'OFF' | 'MUTUALS' | 'ALLOW_REQUESTS';

export interface UserPreferences {
  readonly theme: 'SYSTEM' | 'LIGHT' | 'DARK';
  readonly uiLanguage: 'en' | 'fr' | 'ar';
  readonly roomLanguages: readonly string[];
  readonly notifications: {
    readonly hostWentLive: boolean;
    readonly roomDirectInvite: boolean;
    readonly commentMentions: boolean;
    readonly commentReply: boolean;
    readonly newFollower: boolean;
    readonly stageHandRaiseSound: boolean;
    readonly stageHandRaiseVibration: boolean;
    readonly privateMessages: boolean;
    readonly messageRequests: boolean;
    readonly messagePreviews: boolean;
    readonly messageSounds: boolean;
    readonly quietHours?: QuietHours | null;
  };
  readonly privacy: {
    readonly allowRoomInvites: 'EVERYONE' | 'FOLLOWING' | 'NOBODY';
    readonly showOnlineStatus: boolean;
    // Omitted by older user-service revisions during staggered releases.
    readonly messagingContactPolicy?: MessagingContactPolicy;
  };
  readonly engagement: {
    readonly personalizationEnabled: boolean;
    readonly preferredCategories: readonly EngagementPreferenceCategoryId[];
  };
}

export type PreferencesPatch = Partial<
  Omit<UserPreferences, 'notifications' | 'privacy' | 'engagement'>
> & {
  readonly notifications?: Partial<UserPreferences['notifications']>;
  readonly privacy?: Partial<UserPreferences['privacy']>;
  readonly engagement?: Partial<UserPreferences['engagement']>;
};

type PreferencesResponse = Omit<
  UserPreferences,
  'roomLanguages' | 'notifications' | 'engagement'
> & {
  readonly roomLanguages?: readonly string[] | null;
  readonly notifications: Omit<
    UserPreferences['notifications'],
    | 'commentReply'
    | 'stageHandRaiseSound'
    | 'stageHandRaiseVibration'
    | 'privateMessages'
    | 'messageRequests'
    | 'messagePreviews'
    | 'messageSounds'
  > & {
    // Absent on preferences saved before the Mentions/Replies split:
    // inherit the old combined Mentions & replies value.
    readonly commentReply?: boolean | null;
    readonly stageHandRaiseSound?: boolean | null;
    readonly stageHandRaiseVibration?: boolean | null;
    readonly privateMessages?: boolean | null;
    readonly messageRequests?: boolean | null;
    readonly messagePreviews?: boolean | null;
    readonly messageSounds?: boolean | null;
  };
  readonly engagement?: Partial<UserPreferences['engagement']> | null;
};

function normalizePreferences(response: PreferencesResponse): UserPreferences {
  return {
    ...response,
    roomLanguages: response.roomLanguages ?? [],
    engagement: {
      personalizationEnabled: response.engagement?.personalizationEnabled ?? false,
      preferredCategories: response.engagement?.preferredCategories ?? [],
    },
    notifications: {
      ...response.notifications,
      commentReply: response.notifications.commentReply ?? response.notifications.commentMentions,
      stageHandRaiseSound: response.notifications.stageHandRaiseSound ?? true,
      stageHandRaiseVibration: response.notifications.stageHandRaiseVibration ?? false,
      privateMessages: response.notifications.privateMessages ?? true,
      messageRequests: response.notifications.messageRequests ?? true,
      messagePreviews: response.notifications.messagePreviews ?? false,
      messageSounds: response.notifications.messageSounds ?? false,
    },
  };
}

function mergePatch(first: PreferencesPatch, second: PreferencesPatch): PreferencesPatch {
  return {
    ...first,
    ...second,
    ...(second.notifications && {
      notifications: { ...first.notifications, ...second.notifications },
    }),
    ...(second.privacy && { privacy: { ...first.privacy, ...second.privacy } }),
    ...(second.engagement && { engagement: { ...first.engagement, ...second.engagement } }),
  };
}

@Service()
export class PreferencesStore {
  private readonly identity = inject(IdentityStore);
  private readonly http = inject(HttpClient);
  private readonly theme = inject(ThemeService);
  private readonly toast = inject(ToastNotifier);
  private readonly storage = inject(BrowserStorage);
  private readonly destroyRef = inject(DestroyRef);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly api = inject(API_BASE_URL);
  private readonly url = `${this.api}/v1/users/me/preferences`;
  private readonly legacyMessagingUrl = `${this.api}/v1/conversations/privacy`;
  private readonly privacyPanel = signal(false);
  private readonly owner = computed(() =>
    this.browser && this.identity.isAuthenticated() ? this.identity.me()?.id : undefined,
  );
  private readonly resource = httpResource<UserPreferences>(
    () => (this.owner() ? { url: this.url, cache: 'no-cache', transferCache: false } : undefined),
    { parse: (response: unknown) => normalizePreferences(response as PreferencesResponse) },
  );
  private readonly saved = linkedSignal({
    source: () => ({
      owner: this.owner(),
      value: this.resource.hasValue() ? this.resource.value() : undefined,
    }),
    computation: ({ owner, value }, previous): UserPreferences | undefined =>
      value ?? (owner && previous && owner === previous.source.owner ? previous.value : undefined),
  });
  // Until the server migrates this policy, use its existing endpoint only on Privacy & safety.
  private readonly legacyMessaging = rxResource({
    params: () =>
      this.privacyPanel() && this.saved() && !this.saved()?.privacy.messagingContactPolicy
        ? this.owner()
        : undefined,
    stream: ({ params: owner }) =>
      this.http
        .get<{ contactPolicy: MessagingContactPolicy }>(this.legacyMessagingUrl, {
          transferCache: false,
        })
        .pipe(map(({ contactPolicy }) => ({ owner, contactPolicy }))),
  });
  private readonly legacyWrite = linkedSignal<string | undefined, MessagingContactPolicy | null>({
    source: this.owner,
    computation: () => null,
  });
  private readonly legacyPolicy = computed(() => {
    const policy = this.legacyMessaging.hasValue() ? this.legacyMessaging.value() : null;
    return policy?.owner === this.owner() ? policy?.contactPolicy : undefined;
  });
  readonly messagingPolicySaving = computed(
    () => this.legacyWrite() !== null || !!this.pending().privacy?.messagingContactPolicy,
  );
  readonly messagingPolicyLoadError = computed(
    () =>
      this.privacyPanel() &&
      !this.saved()?.privacy.messagingContactPolicy &&
      !!this.legacyMessaging.error(),
  );

  private readonly queued = linkedSignal<string | undefined, PreferencesPatch>({
    source: this.owner,
    computation: () => ({}),
  });
  private readonly inFlight = linkedSignal<string | undefined, PreferencesPatch>({
    source: this.owner,
    computation: () => ({}),
  });
  private readonly changes = new Subject<string>();
  private readonly onlineState = signal(!this.browser || navigator.onLine);
  private readonly channel =
    this.browser && typeof BroadcastChannel !== 'undefined'
      ? new BroadcastChannel('sadafm_preferences')
      : null;

  readonly online = this.onlineState.asReadonly();
  readonly loading = this.resource.isLoading;
  readonly error = this.resource.error;
  private readonly pending = computed(() => mergePatch(this.inFlight(), this.queued()));
  readonly preferences = computed(() => {
    const saved = this.saved();
    const pending = this.pending();
    return saved
      ? {
          ...saved,
          ...pending,
          notifications: { ...saved.notifications, ...pending.notifications },
          privacy: {
            ...saved.privacy,
            messagingContactPolicy:
              saved.privacy.messagingContactPolicy ?? this.legacyWrite() ?? this.legacyPolicy(),
            ...pending.privacy,
          },
          engagement: { ...saved.engagement, ...pending.engagement },
        }
      : undefined;
  });

  constructor() {
    if (!this.browser) return;

    merge(
      fromEvent(window, 'online').pipe(map(() => true)),
      fromEvent(window, 'offline').pipe(map(() => false)),
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((online) => this.onlineState.set(online));

    this.channel?.addEventListener('message', ({ data }) => {
      if (data === this.owner()) this.reload();
    });
    this.destroyRef.onDestroy(() => this.channel?.close());

    this.theme.preferenceChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((theme) => {
      const saved = this.preferences();
      if (!this.owner() || !saved) return;
      if (!this.update({ theme: theme.toUpperCase() as UserPreferences['theme'] })) {
        this.theme.applySyncedPreference(saved.theme.toLowerCase() as 'system' | 'light' | 'dark');
        this.toast.show('Reconnect to change your account theme.');
      }
    });

    // Apply the stored UI language before preferences load, so lang/dir
    // (and RTL layout for Arabic) are correct from first paint.
    const storedLanguage = this.storage.getString('local', UI_LANGUAGE_STORAGE_KEY);
    if (storedLanguage === 'en' || storedLanguage === 'fr' || storedLanguage === 'ar') {
      this.applyDocumentLanguage(storedLanguage);
    }

    effect(() => {
      const current = this.preferences();
      const theme = this.pending().theme ?? current?.theme;
      if (theme)
        this.theme.applySyncedPreference(theme.toLowerCase() as 'system' | 'light' | 'dark');
      if (current) {
        this.storage.setString('local', UI_LANGUAGE_STORAGE_KEY, current.uiLanguage);
        this.applyDocumentLanguage(current.uiLanguage);
      }
    });

    this.changes
      .pipe(
        debounceTime(300),
        concatMap((owner) => {
          if (owner !== this.owner()) return EMPTY;
          const patch = this.queued();
          if (Object.keys(patch).length === 0) return EMPTY;
          this.queued.set({});
          this.inFlight.set(patch);
          return this.http.patch<PreferencesResponse>(this.url, patch).pipe(
            tap((response) => {
              if (owner !== this.owner()) return;
              const saved = normalizePreferences(response);
              this.saved.set(saved);
              this.resource.set(saved);
              this.inFlight.set({});
              this.channel?.postMessage(owner);
            }),
            catchError(() => {
              if (owner === this.owner()) {
                this.inFlight.set({});
                this.toast.showAction("Couldn't save preferences.", 'Try again', () => {
                  if (owner === this.owner()) this.update(mergePatch(patch, this.queued()));
                });
              }
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  private applyDocumentLanguage(language: UserPreferences['uiLanguage']): void {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
  }

  reload(): void {
    this.resource.reload();
    this.legacyMessaging.reload();
  }

  setPrivacyPanel(visible: boolean): void {
    this.privacyPanel.set(visible);
  }

  setMessagingPolicy(messagingContactPolicy: MessagingContactPolicy): void {
    if (this.saved()?.privacy.messagingContactPolicy) {
      this.update({ privacy: { messagingContactPolicy } });
      return;
    }
    const owner = this.owner();
    const previous = this.legacyPolicy();
    if (
      !owner ||
      !previous ||
      previous === messagingContactPolicy ||
      !this.online() ||
      this.legacyWrite()
    )
      return;

    this.legacyWrite.set(messagingContactPolicy);
    this.http
      .put<void>(
        this.legacyMessagingUrl,
        { contactPolicy: messagingContactPolicy },
        {
          transferCache: false,
        },
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (owner !== this.owner() || this.legacyWrite() !== messagingContactPolicy) return;
          this.legacyMessaging.set({ owner, contactPolicy: messagingContactPolicy });
          this.legacyWrite.set(null);
          this.channel?.postMessage(owner);
        },
        error: () => {
          if (owner !== this.owner() || this.legacyWrite() !== messagingContactPolicy) return;
          this.legacyWrite.set(null);
          this.toast.showAction("Couldn't save who can message you.", 'Try again', () => {
            if (owner === this.owner() && this.legacyPolicy() === previous) {
              this.setMessagingPolicy(messagingContactPolicy);
            }
          });
        },
      });
  }

  update(patch: PreferencesPatch): boolean {
    const owner = this.owner();
    if (!owner || !this.saved() || !this.online()) return false;
    this.queued.update((queued) => mergePatch(queued, patch));
    this.changes.next(owner);
    return true;
  }
}
