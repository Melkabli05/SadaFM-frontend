import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { SwUpdate, type VersionReadyEvent } from '@angular/service-worker';
import { of, Subject } from 'rxjs';
import { vi } from 'vitest';
import { PWA_PROMPTED_VERSION_KEY } from '../../shared/constants/storage-keys.constants';
import { PwaService } from './pwa';

describe('PwaService', () => {
  beforeEach(() => {
    Reflect.deleteProperty(window, '__SadaFMPwa');
    window.localStorage.removeItem(PWA_PROMPTED_VERSION_KEY);
    window.sessionStorage.removeItem(PWA_PROMPTED_VERSION_KEY);
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: MatSnackBar,
          useValue: { open: vi.fn(() => ({ onAction: () => of(undefined) })) },
        },
      ],
    });
  });

  afterEach(() => {
    Reflect.deleteProperty(window, '__SadaFMPwa');
    window.localStorage.removeItem(PWA_PROMPTED_VERSION_KEY);
    window.sessionStorage.removeItem(PWA_PROMPTED_VERSION_KEY);
  });

  it('tracks online/offline events and deferred install prompts', async () => {
    const pwa = TestBed.inject(PwaService);
    pwa.init();

    window.dispatchEvent(new Event('offline'));
    expect(pwa.isOnline()).toBe(false);

    window.dispatchEvent(new Event('online'));
    expect(pwa.isOnline()).toBe(true);

    const prompt = vi.fn().mockResolvedValue(undefined);
    const installEvent = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt,
      userChoice: Promise.resolve({ outcome: 'accepted' as const }),
    });
    window.dispatchEvent(installEvent);
    expect(installEvent.defaultPrevented).toBe(true);
    expect(pwa.canInstall()).toBe(true);

    let outcome: string | undefined;
    pwa.promptInstall((res) => {
      outcome = res;
    });
    expect(prompt).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(outcome).toBe('accepted'));
    expect(pwa.canInstall()).toBe(false);
    expect(pwa.isStandalone()).toBe(true);
  });

  it('adopts a beforeinstallprompt event captured before Angular booted', async () => {
    const prompt = vi.fn().mockResolvedValue({ outcome: 'accepted' as const });
    const earlyEvent = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt,
    });
    Reflect.set(window, '__SadaFMPwa', { prompt: earlyEvent, installed: false });

    const pwa = TestBed.inject(PwaService);
    pwa.init();

    expect(pwa.canInstall()).toBe(true);

    let outcome: string | undefined;
    pwa.promptInstall((res) => {
      outcome = res;
    });
    expect(prompt).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(outcome).toBe('accepted'));
    expect(pwa.canInstall()).toBe(false);
    expect(pwa.isStandalone()).toBe(true);
  });

  it('hides install CTA when appinstalled fires or was captured early', () => {
    Reflect.set(window, '__SadaFMPwa', { prompt: null, installed: true });

    const pwa = TestBed.inject(PwaService);
    pwa.init();

    expect(pwa.isStandalone()).toBe(true);
    expect(pwa.canInstall()).toBe(false);

    const lateEvent = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: vi.fn().mockResolvedValue(undefined),
      userChoice: Promise.resolve({ outcome: 'dismissed' as const }),
    });
    window.dispatchEvent(lateEvent);
    expect(pwa.canInstall()).toBe(false);
  });

  it('defers applying the update while in a room and applies it after leaving', () => {
    const snackBar = TestBed.inject(MatSnackBar);
    const openSpy = vi.spyOn(snackBar, 'open');
    const pwa = TestBed.inject(PwaService);
    pwa.setDeferUpdatePrompt(true);

    const postMessage = vi.fn();
    const fakeWorker = { postMessage } as unknown as ServiceWorker;
    Reflect.apply(
      Reflect.get(pwa, 'notifyUpdate') as (w: ServiceWorker) => void,
      pwa,
      [fakeWorker],
    );

    expect(pwa.updateAvailable()).toBe(true);
    expect(postMessage).not.toHaveBeenCalled();
    expect(openSpy).not.toHaveBeenCalled();

    pwa.setDeferUpdatePrompt(false);
    TestBed.tick();

    expect(postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
  });

  it('activates a ready version once and does not loop on the same hash in one session', async () => {
    TestBed.resetTestingModule();
    const versionUpdates$ = new Subject<VersionReadyEvent>();
    const openSpy = vi.fn(() => ({
      onAction: () => of(undefined),
      afterDismissed: () => of(undefined),
    }));

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: MatSnackBar, useValue: { open: openSpy } },
        {
          provide: SwUpdate,
          useValue: {
            isEnabled: true,
            versionUpdates: versionUpdates$.asObservable(),
            unrecoverable: of(undefined),
            checkForUpdate: vi.fn().mockResolvedValue(false),
            activateUpdate: vi.fn().mockResolvedValue(true),
          },
        },
      ],
    });

    const swUpdate = TestBed.inject(SwUpdate);
    const pwa = TestBed.inject(PwaService);
    const notify = Reflect.get(pwa, 'notifyUpdate') as (
      w: ServiceWorker | undefined,
      h: string,
    ) => void;
    Reflect.apply(notify, pwa, [undefined, 'hash-v2']);
    expect(swUpdate.activateUpdate).toHaveBeenCalledTimes(1);
    expect(openSpy).not.toHaveBeenCalled();
    expect(window.sessionStorage.getItem(PWA_PROMPTED_VERSION_KEY)).toBe('hash-v2');

    // Same hash again in this session: no second activation/reload loop,
    // the manual prompt is the fallback.
    Reflect.set(pwa, 'reloadingForUpdate', false);
    Reflect.apply(notify, pwa, [undefined, 'hash-v2']);
    expect(swUpdate.activateUpdate).toHaveBeenCalledTimes(1);
    expect(openSpy).toHaveBeenCalledTimes(1);
  });
});
