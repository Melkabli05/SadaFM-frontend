import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  afterNextRender,
  computed,
  DestroyRef,
  effect,
  inject,
  Injector,
  isDevMode,
  PLATFORM_ID,
  Service,
  signal,
  untracked,
} from '@angular/core';
import {
  MatSnackBar,
  type MatSnackBarRef,
  type TextOnlySnackBar,
} from '@angular/material/snack-bar';
import { SwUpdate, type VersionReadyEvent } from '@angular/service-worker';
import { filter } from 'rxjs';
import { PWA_PROMPTED_VERSION_KEY } from '../../shared/constants/storage-keys.constants';
import { BrowserStorage } from './browser-storage';
import { GoogleAnalyticsService } from './google-analytics';

interface InstallPromptOutcome {
  readonly outcome: 'accepted' | 'dismissed';
}

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void | InstallPromptOutcome>;
  readonly userChoice?: Promise<InstallPromptOutcome>;
}

interface EarlyPwaCapture {
  prompt: Event | null;
  installed: boolean;
}

const INSTALLED_DISPLAY_MODES = [
  '(display-mode: standalone)',
  '(display-mode: minimal-ui)',
  '(display-mode: fullscreen)',
  '(display-mode: window-controls-overlay)',
] as const;

function isBeforeInstallPromptEvent(event: unknown): event is BeforeInstallPromptEvent {
  return (
    typeof event === 'object' &&
    event !== null &&
    'prompt' in event &&
    typeof Reflect.get(event, 'prompt') === 'function'
  );
}

function isInstallOutcome(value: unknown): value is InstallPromptOutcome {
  if (typeof value !== 'object' || value === null || !('outcome' in value)) {
    return false;
  }
  const outcome = Reflect.get(value, 'outcome');
  return outcome === 'accepted' || outcome === 'dismissed';
}

function isStandaloneNavigator(nav: Navigator): boolean {
  return 'standalone' in nav && Reflect.get(nav, 'standalone') === true;
}

function readEarlyCapture(win: Window): EarlyPwaCapture | null {
  const raw = Reflect.get(win, '__SadaFMPwa');
  if (typeof raw !== 'object' || raw === null) {
    return null;
  }
  if ('prompt' in raw && 'installed' in raw) {
    return raw as EarlyPwaCapture;
  }
  return null;
}

