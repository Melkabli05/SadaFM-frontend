import { isPlatformBrowser } from '@angular/common';
import { computed, DestroyRef, inject, PLATFORM_ID, Service, signal } from '@angular/core';
import { Router } from '@angular/router';
import { SwPush } from '@angular/service-worker';
import { catchError, firstValueFrom, of, take } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { BrowserStorage } from '../../../core/services/browser-storage';
import { PwaService } from '../../../core/services/pwa';
import {
  PUSH_HIGH_INTENT_STORAGE_KEY,
  PUSH_OPT_OUT_STORAGE_KEY,
  PUSH_PROMPT_DISMISSED_STORAGE_KEY,
} from '../../../shared/constants/storage-keys.constants';
import type { NotificationDto, NotificationType, PushCapability } from '../models/notification.model';
import {
  isNotificationType,
  parseNotificationFromPushData,
  resolvePushClickUrl,
} from '../utils/notification.utils';
import { NotificationsApi } from './notifications-api';

function arrayBufferToBase64Url(buffer: ArrayBuffer | null): string {
  if (!buffer) return '';
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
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

@Service()
export class PushNotificationsService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly swPush = inject(SwPush, { optional: true });
  private readonly pwa = inject(PwaService);
  private readonly api = inject(NotificationsApi);
  private readonly storage = inject(BrowserStorage);
  private readonly router = inject(Router);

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
  private syncedEndpoint: string | null = null;
  private syncInFlight = false;
  private profileReady = false;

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
      !environment.vapidPublicKey ||
      !this.swPush?.isEnabled ||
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
    if (this.swPush?.isEnabled) {
      const clickSub = this.swPush.notificationClicks.subscribe(({ action, notification }) => {
        this.handlePushClick(notification?.data, action);
      });
      this.destroyRef.onDestroy(() => clickSub.unsubscribe());

      if (this.swPush.messages) {
        const msgSub = this.swPush.messages.subscribe((payload) => {
          this.handlePushMessage(payload);
        });
        this.destroyRef.onDestroy(() => msgSub.unsubscribe());
      }

      if (this.swPush.pushSubscriptionChanges) {
        const rotationSub = this.swPush.pushSubscriptionChanges.subscribe((change) => {
          this.syncedEndpoint = null;
          if (!change.newSubscription) {
            this.subscribedState.set(false);
          }
          void this.syncIfGranted();
        });
        this.destroyRef.onDestroy(() => rotationSub.unsubscribe());
      }

      if (
        !this.optedOutState() &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted' &&
        this.swPush.subscription
      ) {
        const initSub = this.swPush.subscription
          .pipe(
            take(1),
            catchError(() => of(null)),
          )
          .subscribe((sub) => {
            this.subscribedState.set(Boolean(sub));
          });
        this.destroyRef.onDestroy(() => initSub.unsubscribe());
      }
    }

    if (typeof navigator !== 'undefined' && navigator.serviceWorker?.addEventListener) {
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
              ? { ...nestedData, ...(url ? { url } : {}), ...(notificationId ? { notificationId } : {}) }
              : { ...(url ? { url } : {}), ...(notificationId ? { notificationId } : {}) };
          this.handlePushClick(mergedData);
        } else if (msgType === 'SADA_PUSH_MESSAGE') {
          this.handlePushMessage(Reflect.get(msg, 'payload'));
        }
      };
      navigator.serviceWorker.addEventListener('message', onSwMessage);
      this.destroyRef.onDestroy(() =>
        navigator.serviceWorker.removeEventListener('message', onSwMessage),
      );
    }

    this.watchBrowserPermission();
  }

  private handlePushClick(data: unknown, action?: string): void {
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
    this.pushSeq += 1;
    this.incomingPushState.set({
      item: parseNotificationFromPushData(payload),
      seq: this.pushSeq,
    });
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
   * Automatically registers an already-granted browser push subscription with the backend once
   * per session/endpoint so previously interrupted registrations self-heal without prompting.
   */
  async syncIfGranted(hasProfile = this.profileReady): Promise<void> {
    this.profileReady = hasProfile;
    if (
      !hasProfile ||
      this.optedOutState() ||
      !isPlatformBrowser(this.platformId) ||
      !this.swPush?.isEnabled ||
      !environment.vapidPublicKey ||
      typeof Notification === 'undefined' ||
      Notification.permission !== 'granted' ||
      this.syncInFlight ||
      this.subscribingState()
    ) {
      return;
    }
    this.syncInFlight = true;
    try {
      let sub = await firstValueFrom(
        this.swPush.subscription.pipe(
          take(1),
          catchError(() => of(null)),
        ),
      );
      if (!sub) {
        sub = await this.swPush
          .requestSubscription({ serverPublicKey: environment.vapidPublicKey })
          .catch(() => null);
      }
      if (!sub) {
        this.subscribedState.set(false);
        return;
      }
      if (sub.endpoint === this.syncedEndpoint) {
        this.subscribedState.set(true);
        return;
      }
      const p256dh = arrayBufferToBase64Url(sub.getKey('p256dh'));
      const auth = arrayBufferToBase64Url(sub.getKey('auth'));
      if (!p256dh || !auth) {
        return;
      }
      await firstValueFrom(
        this.api.registerPushSubscription({
          endpoint: sub.endpoint,
          p256dh,
          auth,
          platform: isIosDevice() ? 'ios-pwa' : 'web',
        }),
      );
      this.syncedEndpoint = sub.endpoint;
      this.subscribedState.set(true);
    } catch {
      // Non-fatal: next trigger or manual opt-in retries registration.
    } finally {
      this.syncInFlight = false;
    }
  }

  /**
   * Must be invoked directly from a user click/tap handler without preceding async awaits
   * so browsers preserve the user gesture requirement for `requestSubscription`.
   */
  requestAndSubscribe(onDone?: (ok: boolean) => void): void {
    if (
      !isPlatformBrowser(this.platformId) ||
      !this.swPush?.isEnabled ||
      !environment.vapidPublicKey ||
      this.subscribingState()
    ) {
      onDone?.(false);
      return;
    }
    this.optedOutState.set(false);
    this.storage.remove('local', PUSH_OPT_OUT_STORAGE_KEY);
    this.subscribingState.set(true);
    let registeredEndpoint: string | null = null;
    void this.swPush
      .requestSubscription({ serverPublicKey: environment.vapidPublicKey })
      .then((sub) => {
        registeredEndpoint = sub.endpoint;
        const p256dh = arrayBufferToBase64Url(sub.getKey('p256dh'));
        const auth = arrayBufferToBase64Url(sub.getKey('auth'));
        const platform = isIosDevice() ? 'ios-pwa' : 'web';
        return firstValueFrom(
          this.api.registerPushSubscription({
            endpoint: sub.endpoint,
            p256dh,
            auth,
            platform,
          }),
        );
      })
      .then(
        () => {
          this.syncedEndpoint = registeredEndpoint;
          this.subscribedState.set(true);
          this.permissionTick.update((n) => n + 1);
          this.subscribingState.set(false);
          onDone?.(true);
        },
        () => {
          this.permissionTick.update((n) => n + 1);
          this.subscribingState.set(false);
          onDone?.(false);
        },
      );
  }

  async disablePush(): Promise<boolean> {
    if (!isPlatformBrowser(this.platformId)) {
      return false;
    }
    this.optedOutState.set(true);
    this.storage.setString('local', PUSH_OPT_OUT_STORAGE_KEY, '1');
    this.syncedEndpoint = null;
    this.subscribedState.set(false);
    if (!this.swPush?.isEnabled) {
      this.permissionTick.update((n) => n + 1);
      return true;
    }
    try {
      const sub = await firstValueFrom(
        this.swPush.subscription.pipe(
          take(1),
          catchError(() => of(null)),
        ),
      );
      if (sub?.endpoint) {
        await firstValueFrom(
          this.api.removePushSubscription(sub.endpoint).pipe(catchError(() => of(undefined))),
        );
      }
      await this.swPush.unsubscribe().catch(() => undefined);
      this.permissionTick.update((n) => n + 1);
      return true;
    } catch {
      this.permissionTick.update((n) => n + 1);
      return false;
    }
  }

  async unsubscribeOnLogout(): Promise<void> {
    this.profileReady = false;
    this.syncedEndpoint = null;
    this.subscribedState.set(false);
    if (!isPlatformBrowser(this.platformId) || !this.swPush?.isEnabled) {
      return;
    }
    try {
      const sub = await firstValueFrom(this.swPush.subscription.pipe(take(1)));
      if (sub?.endpoint) {
        await firstValueFrom(
          this.api.removePushSubscription(sub.endpoint).pipe(catchError(() => of(undefined))),
        );
      }
      await this.swPush.unsubscribe().catch(() => undefined);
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
