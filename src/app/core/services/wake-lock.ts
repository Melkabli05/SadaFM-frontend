import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  DestroyRef,
  inject,
  PLATFORM_ID,
  Service,
  signal,
} from '@angular/core';
import { KEEP_SCREEN_ON_STORAGE_KEY } from '../../shared/constants/storage-keys.constants';
import { BrowserStorage } from './browser-storage';

@Service()
export class WakeLockService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly storage = inject(BrowserStorage);

  private readonly keepScreenOnState = signal(this.readStoredPreference());
  private readonly activeState = signal(false);

  private sentinel: WakeLockSentinel | null = null;
  private sentinelReleaseListener: (() => void) | null = null;
  private roomActive = false;
  private visibilityListening = false;
  private acquiring = false;

  readonly supported =
    isPlatformBrowser(this.platformId) &&
    typeof navigator !== 'undefined' &&
    'wakeLock' in navigator &&
    typeof navigator.wakeLock?.request === 'function';

  readonly keepScreenOn = this.keepScreenOnState.asReadonly();
  readonly active = this.activeState.asReadonly();

  private readonly onVisibilityChange = (): void => {
    if (
      !this.document.hidden &&
      this.roomActive &&
      this.keepScreenOnState() &&
      this.sentinel === null
    ) {
      void this.acquire();
    }
  };

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.detachVisibilityListener();
      void this.release();
    });
  }

  async setRoomActive(active: boolean): Promise<void> {
    this.roomActive = active;
    if (active) {
      this.attachVisibilityListener();
      if (this.keepScreenOnState() && !this.document.hidden) {
        await this.acquire();
      }
      return;
    }

    this.detachVisibilityListener();
    await this.release();
  }

  async setKeepScreenOn(enabled: boolean): Promise<void> {
    this.keepScreenOnState.set(enabled);
    this.storage.setString(
      'local',
      KEEP_SCREEN_ON_STORAGE_KEY,
      enabled ? 'true' : 'false',
    );

    if (!this.roomActive) return;

    if (enabled && !this.document.hidden) {
      await this.acquire();
    } else if (!enabled) {
      await this.release();
    }
  }

  private async acquire(): Promise<void> {
    if (
      !this.supported ||
      !this.roomActive ||
      !this.keepScreenOnState() ||
      this.document.hidden ||
      this.sentinel !== null ||
      this.acquiring
    ) {
      return;
    }

    this.acquiring = true;
    try {
      const nextSentinel = await navigator.wakeLock.request('screen');
      if (!this.roomActive || !this.keepScreenOnState() || this.document.hidden) {
        try {
          await nextSentinel.release();
        } catch {
          /* Ignore release errors for superseded wake locks. */
        }
        return;
      }

      const onRelease = (): void => {
        if (this.sentinel === nextSentinel) {
          this.clearSentinelReference();
        }
      };

      this.sentinel = nextSentinel;
      this.sentinelReleaseListener = onRelease;
      nextSentinel.addEventListener('release', onRelease);
      this.activeState.set(!nextSentinel.released);
    } catch {
      /* Browsers may reject wake lock under low battery or policy restrictions. */
      this.activeState.set(false);
    } finally {
      this.acquiring = false;
    }
  }

  private async release(): Promise<void> {
    const current = this.sentinel;
    this.clearSentinelReference();
    if (!current || current.released) return;
    try {
      await current.release();
    } catch {
      /* Ignore release failures if the browser already reclaimed the lock. */
    }
  }

  private clearSentinelReference(): void {
    if (this.sentinel && this.sentinelReleaseListener) {
      this.sentinel.removeEventListener('release', this.sentinelReleaseListener);
    }
    this.sentinel = null;
    this.sentinelReleaseListener = null;
    this.activeState.set(false);
  }

  private attachVisibilityListener(): void {
    if (!isPlatformBrowser(this.platformId) || this.visibilityListening) return;
    this.document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.visibilityListening = true;
  }

  private detachVisibilityListener(): void {
    if (!this.visibilityListening) return;
    this.document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.visibilityListening = false;
  }

  private readStoredPreference(): boolean {
    const stored = this.storage.getString('local', KEEP_SCREEN_ON_STORAGE_KEY);
    return stored !== 'false';
  }
}
