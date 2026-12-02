import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BG_AUDIO_NOTICE_DISMISSED_STORAGE_KEY } from '../../shared/constants/storage-keys.constants';
import {
  IOS_BACKGROUND_AUDIO_NOTICE,
  IOS_PWA_BACKGROUND_AUDIO_NOTICE,
  PlatformAudioNoticeService,
} from './platform-audio-notice';

describe('PlatformAudioNoticeService', () => {
  const originalUa = Object.getOwnPropertyDescriptor(navigator, 'userAgent');
  const originalPlatform = Object.getOwnPropertyDescriptor(
    navigator,
    'platform',
  );
  const originalTouchPoints = Object.getOwnPropertyDescriptor(
    navigator,
    'maxTouchPoints',
  );
  const originalStandalone = Object.getOwnPropertyDescriptor(
    navigator,
    'standalone',
  );

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
    if (originalUa) {
      Object.defineProperty(navigator, 'userAgent', originalUa);
    }
    if (originalPlatform) {
      Object.defineProperty(navigator, 'platform', originalPlatform);
    }
    if (originalTouchPoints) {
      Object.defineProperty(navigator, 'maxTouchPoints', originalTouchPoints);
    }
    if (originalStandalone) {
      Object.defineProperty(navigator, 'standalone', originalStandalone);
    } else {
      Reflect.deleteProperty(navigator, 'standalone');
    }
  });

  it('shows one-time notice on iPhone and persists dismissal', () => {
    Object.defineProperty(navigator, 'userAgent', {
      configurable: true,
      value:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15',
    });

    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    const service = TestBed.inject(PlatformAudioNoticeService);

    expect(service.isIos()).toBe(true);
    expect(service.isIosStandalone()).toBe(false);
    expect(service.message).toBe(IOS_BACKGROUND_AUDIO_NOTICE);
    expect(service.shouldShowNotice(false)).toBe(false);
    expect(service.shouldShowNotice(true)).toBe(true);

    service.dismiss();
    expect(service.shouldShowNotice(true)).toBe(false);
    expect(localStorage.getItem(BG_AUDIO_NOTICE_DISMISSED_STORAGE_KEY)).toBe(
      'true',
    );
  });

  it('tailors the notice for installed iOS standalone PWAs', () => {
    Object.defineProperty(navigator, 'userAgent', {
      configurable: true,
      value:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15',
    });
    Object.defineProperty(navigator, 'standalone', {
      configurable: true,
      value: true,
    });

    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    const service = TestBed.inject(PlatformAudioNoticeService);

    expect(service.isIos()).toBe(true);
    expect(service.isIosStandalone()).toBe(true);
    expect(service.message).toBe(IOS_PWA_BACKGROUND_AUDIO_NOTICE);
  });

  it('detects iPadOS reporting MacIntel with touch points > 1', () => {
    Object.defineProperty(navigator, 'userAgent', {
      configurable: true,
      value: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
    });
    Object.defineProperty(navigator, 'platform', {
      configurable: true,
      value: 'MacIntel',
    });
    Object.defineProperty(navigator, 'maxTouchPoints', {
      configurable: true,
      value: 5,
    });

    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    const service = TestBed.inject(PlatformAudioNoticeService);

    expect(service.isIos()).toBe(true);
    expect(service.shouldShowNotice(true)).toBe(true);
  });

  it('does not show notice on Android or desktop browsers', () => {
    Object.defineProperty(navigator, 'userAgent', {
      configurable: true,
      value:
        'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 Chrome/134.0.0.0 Mobile Safari/537.36',
    });
    Object.defineProperty(navigator, 'platform', {
      configurable: true,
      value: 'Linux armv8l',
    });
    Object.defineProperty(navigator, 'maxTouchPoints', {
      configurable: true,
      value: 5,
    });

    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    const service = TestBed.inject(PlatformAudioNoticeService);

    expect(service.isIos()).toBe(false);
    expect(service.shouldShowNotice(true)).toBe(false);
  });
});
