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

  it('defers the update snackbar while in a room and shows it after leaving', () => {
    const snackBar = TestBed.inject(MatSnackBar);
    const openSpy = vi.spyOn(snackBar, 'open');
    const pwa = TestBed.inject(PwaService);
    pwa.setDeferUpdatePrompt(true);

    const fakeWorker = { postMessage: vi.fn() } as unknown as ServiceWorker;
    Reflect.apply(
      Reflect.get(pwa, 'notifyUpdate') as (w: ServiceWorker) => void,
      pwa,
      [fakeWorker],
    );

    expect(pwa.updateAvailable()).toBe(true);
    expect(openSpy).not.toHaveBeenCalled();

    pwa.setDeferUpdatePrompt(false);
    TestBed.tick();

    expect(openSpy).toHaveBeenCalledWith(
      'SadaFM has an update.',
      'Reload',
      expect.objectContaining({ duration: 0 }),
    );
  });

  it('shows the update snackbar only once per version hash across refreshes and ignores matching hashes', () => {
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
            activateUpdate: vi.fn().mockResolvedValue(true),
          },
        },
      ],
    });

    const pwa = TestBed.inject(PwaService);
    Reflect.apply(
      Reflect.get(pwa, 'notifyUpdate') as (w: ServiceWorker | undefined, h: string) => void,
      pwa,
      [undefined, 'hash-v2'],
    );
    expect(openSpy).toHaveBeenCalledTimes(1);

    // Repeating the same version hash (e.g., on page refresh) does not reopen the snackbar
    Reflect.apply(
      Reflect.get(pwa, 'notifyUpdate') as (w: ServiceWorker | undefined, h: string) => void,
      pwa,
      [undefined, 'hash-v2'],
    );
    expect(openSpy).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem(PWA_PROMPTED_VERSION_KEY)).toBe('hash-v2');

    // A genuinely new version hash notifies again once
    Reflect.apply(
      Reflect.get(pwa, 'notifyUpdate') as (w: ServiceWorker | undefined, h: string) => void,
      pwa,
      [undefined, 'hash-v3'],
    );
    expect(openSpy).toHaveBeenCalledTimes(2);
    expect(window.localStorage.getItem(PWA_PROMPTED_VERSION_KEY)).toBe('hash-v3');
  });
});
