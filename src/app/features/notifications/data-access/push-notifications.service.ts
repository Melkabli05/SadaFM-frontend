import { isPlatformBrowser } from '@angular/common';
import { computed, DestroyRef, inject, PLATFORM_ID, Service, signal } from '@angular/core';
import { Router } from '@angular/router';
import { SwPush } from '@angular/service-worker';
import { catchError, firstValueFrom, of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { BrowserStorage } from '../../../core/services/browser-storage';
import { PwaService } from '../../../core/services/pwa';
import {
  PUSH_HIGH_INTENT_STORAGE_KEY,
  PUSH_PROMPT_DISMISSED_STORAGE_KEY,
} from '../../../shared/constants/storage-keys.constants';
import type { PushCapability } from '../models/notification.model';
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
  private readonly subscribingState = signal(false);

  readonly subscribing = this.subscribingState.asReadonly();
  readonly dismissed = this.dismissedState.asReadonly();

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

  constructor() {
    if (isPlatformBrowser(this.platformId) && this.swPush?.isEnabled) {
      const sub = this.swPush.notificationClicks.subscribe(({ notification }) => {
        const url = notification?.data?.onActionClick?.default?.url;
        if (typeof url === 'string' && url.startsWith('/')) {
          void this.router.navigateByUrl(url);
        }
      });
      this.destroyRef.onDestroy(() => sub.unsubscribe());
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
   * Must be invoked directly from a user click/tap handler without preceding async awaits
   * so iOS Safari preserves the user gesture requirement for `requestSubscription`.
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
    this.subscribingState.set(true);
    void this.swPush
      .requestSubscription({ serverPublicKey: environment.vapidPublicKey })
      .then((sub) => {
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

  async unsubscribeOnLogout(): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || !this.swPush?.isEnabled) {
      return;
    }
    try {
      const sub = await firstValueFrom(this.swPush.subscription);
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
