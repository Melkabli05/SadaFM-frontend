import { isPlatformBrowser } from '@angular/common';
import {
  computed,
  DestroyRef,
  effect,
  inject,
  InjectionToken,
  PLATFORM_ID,
  Service,
  signal,
} from '@angular/core';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { getApp, getApps, initializeApp } from 'firebase/app';
import type { FirebaseApp } from 'firebase/app';
import { deleteToken, getMessaging, getToken, onMessage } from 'firebase/messaging';
import type { MessagePayload, Messaging } from 'firebase/messaging';
import { catchError, firstValueFrom, of, timeout } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { BrowserStorage } from '../../../core/services/browser-storage';
import { GoogleAnalyticsService } from '../../../core/services/google-analytics';
import { PwaService } from '../../../core/services/pwa';
import {
  PUSH_DEVICE_TOKEN_STORAGE_KEY,
  PUSH_HIGH_INTENT_STORAGE_KEY,
  PUSH_OPT_OUT_STORAGE_KEY,
  PUSH_PROMPT_DISMISSED_STORAGE_KEY,
} from '../../../shared/constants/storage-keys.constants';
import type {
  NotificationDto,
  NotificationType,
  PushCapability,
} from '../models/notification.model';
import {
  isNotificationType,
  parseNotificationFromPushData,
  resolvePushClickUrl,
} from '../utils/notification.utils';
import { NotificationsApi } from './notifications-api';
import { ChatsApi } from '../../chats/data-access/chats.api';

const MESSAGING_PUSH_TYPE = 'MESSAGING_NOTICE';
const MESSAGING_PUSH_CACHE = 'sadafm-messaging-push-v1';
const MESSAGING_PUSH_ACCOUNT_PATH = '/__sadafm_messaging_push_account__';
const MESSAGING_PUSH_HANDOFF_PATH = '/__sadafm_messaging_push_handoff__';
const MESSAGING_PUSH_HANDOFF_LOCK = 'sadafm-messaging-push-handoff';
const MESSAGING_PUSH_HANDOFF_TTL_MS = 60_000;

interface MessagingPushHandoff {
  readonly accountId: string;
  readonly conversationId: string;
  readonly kind: 'MESSAGE' | 'REQUEST';
  readonly expiresAt: number;
}

function readMessagingPushHandoff(value: unknown): MessagingPushHandoff | null {
  if (!value || typeof value !== 'object') return null;
  const { accountId, conversationId, kind, expiresAt } = value as Partial<MessagingPushHandoff>;
  if (
    typeof accountId !== 'string' ||
    !accountId ||
    accountId.length > 128 ||
    typeof conversationId !== 'string' ||
    !conversationId ||
    conversationId.length > 128 ||
    (kind !== 'MESSAGE' && kind !== 'REQUEST') ||
    typeof expiresAt !== 'number' ||
    !Number.isFinite(expiresAt)
  ) {
    return null;
  }
  return { accountId, conversationId, kind, expiresAt };
}

interface FirebasePushConfig {
  readonly apiKey: string;
  readonly authDomain: string;
  readonly projectId: string;
  readonly storageBucket: string;
  readonly messagingSenderId: string;
  readonly appId: string;
  readonly vapidKey: string;
}

/**
 * Firebase Cloud Messaging web config (project "SadaFM Push"), or null when
 * the build has no Firebase vars — push then reports as unsupported instead
 * of showing a soft-ask that can never subscribe.
 */
function resolvedFirebaseConfig(): FirebasePushConfig | null {
  const cfg = environment.firebase;
  const apiKey = cfg?.apiKey?.trim() ?? '';
  const authDomain = cfg?.authDomain?.trim() ?? '';
  const projectId = cfg?.projectId?.trim() ?? '';
  const storageBucket = cfg?.storageBucket?.trim() ?? '';
  const messagingSenderId = cfg?.messagingSenderId?.trim() ?? '';
  const appId = cfg?.appId?.trim() ?? '';
  const vapidKey = cfg?.vapidKey?.trim() ?? '';
  if (!apiKey || !projectId || !appId || !messagingSenderId || !vapidKey) {
    return null;
  }
  return { apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId, vapidKey };
}