@Service()
export class PwaService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly snackBar = inject(MatSnackBar);
  private readonly swUpdate = inject(SwUpdate, { optional: true });
  private readonly storage = inject(BrowserStorage, { optional: true });
  private readonly analytics = inject(GoogleAnalyticsService);

  private readonly deferredPrompt = signal<BeforeInstallPromptEvent | null>(null);
  private readonly isOnlineState = signal(true);
  private readonly isStandaloneState = signal(false);
  private readonly updateAvailableState = signal(false);
  private readonly deferUpdatePromptState = signal(false);
  private waitingWorker: ServiceWorker | null = null;
  private pendingUpdatePrompt = false;
  private pendingUpdateVersionHash: string | null = null;
  private readonly notifiedVersionHashes = new Set<string>();
  private updateSnackBarRef: MatSnackBarRef<TextOnlySnackBar> | null = null;
  private initialized = false;
  private reloadingForUpdate = false;
  private pendingHydrationPrompt: BeforeInstallPromptEvent | null = null;

  readonly isOnline = this.isOnlineState.asReadonly();
  readonly isStandalone = this.isStandaloneState.asReadonly();
  readonly updateAvailable = this.updateAvailableState.asReadonly();

  readonly canInstall = computed(() => !this.isStandalone() && this.deferredPrompt() !== null);
  readonly isIosInstallable = computed(() => {
    if (!isPlatformBrowser(this.platformId) || this.isStandalone() || this.canInstall()) {
      return false;
    }
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const isIos = /iPad|iPhone|iPod/.test(ua);
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
    return isIos && isSafari;
  });

  constructor() {
    effect(() => {
      const deferred = this.deferUpdatePromptState();
      if (!deferred && this.pendingUpdatePrompt && (this.waitingWorker || this.swUpdate?.isEnabled)) {
        untracked(() => {
          this.pendingUpdatePrompt = false;
          this.applyUpdate();
        });
      }
    });
  }

  setDeferUpdatePrompt(defer: boolean): void {
    this.deferUpdatePromptState.set(defer);
  }

  init(): void {
    if (this.initialized || !isPlatformBrowser(this.platformId)) return;
    this.initialized = true;

    const win = this.document.defaultView;
    if (!win) return;

    this.isOnlineState.set(typeof navigator !== 'undefined' ? navigator.onLine : true);

    const displayModeQueries =
      typeof win.matchMedia === 'function'
        ? INSTALLED_DISPLAY_MODES.map((query) => win.matchMedia(query))
        : [];
    const navStandalone = typeof navigator !== 'undefined' && isStandaloneNavigator(navigator);
    const twaReferrer = this.document.referrer.startsWith('android-app://');
    const earlyCapture = readEarlyCapture(win);
    const computeInstalled = (): boolean =>
      Boolean(
        earlyCapture?.installed ||
          navStandalone ||
          twaReferrer ||
          displayModeQueries.some((media) => media.matches),
      );
    this.isStandaloneState.set(computeInstalled());

    // Defer exposing pre-captured install UI until after SSR hydration completes to avoid NG0500.
    const isSsrHydrating = Boolean(this.document.querySelector('[ng-server-context]'));
    let hydrated = !isSsrHydrating;

    const adoptPrompt = (event: BeforeInstallPromptEvent): void => {
      if (this.isStandaloneState()) return;
      if (!hydrated) {
        this.pendingHydrationPrompt = event;
        return;
      }
      this.deferredPrompt.set(event);
    };

    const adoptEarlyCapture = (): void => {
      const captured = this.pendingHydrationPrompt ?? earlyCapture?.prompt ?? null;
      this.pendingHydrationPrompt = null;
      if (earlyCapture) {
        earlyCapture.prompt = null;
      }
      if (earlyCapture?.installed) {
        this.deferredPrompt.set(null);
        this.isStandaloneState.set(true);
        return;
      }
      if (isBeforeInstallPromptEvent(captured) && !this.isStandaloneState()) {
        this.deferredPrompt.set(captured);
      }
    };

    if (hydrated) {
      adoptEarlyCapture();
    } else {
      afterNextRender(
        () => {
          hydrated = true;
          adoptEarlyCapture();
        },
        { injector: this.injector },
      );
    }

    const onOnline = (): void => this.isOnlineState.set(true);
    const onOffline = (): void => this.isOnlineState.set(false);
    const onBeforeInstallPrompt = (event: Event): void => {
      if (!isBeforeInstallPromptEvent(event)) return;
      event.preventDefault();
      if (earlyCapture) {
        earlyCapture.prompt = null;
      }
      adoptPrompt(event);
    };
    const onAppInstalled = (): void => {
      // The browser fires this once, at install time. Installs that
      // happened before this service initialized are not counted: there is
      // no event for them, only the standalone display-mode state.
      this.analytics.sendEvent('pwa_installed');
      if (earlyCapture) {
        earlyCapture.prompt = null;
        earlyCapture.installed = true;
      }
      this.pendingHydrationPrompt = null;
      this.deferredPrompt.set(null);
      this.isStandaloneState.set(true);
    };
    const onDisplayModeChange = (): void => {
      const installed = computeInstalled();
      this.isStandaloneState.set(installed);
      if (installed) {
        this.pendingHydrationPrompt = null;
        this.deferredPrompt.set(null);
      }
    };

    win.addEventListener('online', onOnline);
    win.addEventListener('offline', onOffline);
    win.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    win.addEventListener('appinstalled', onAppInstalled);
    for (const query of displayModeQueries) {
      query.addEventListener('change', onDisplayModeChange);
    }

    this.destroyRef.onDestroy(() => {
      win.removeEventListener('online', onOnline);
      win.removeEventListener('offline', onOffline);
      win.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      win.removeEventListener('appinstalled', onAppInstalled);
      for (const query of displayModeQueries) {
        query.removeEventListener('change', onDisplayModeChange);
      }
    });

    this.checkInstalledRelatedApps();

    if ('serviceWorker' in navigator) {
      this.registerServiceWorker(win);
    }
  }

  promptInstall(onDone?: (outcome: 'accepted' | 'dismissed' | 'unavailable') => void): void {
    const promptEvent = this.deferredPrompt();
    if (!promptEvent) {
      onDone?.('unavailable');
      return;
    }
    this.deferredPrompt.set(null);
    const win = this.document.defaultView;
    const earlyCapture = win ? readEarlyCapture(win) : null;
    if (earlyCapture) {
      earlyCapture.prompt = null;
    }

    void Promise.resolve(promptEvent.prompt())
      .then((directResult) => {
        if (isInstallOutcome(directResult)) {
          return directResult;
        }
        return promptEvent.userChoice ?? Promise.resolve({ outcome: 'dismissed' as const });
      })
      .then(
        ({ outcome }) => {
          if (outcome === 'accepted') {
            this.isStandaloneState.set(true);
            if (earlyCapture) {
              earlyCapture.installed = true;
            }
          }
          onDone?.(outcome);
        },
        () => onDone?.('dismissed'),
      );
  }

  applyUpdate(): void {
    if (this.reloadingForUpdate) return;
    const win = this.document.defaultView;
    const versionHash = this.pendingUpdateVersionHash;
    if (versionHash) {
      // One automatic reload per version per tab session: if the new bundle
      // still reports the same pending version after reloading, fall back to
      // the manual prompt instead of looping.
      if (this.storage?.getString('session', PWA_PROMPTED_VERSION_KEY) === versionHash) {
        this.showUpdateSnackbar();
        return;
      }
      this.storage?.setString('session', PWA_PROMPTED_VERSION_KEY, versionHash);
      this.markVersionPrompted(versionHash);
    }
    if (this.swUpdate?.isEnabled) {
      this.reloadingForUpdate = true;
      void this.swUpdate
        .activateUpdate()
        .then(() => {
          win?.location.reload();
        })
        .catch(() => {
          this.reloadingForUpdate = false;
          this.showUpdateSnackbar();
        });
      return;
    }
    if (!this.waitingWorker) return;
    this.reloadingForUpdate = true;
    this.waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  }

  private checkInstalledRelatedApps(): void {
    if (typeof navigator === 'undefined') return;
    const getRelated = Reflect.get(navigator, 'getInstalledRelatedApps');
    if (typeof getRelated !== 'function') return;
    try {
      const result: unknown = getRelated.call(navigator);
      if (result && typeof (result as Promise<unknown>).then === 'function') {
        void (result as Promise<unknown>)
          .then((apps) => {
            if (Array.isArray(apps) && apps.length > 0) {
              this.pendingHydrationPrompt = null;
              this.deferredPrompt.set(null);
              this.isStandaloneState.set(true);
            }
          })
          .catch(() => undefined);
      }
    } catch {
      // Blocked inside cross-origin iframes or unsupported contexts.
    }
  }

  private registerServiceWorker(win: Window): void {
    if (isDevMode()) {
      if (typeof navigator.serviceWorker.getRegistrations === 'function') {
        void navigator.serviceWorker
          .getRegistrations()
          .then((regs) => Promise.all(regs.map((reg) => reg.unregister())))
          .catch(() => undefined);
      }
      if (typeof caches !== 'undefined') {
        void caches
          .keys()
          .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
          .catch(() => undefined);
      }
      return;
    }

    if (this.swUpdate?.isEnabled) {
      const sub = this.swUpdate.versionUpdates
        .pipe(
          filter(
            (event): event is VersionReadyEvent =>
              event.type === 'VERSION_READY' &&
              event.currentVersion.hash !== event.latestVersion.hash,
          ),
        )
        .subscribe((event) => this.notifyUpdate(undefined, event.latestVersion.hash));
      const unrecoverableSub = this.swUpdate.unrecoverable.subscribe(() => {
        // Cached shell no longer matches the server: one guarded reload
        // fetches a consistent bundle instead of staying broken.
        if (this.reloadingForUpdate) return;
        if (this.storage?.getString('session', PWA_PROMPTED_VERSION_KEY) === 'unrecoverable') {
          return;
        }
        this.storage?.setString('session', PWA_PROMPTED_VERSION_KEY, 'unrecoverable');
        this.reloadingForUpdate = true;
        win.location.reload();
      });
      // Actively look for a new version: on load, when the tab regains
      // focus/visibility, when connectivity returns, and every 30 minutes.
      // A stale bundle (e.g. an old Sign in) can otherwise sit behind the
      // service worker indefinitely in a long-lived tab.
      const check = (): void => {
        void this.swUpdate?.checkForUpdate().catch(() => undefined);
      };
      check();
      const retryTimers = [2_000, 10_000].map((delay) => win.setTimeout(check, delay));
      const interval = win.setInterval(check, 30 * 60_000);
      const onVisible = (): void => {
        if (this.document.visibilityState === 'visible') check();
      };
      win.addEventListener('focus', check);
      win.addEventListener('online', check);
      this.document.addEventListener('visibilitychange', onVisible);
      this.destroyRef.onDestroy(() => {
        sub.unsubscribe();
        unrecoverableSub.unsubscribe();
        retryTimers.forEach((timer) => win.clearTimeout(timer));
        win.clearInterval(interval);
        win.removeEventListener('focus', check);
        win.removeEventListener('online', check);
        this.document.removeEventListener('visibilitychange', onVisible);
      });
      return;
    }

    const onControllerChange = (): void => {
      if (!this.reloadingForUpdate) return;
      this.reloadingForUpdate = false;
      win.location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    this.destroyRef.onDestroy(() =>
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange),
    );

    void navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((registration) => {
        void registration.update().catch(() => undefined);
        if (registration.waiting) {
          this.notifyUpdate(registration.waiting);
        }
        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              this.notifyUpdate(installing);
            }
          });
        });
      })
      .catch(() => undefined);
  }

  private hasPromptedVersion(versionHash: string): boolean {
    if (this.notifiedVersionHashes.has(versionHash)) {
      return true;
    }
    return this.storage?.getString('local', PWA_PROMPTED_VERSION_KEY) === versionHash;
  }

  private markVersionPrompted(versionHash: string): void {
    this.notifiedVersionHashes.add(versionHash);
    this.storage?.setString('local', PWA_PROMPTED_VERSION_KEY, versionHash);
  }

  private notifyUpdate(worker?: ServiceWorker, versionHash?: string): void {
    if (versionHash && versionHash === this.pendingUpdateVersionHash && this.reloadingForUpdate) {
      return;
    }
    this.waitingWorker = worker ?? null;
    this.pendingUpdateVersionHash = versionHash ?? null;
    this.updateAvailableState.set(true);
    if (this.deferUpdatePromptState()) {
      // In a live room: wait until the user leaves, then apply (see the
      // constructor effect). Never reload mid-conversation.
      this.pendingUpdatePrompt = true;
      return;
    }
    this.pendingUpdatePrompt = false;
    this.applyUpdate();
  }

  private showUpdateSnackbar(): void {
    if (this.updateSnackBarRef) {
      return;
    }
    const versionHash = this.pendingUpdateVersionHash;
    if (versionHash) {
      this.markVersionPrompted(versionHash);
    }
    const ref = this.snackBar.open('SadaFM has an update.', 'Reload', {
      duration: 0,
      horizontalPosition: 'center',
      verticalPosition: 'bottom',
    });
    this.updateSnackBarRef = ref;
    const actionSub = ref.onAction().subscribe(() => this.applyUpdate());
    const dismissSub = ref.afterDismissed?.().subscribe(() => {
      if (this.updateSnackBarRef === ref) {
        this.updateSnackBarRef = null;
      }
    });
    this.destroyRef.onDestroy(() => {
      actionSub.unsubscribe();
      dismissSub?.unsubscribe();
    });
  }
}
