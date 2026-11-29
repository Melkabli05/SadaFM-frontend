import { DOCUMENT } from '@angular/common';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { KEEP_SCREEN_ON_STORAGE_KEY } from '../../shared/constants/storage-keys.constants';
import { WakeLockService } from './wake-lock';

class FakeWakeLockSentinel extends EventTarget implements WakeLockSentinel {
  released = false;
  readonly type: WakeLockType = 'screen';
  onrelease: ((this: WakeLockSentinel, ev: Event) => unknown) | null = null;

  async release(): Promise<void> {
    this.released = true;
    this.dispatchEvent(new Event('release'));
  }
}

describe('WakeLockService', () => {
  const originalWakeLock = Object.getOwnPropertyDescriptor(
    navigator,
    'wakeLock',
  );
  const originalHidden = Object.getOwnPropertyDescriptor(
    Document.prototype,
    'hidden',
  );

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
    if (originalWakeLock) {
      Object.defineProperty(navigator, 'wakeLock', originalWakeLock);
    } else {
      Reflect.deleteProperty(navigator, 'wakeLock');
    }
    if (originalHidden) {
      Object.defineProperty(document, 'hidden', originalHidden);
    }
    vi.restoreAllMocks();
  });

  it('defaults keepScreenOn to true and persists preference changes', async () => {
    const sentinel = new FakeWakeLockSentinel();
    const request = vi.fn().mockResolvedValue(sentinel);
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: { request },
    });

    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    const service = TestBed.inject(WakeLockService);

    expect(service.supported).toBe(true);
    expect(service.keepScreenOn()).toBe(true);

    await service.setRoomActive(true);
    expect(request).toHaveBeenCalledWith('screen');
    expect(service.active()).toBe(true);

    await service.setKeepScreenOn(false);
    expect(localStorage.getItem(KEEP_SCREEN_ON_STORAGE_KEY)).toBe('false');
    expect(sentinel.released).toBe(true);
    expect(service.active()).toBe(false);
  });

  it('re-acquires wake lock on visibilitychange when returning to visible room', async () => {
    const first = new FakeWakeLockSentinel();
    const second = new FakeWakeLockSentinel();
    const request = vi
      .fn()
      .mockResolvedValueOnce(first)
      .mockResolvedValueOnce(second);
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: { request },
    });

    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    const doc = TestBed.inject(DOCUMENT);
    const service = TestBed.inject(WakeLockService);

    await service.setRoomActive(true);
    expect(service.active()).toBe(true);

    // Simulate OS releasing wake lock when tab hides.
    await first.release();
    expect(service.active()).toBe(false);

    Object.defineProperty(doc, 'hidden', { configurable: true, value: false });
    doc.dispatchEvent(new Event('visibilitychange'));

    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    expect(service.active()).toBe(true);

    await service.setRoomActive(false);
    expect(second.released).toBe(true);
    expect(service.active()).toBe(false);
  });

  it('handles unsupported browsers and wakeLock request rejections gracefully', async () => {
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        request: vi.fn().mockRejectedValue(new DOMException('Low battery')),
      },
    });

    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    const service = TestBed.inject(WakeLockService);

    await expect(service.setRoomActive(true)).resolves.toBeUndefined();
    expect(service.active()).toBe(false);
  });
});