function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const touchMac = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return /iPad|iPhone|iPod/.test(ua) || touchMac;
}

function readPushDataString(data: unknown, key: string): string | null {
  if (!data || typeof data !== 'object') return null;
  const value: unknown = Reflect.get(data, key);
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

export interface ClickedPushNotification {
  readonly id: string | null;
  readonly type?: NotificationType | null;
  readonly referenceId?: string | null;
  readonly actorName?: string | null;
  readonly url?: string;
  readonly seq: number;
}

export interface IncomingPushMessage {
  readonly item: NotificationDto | null;
  readonly seq: number;
}

/**
 * Push notifications over Firebase Cloud Messaging (web).
 *
 * The FCM worker (public/firebase-messaging-sw.js, generated at build time)
 * is registered under the /firebase-cloud-messaging-push-scope scope so it
 * never takes over page control and never conflicts with the app's own
 * service worker (public/sw.js / ngsw), which is left untouched. Background
 * messages arrive via that worker; foreground messages via onMessage below.
 * Both forward to the app with the same SADA_PUSH_* message shapes, so the
 * toast/inbox logic is unchanged.
 *
 * FCM web on iOS also needs the app installed to the Home Screen — the
 * 'ios-browser-tab' capability keeps that guidance.
 */
export interface FirebaseMessagingSdk {
  readonly getApps: typeof getApps;
  readonly getApp: typeof getApp;
  readonly initializeApp: typeof initializeApp;
  readonly getMessaging: typeof getMessaging;
  readonly getToken: typeof getToken;
  readonly deleteToken: typeof deleteToken;
  readonly onMessage: typeof onMessage;
}

export const FIREBASE_MESSAGING_SDK = new InjectionToken<FirebaseMessagingSdk>(
  'FIREBASE_MESSAGING_SDK',
  {
    providedIn: 'root',
    factory: () => ({
      getApps,
      getApp,
      initializeApp,
      getMessaging,
      getToken,
      deleteToken,
      onMessage,
    }),
  },
);

@Service()
export class PushNotificationsService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly pwa = inject(PwaService);
  private readonly analytics = inject(GoogleAnalyticsService);
  private readonly api = inject(NotificationsApi);
  private readonly chatsApi = inject(ChatsApi);
  private readonly storage = inject(BrowserStorage);
  private readonly router = inject(Router);
  private readonly sdk = inject(FIREBASE_MESSAGING_SDK);

  private readonly permissionTick = signal(0);
  private readonly dismissedState = signal(
    this.storage.getString('local', PUSH_PROMPT_DISMISSED_STORAGE_KEY) === '1',
  );
  private readonly highIntentState = signal(
    this.storage.getString('local', PUSH_HIGH_INTENT_STORAGE_KEY) === '1',
  );
  private readonly optedOutState = signal(
    this.storage.getString('local', PUSH_OPT_OUT_STORAGE_KEY) === '1',
  );
  private readonly subscribedState = signal(false);
  private readonly subscribingState = signal(false);
  private readonly clickedNotificationState = signal<ClickedPushNotification | null>(null);
  private readonly incomingPushState = signal<IncomingPushMessage | null>(null);

  private clickSeq = 0;
  private pushSeq = 0;
  private syncedToken: string | null = null;
  private syncedAccount: string | null = null;
  private syncInFlight = false;
  private profileReady = false;
  private messagingPushAccount: string | null = null;
  private messagingPushAccountSync = Promise.resolve();
  private messagingPushAccountVersion = 0;
  private messagingPushRouteVersion = 0;
  private consumingMessagingPush = false;
  /** undefined = Firebase not attempted yet; null = unavailable/unconfigured. */
  private messaging: Messaging | null | undefined = undefined;

  readonly subscribing = this.subscribingState.asReadonly();
  readonly dismissed = this.dismissedState.asReadonly();
  readonly optedOut = this.optedOutState.asReadonly();
  readonly clickedNotification = this.clickedNotificationState.asReadonly();
  readonly incomingPush = this.incomingPushState.asReadonly();

  readonly capability = computed<PushCapability>(() => {
    this.permissionTick();
    if (!isPlatformBrowser(this.platformId)) {
      return 'unsupported';
    }
    if (isIosDevice() && !this.pwa.isStandalone()) {
      return 'ios-browser-tab';
    }
    if (
      !resolvedFirebaseConfig() ||
      !this.hasPushSupport() ||
      typeof Notification === 'undefined'
    ) {
      return 'unsupported';
    }
    switch (Notification.permission) {
      case 'granted':
        return 'granted';
      case 'denied':
        return 'denied';
      default:
        return 'promptable';
    }
  });

  readonly shouldShowSoftAsk = computed(() => {
    if (this.dismissedState() || !this.highIntentState()) {
      return false;
    }
    const cap = this.capability();
    return cap === 'promptable' || cap === 'ios-browser-tab';
  });

  readonly isSubscribed = computed(
    () => this.capability() === 'granted' && !this.optedOutState() && this.subscribedState(),
  );

  constructor() {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    // Foreground FCM messages (app open): route into the toast/inbox logic.
    const messaging = this.getMessagingInstance();
    if (messaging) {
      const off = this.sdk.onMessage(messaging, (payload: MessagePayload) => {
        this.handlePushMessage(payload);
      });
      this.destroyRef.onDestroy(() => off());
    }

    // A token stored from a previous session means push was enabled; the live
    // state is re-confirmed by syncIfGranted once the profile is ready.
    if (
      !this.optedOutState() &&
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted'
    ) {
      this.subscribedState.set(this.storedToken() !== null);
    }

    if (typeof navigator !== 'undefined' && navigator.serviceWorker) {
      if (typeof navigator.serviceWorker.addEventListener === 'function') {
        const sw = navigator.serviceWorker;
        const onSwMessage = (event: MessageEvent<unknown>): void => {
          const msg = event.data;
          if (!msg || typeof msg !== 'object') return;
          const msgType = readPushDataString(msg, 'type');
          if (msgType === 'SADA_PUSH_CLICK') {
            const nestedData: unknown = Reflect.get(msg, 'data');
            const url = readPushDataString(msg, 'url');
            const notificationId = readPushDataString(msg, 'notificationId');
            const mergedData =
              nestedData && typeof nestedData === 'object'
                ? {
                    ...nestedData,
                    ...(url ? { url } : {}),
                    ...(notificationId ? { notificationId } : {}),
                  }
                : { ...(url ? { url } : {}), ...(notificationId ? { notificationId } : {}) };
            this.handlePushClick(mergedData);
          } else if (msgType === 'SADA_PUSH_MESSAGE') {
            this.handlePushMessage(Reflect.get(msg, 'payload'));
          } else if (msgType === 'PUSH') {
            this.handlePushMessage(Reflect.get(msg, 'data') ?? Reflect.get(msg, 'payload') ?? msg);
          } else if (msgType === 'NOTIFICATION_CLICK') {
            const notif = Reflect.get(msg, 'notification');
            const notifData =
              notif && typeof notif === 'object' ? Reflect.get(notif, 'data') : undefined;
            const action = readPushDataString(msg, 'action') ?? undefined;
            this.handlePushClick(notifData ?? Reflect.get(msg, 'data') ?? msg, action);
          } else if (msgType === 'PUSH_SUBSCRIPTION_CHANGE') {
            this.syncedToken = null;
            void this.syncIfGranted();
          }
        };
        sw.addEventListener('message', onSwMessage);
        this.destroyRef.onDestroy(() => sw.removeEventListener('message', onSwMessage));
      }
    }

    this.router.events?.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (event instanceof NavigationStart) this.messagingPushRouteVersion++;
      if (event instanceof NavigationEnd) void this.consumeMessagingPushHandoff();
    });
    this.watchBrowserPermission();

    // Bounded push_state user property, kept current from the same signals
    // the UI reads. setUserProperties dedupes unchanged values, so this
    // only writes on a real transition. No token or device data is sent.
    effect(() => {
      const cap = this.capability();
      const pushState =
        cap === 'unsupported'
          ? 'unsupported'
          : cap === 'ios-browser-tab'
            ? 'ios_browser_tab'
            : cap === 'denied'
              ? 'denied'
              : this.isSubscribed()
                ? 'subscribed'
                : this.optedOutState()
                  ? 'opted_out'
                  : cap === 'granted'
                    ? 'granted_unsubscribed'
                    : this.dismissedState()
                      ? 'dismissed'
                      : 'promptable';
      this.analytics.setUserProperties({ push_state: pushState });
    });
  }

  private hasPushSupport(): boolean {
    return (
      typeof navigator !== 'undefined' &&
      'serviceWorker' in navigator &&
      typeof window !== 'undefined' &&
      'PushManager' in window
    );
  }

  private getMessagingInstance(): Messaging | null {
    if (this.messaging !== undefined) return this.messaging;
    this.messaging = null;
    try {
      const cfg = resolvedFirebaseConfig();
      if (!cfg || !isPlatformBrowser(this.platformId) || !this.hasPushSupport()) return null;
      const app: FirebaseApp =
        this.sdk.getApps().length > 0
          ? this.sdk.getApp()
          : this.sdk.initializeApp({
              apiKey: cfg.apiKey,
              authDomain: cfg.authDomain,
              projectId: cfg.projectId,
              storageBucket: cfg.storageBucket,
              messagingSenderId: cfg.messagingSenderId,
              appId: cfg.appId,
            });
      this.messaging = this.sdk.getMessaging(app);
    } catch {
      this.messaging = null;
    }
    return this.messaging;
  }

  /**
   * The FCM worker registration (own scope, so it never conflicts with the
   * app worker). Reused across calls; registering is idempotent.
   */
  private async ensureMessagingRegistration(): Promise<ServiceWorkerRegistration | null> {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return null;
    }
    try {
      const existing = await navigator.serviceWorker
        .getRegistration('/firebase-cloud-messaging-push-scope')
        .catch(() => undefined);
      if (existing) return existing;
      return await navigator.serviceWorker
        .register('/firebase-messaging-sw.js', { scope: '/firebase-cloud-messaging-push-scope' })
        .catch(() => null);
    } catch {
      return null;
    }
  }

  /**
   * The old Web Push (VAPID) subscription, if one still exists on the app's
   * own worker, is dead — the server dropped the push_subscriptions table —
   * so remove it best-effort. The FCM worker lives under its own scope and
   * is never touched here.
   */
  private async cleanupLegacyVapidSubscription(): Promise<void> {
    try {
      if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
      const reg = await navigator.serviceWorker.getRegistration().catch(() => undefined);
      const sub = await reg?.pushManager?.getSubscription?.().catch(() => null);
      if (sub) {
        await sub.unsubscribe().catch(() => undefined);
      }
    } catch {
      // Best effort: a leftover VAPID subscription is inert once the server
      // dropped the table; failing to remove it changes nothing.
    }
  }

  private async requestFcmToken(): Promise<string> {
    const messaging = this.getMessagingInstance();
    if (!messaging) {
      throw new Error('Firebase messaging is unavailable.');
    }
    const registration = await this.ensureMessagingRegistration();
    if (!registration) {
      throw new Error('FCM service worker registration failed.');
    }
    await this.cleanupLegacyVapidSubscription();
    const config = resolvedFirebaseConfig();
    if (!config) {
      throw new Error('Firebase messaging is not configured.');
    }
    const token = await this.sdk.getToken(messaging, {
      vapidKey: config.vapidKey,
      serviceWorkerRegistration: registration,
    });
    if (!token) {
      throw new Error('Firebase messaging token is empty.');
    }
    return token;
  }

  private async deleteFcmToken(): Promise<void> {
    try {
      const messaging = this.getMessagingInstance();
      if (messaging) {
        await this.sdk.deleteToken(messaging).catch(() => undefined);
      }
    } catch {
      // Best effort.
    }
  }

  private storedToken(): string | null {
    const token = this.storage.getString('local', PUSH_DEVICE_TOKEN_STORAGE_KEY);
    return token && token.length > 0 ? token : null;
  }

  private storeToken(token: string): void {
    this.storage.setString('local', PUSH_DEVICE_TOKEN_STORAGE_KEY, token);
  }

  private clearStoredToken(): void {
    this.storage.remove('local', PUSH_DEVICE_TOKEN_STORAGE_KEY);
  }

  private handlePushClick(data: unknown, action?: string): void {
    if (readPushDataString(data, 'type') === MESSAGING_PUSH_TYPE) {
      // The worker can focus any app tab; only the intended signed-in recipient
      // may open the private thread. Do not feed this into the Alerts store.
      const accountId = readPushDataString(data, 'accountId');
      const conversationId = readPushDataString(data, 'conversationId');
      if (
        !this.optedOutState() &&
        accountId &&
        accountId === this.messagingPushAccount &&
        conversationId
      ) {
        void this.router.navigateByUrl('/chats/' + encodeURIComponent(conversationId));
      }
      return;
    }
    const notificationId =
      readPushDataString(data, 'notificationId') ?? readPushDataString(data, 'id');
    const rawType = readPushDataString(data, 'type');
    const type = isNotificationType(rawType) ? rawType : null;
    const referenceId = readPushDataString(data, 'referenceId');
    const actorName = readPushDataString(data, 'actorName');
    const url = resolvePushClickUrl(data, action);

    this.clickSeq += 1;
    this.clickedNotificationState.set({
      id: notificationId,
      type,
      referenceId,
      actorName,
      url,
      seq: this.clickSeq,
    });
    this.analytics.sendEvent(
      'notification_opened',
      type ? { notification_type: type, source: 'push' } : { source: 'push' },
    );

    if (
      isPlatformBrowser(this.platformId) &&
      typeof window !== 'undefined' &&
      typeof window.focus === 'function'
    ) {
      window.focus();
    }

    if (url.startsWith('/')) {
      void this.router.navigateByUrl(url);
    }
  }

  private handlePushMessage(payload: unknown): void {
    const data = payload && typeof payload === 'object' ? Reflect.get(payload, 'data') : null;
    // Firebase may forward data-only FCM to visible tabs. The SSE path is
    // authoritative for in-app messaging; do not generate a second toast or
    // reconcile the Alerts inbox for the same private event.
    if (readPushDataString(data ?? payload, 'type') === MESSAGING_PUSH_TYPE) return;
    this.pushSeq += 1;
    const item = parseNotificationFromPushData(payload);
    this.incomingPushState.set({
      item,
      seq: this.pushSeq,
    });
    if (item?.type) {
      this.analytics.sendEvent('notification_received', { notification_type: item.type });
    }
  }

  recordHighIntent(): void {
    if (!isPlatformBrowser(this.platformId) || this.highIntentState()) return;
    this.highIntentState.set(true);
    this.storage.setString('local', PUSH_HIGH_INTENT_STORAGE_KEY, '1');
  }

  dismissSoftAsk(): void {
    this.dismissedState.set(true);
    this.storage.setString('local', PUSH_PROMPT_DISMISSED_STORAGE_KEY, '1');
  }

  /**
   * Automatically registers an already-granted FCM token with the backend
   * once per session so previously interrupted registrations self-heal
   * without prompting. getToken returns the existing token when one is
   * already minted, and mints a fresh one after rotation.
   */
  async syncIfGranted(
    hasProfile = this.profileReady,
    accountId = this.messagingPushAccount,
  ): Promise<void> {
    this.profileReady = hasProfile;
    this.setMessagingPushAccount(hasProfile ? accountId : null);
    if (
      !hasProfile ||
      this.optedOutState() ||
      !isPlatformBrowser(this.platformId) ||
      !resolvedFirebaseConfig() ||
      !this.hasPushSupport() ||
      typeof Notification === 'undefined' ||
      Notification.permission !== 'granted' ||
      this.syncInFlight ||
      this.subscribingState()
    ) {
      return;
    }
    this.syncInFlight = true;
    try {
      const token = await this.requestFcmToken().catch(() => null);
      if (!token) {
        this.subscribedState.set(false);
        return;
      }
      if (accountId !== this.messagingPushAccount || this.optedOutState()) return;
      if (token === this.syncedToken && accountId === this.syncedAccount) {
        this.subscribedState.set(true);
        return;
      }
      await firstValueFrom(
        this.api.registerPushDeviceToken({
          token,
          platform: isIosDevice() ? 'ios-pwa' : 'web',
        }),
      );
      if (accountId !== this.messagingPushAccount || this.optedOutState()) return;
      this.syncedToken = token;
      this.syncedAccount = accountId;
      this.storeToken(token);
      this.subscribedState.set(true);
    } catch {
      // Non-fatal: next trigger or manual opt-in retries registration.
    } finally {
      this.syncInFlight = false;
      if (this.profileReady && this.messagingPushAccount !== accountId) {
        void this.syncIfGranted();
      }
    }
  }

  /**
   * Must be invoked directly from a user click/tap handler without preceding
   * async awaits so browsers preserve the user gesture requirement for the
   * notification permission prompt.
   */
  requestAndSubscribe(onDone?: (ok: boolean) => void): void {
    if (!isPlatformBrowser(this.platformId) || this.subscribingState()) {
      onDone?.(false);
      return;
    }
    if (!this.hasPushSupport() || !resolvedFirebaseConfig()) {
      // The user asked for push and this browser cannot do it — that is a
      // permission-funnel outcome too, distinct from denied/dismissed.
      this.analytics.sendEvent('notification_permission_result', {
        result: this.capability() === 'ios-browser-tab' ? 'ios_browser_tab' : 'unsupported',
        subscribed: 0,
      });
      onDone?.(false);
      return;
    }
    this.optedOutState.set(false);
    this.storage.remove('local', PUSH_OPT_OUT_STORAGE_KEY);
    this.subscribingState.set(true);

    // Trigger permission synchronously so the user gesture is preserved.
    const permissionPromise: Promise<NotificationPermission> =
      typeof Notification !== 'undefined' && Notification.permission === 'default'
        ? Promise.resolve(Notification.requestPermission())
        : Promise.resolve(typeof Notification !== 'undefined' ? Notification.permission : 'denied');

    let registeredToken: string | null = null;
    const accountId = this.messagingPushAccount;
    // Bounded permission outcome for GA4, captured before the chain throws
    // so denied vs dismissed (prompt closed, still 'default') stay
    // distinct. 'error' covers a rejected requestPermission.
    let permissionResult = 'error';
    void permissionPromise
      .then((permission) => {
        permissionResult =
          typeof Notification === 'undefined'
            ? 'unsupported'
            : permission === 'granted'
              ? 'granted'
              : permission === 'denied'
                ? 'denied'
                : 'dismissed';
        if (permission !== 'granted') {
          throw new Error('Notification permission not granted.');
        }
        return this.requestFcmToken();
      })
      .then((token) => {
        if (accountId !== this.messagingPushAccount || this.optedOutState()) {
          throw new Error('Push account changed');
        }
        registeredToken = token;
        return firstValueFrom(
          this.api.registerPushDeviceToken({
            token,
            platform: isIosDevice() ? 'ios-pwa' : 'web',
          }),
        );
      })
      .then(
        () => {
          if (accountId !== this.messagingPushAccount || this.optedOutState()) {
            this.subscribingState.set(false);
            onDone?.(false);
            void this.syncIfGranted();
            return;
          }
          this.syncedToken = registeredToken;
          this.syncedAccount = accountId;
          this.syncMessagingPushBinding();
          if (registeredToken) {
            this.storeToken(registeredToken);
          }
          this.subscribedState.set(true);
          this.analytics.sendEvent('notification_permission_result', {
            result: permissionResult,
            subscribed: 1,
          });
          // Explicit user opt-in (not the silent syncIfGranted self-heal).
          this.analytics.sendEvent('push_enabled');
          this.permissionTick.update((n) => n + 1);
          this.subscribingState.set(false);
          onDone?.(true);
        },
        () => {
          // Covers denied/dismissed and granted-but-registration-failed
          // (result=granted, subscribed=0) — the two are not conflated.
          this.analytics.sendEvent('notification_permission_result', {
            result: permissionResult,
            subscribed: 0,
          });
          this.permissionTick.update((n) => n + 1);
          this.subscribingState.set(false);
          onDone?.(false);
        },
      );
  }

  /** Bind the data-only messaging fallback to the signed-in account on this browser. */
  setMessagingPushAccount(accountId: string | null): void {
    if (this.messagingPushAccount !== accountId) this.messagingPushAccountVersion++;
    this.messagingPushAccount = accountId;
    this.syncMessagingPushBinding();
    void this.consumeMessagingPushHandoff();
  }

  private syncMessagingPushBinding(): void {
    if (!isPlatformBrowser(this.platformId) || typeof caches === 'undefined') return;
    this.messagingPushAccountSync = this.messagingPushAccountSync
      .then(async () => {
        const current = this.optedOutState() ? null : this.messagingPushAccount;
        const cache = await caches.open(MESSAGING_PUSH_CACHE);
        const key = new URL(MESSAGING_PUSH_ACCOUNT_PATH, location.origin);
        if (current) await cache.put(key, new Response(current));
        else await cache.delete(key);
        const locks = navigator.locks;
        if (locks?.request) {
          await locks.request(MESSAGING_PUSH_HANDOFF_LOCK, async () => {
            const handoffKey = new URL(MESSAGING_PUSH_HANDOFF_PATH, location.origin);
            const pending = await cache.match(handoffKey);
            if (!pending) return;
            const handoff = readMessagingPushHandoff(await pending.json().catch(() => null));
            if (!handoff || handoff.accountId !== current || handoff.expiresAt <= Date.now()) {
              await cache.delete(handoffKey);
            }
          });
        }
        const worker = await navigator.serviceWorker?.getRegistration(
          '/firebase-cloud-messaging-push-scope',
        );
        for (const notification of (await worker?.getNotifications()) ?? []) {
          if (
            notification.data?.type === MESSAGING_PUSH_TYPE &&
            notification.data.accountId !== current
          )
            notification.close();
        }
      })
      .catch(() => undefined);
  }

  private async consumeMessagingPushHandoff(): Promise<void> {
    const account = this.messagingPushAccount;
    const accountVersion = this.messagingPushAccountVersion;
    const routeVersion = this.messagingPushRouteVersion;
    if (!account || !isPlatformBrowser(this.platformId) || typeof caches === 'undefined') return;
    if (this.optedOutState() || this.router.url !== '/chats' || this.consumingMessagingPush) return;
    const locks = navigator.locks;
    if (!locks?.request) return;

    const current = () =>
      !this.destroyRef.destroyed &&
      this.messagingPushAccountVersion === accountVersion &&
      this.messagingPushRouteVersion === routeVersion &&
      !this.optedOutState() &&
      this.router.url === '/chats';
    this.consumingMessagingPush = true;
    try {
      const handoff = await locks.request(MESSAGING_PUSH_HANDOFF_LOCK, async () => {
        if (!current()) return null;
        const cache = await caches.open(MESSAGING_PUSH_CACHE);
        const key = new URL(MESSAGING_PUSH_HANDOFF_PATH, location.origin);
        const pending = await cache.match(key);
        if (!pending) return null;
        const candidate = readMessagingPushHandoff(await pending.json().catch(() => null));
        const now = Date.now();
        if (
          !candidate ||
          candidate.expiresAt <= now ||
          candidate.expiresAt > now + MESSAGING_PUSH_HANDOFF_TTL_MS
        ) {
          await cache.delete(key);
          return null;
        }
        if (candidate.accountId !== account || !current()) return null;
        await cache.delete(key); // Claim before any async authorization checks.
        return candidate;
      });
      if (!handoff || !current()) return;
      const { conversationId, kind, expiresAt } = handoff;
      const detail = await firstValueFrom(
        this.chatsApi.details(conversationId).pipe(timeout(8_000)),
      );
      if (!current() || expiresAt <= Date.now() || detail.conversationId !== conversationId) return;
      if (detail.status === 'ACTIVE') {
        await this.router.navigate(['/chats', conversationId]);
      } else if (detail.status === 'PENDING' && kind === 'REQUEST') {
        const request = await firstValueFrom(
          this.chatsApi.pendingRequest(conversationId).pipe(timeout(8_000)),
        );
        if (
          current() &&
          expiresAt > Date.now() &&
          request.conversationId === conversationId &&
          Date.parse(request.expiresAt) > Date.now()
        ) {
          await this.router.navigate(['/chats', conversationId], {
            queryParams: { view: 'requests' },
          });
        }
      }
    } catch {
      // Unavailable storage, denied access, and expired requests stay in the Chats inbox.
    } finally {
      this.consumingMessagingPush = false;
    }
  }

  async disablePush(): Promise<boolean> {
    if (!isPlatformBrowser(this.platformId)) {
      return false;
    }
    this.optedOutState.set(true);
    this.syncMessagingPushBinding();
    await this.messagingPushAccountSync;
    this.storage.setString('local', PUSH_OPT_OUT_STORAGE_KEY, '1');
    const token = this.storedToken();
    this.syncedToken = null;
    this.syncedAccount = null;
    this.subscribedState.set(false);
    this.clearStoredToken();
    try {
      if (token) {
        await firstValueFrom(
          this.api.removePushDeviceToken(token).pipe(catchError(() => of(undefined))),
        );
      }
      await this.deleteFcmToken();
      this.permissionTick.update((n) => n + 1);
      this.analytics.sendEvent('push_disabled');
      return true;
    } catch {
      this.permissionTick.update((n) => n + 1);
      return false;
    }
  }

  async unsubscribeOnLogout(): Promise<void> {
    this.profileReady = false;
    this.setMessagingPushAccount(null);
    await this.messagingPushAccountSync;
    const token = this.storedToken();
    this.syncedToken = null;
    this.syncedAccount = null;
    this.subscribedState.set(false);
    this.clearStoredToken();
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    try {
      if (token) {
        await firstValueFrom(
          this.api.removePushDeviceToken(token).pipe(catchError(() => of(undefined))),
        );
      }
      await this.deleteFcmToken();
      this.permissionTick.update((n) => n + 1);
    } catch {
      // Best effort cleanup on logout.
    }
  }

  private watchBrowserPermission(): void {
    if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
      return;
    }
    let disposed = false;
    let statusRef: PermissionStatus | null = null;
    const onChange = (): void => {
      this.permissionTick.update((n) => n + 1);
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        void this.syncIfGranted();
      }
    };
    this.destroyRef.onDestroy(() => {
      disposed = true;
      statusRef?.removeEventListener('change', onChange);
    });
    void navigator.permissions
      .query({ name: 'notifications' as PermissionName })
      .then((status) => {
        if (disposed) return;
        statusRef = status;
        status.addEventListener('change', onChange);
      })
      .catch(() => {
        // Browsers that do not support permissions.query('notifications') fail silently.
      });
  }

  syncAppBadge(count: number): void {
    if (!isPlatformBrowser(this.platformId) || typeof navigator === 'undefined') {
      return;
    }
    const nav = navigator as Navigator & {
      setAppBadge?: (contents?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (count > 0 && typeof nav.setAppBadge === 'function') {
      void nav.setAppBadge(count).catch(() => undefined);
    } else if (count <= 0 && typeof nav.clearAppBadge === 'function') {
      void nav.clearAppBadge().catch(() => undefined);
    }
  }
}
