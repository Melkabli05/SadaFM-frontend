import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { COLOR_SCHEME_STORAGE_KEY } from '../../shared/constants/storage-keys.constants';
import { ThemeService } from './theme';

describe('ThemeService', () => {
  beforeEach(() => {
    localStorage.removeItem(COLOR_SCHEME_STORAGE_KEY);
    document.documentElement.style.colorScheme = '';
    document.head.querySelectorAll('meta[name="theme-color"]').forEach((el) => el.remove());
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('defaults to light and switches between light, dark, and system with persistence', () => {
    const theme = TestBed.inject(ThemeService);
    expect(theme.preference()).toBe('light');
    expect(theme.colorScheme()).toBe('light');
    expect(theme.isDark()).toBe(false);

    theme.toggle();
    expect(theme.preference()).toBe('dark');
    expect(theme.colorScheme()).toBe('dark');
    expect(theme.isDark()).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(localStorage.getItem(COLOR_SCHEME_STORAGE_KEY)).toBe('dark');
    expect(document.head.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe(
      '#101819',
    );

    theme.toggle();
    expect(theme.preference()).toBe('light');
    expect(theme.colorScheme()).toBe('light');
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(document.head.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe(
      '#f5fafa',
    );

    theme.setPreference('system');
    expect(theme.preference()).toBe('system');
    expect(document.documentElement.style.colorScheme).toBe('light dark');
    expect(localStorage.getItem(COLOR_SCHEME_STORAGE_KEY)).toBe('system');
  });

  it.each(['light', 'dark'] as const)('restores saved %s', (preference) => {
    localStorage.setItem(COLOR_SCHEME_STORAGE_KEY, preference);
    expect(TestBed.inject(ThemeService).preference()).toBe(preference);
  });

  it.each([null, 'system'] as const)('honors dark OS mode only for explicit System (%s)', (saved) => {
    const originalMatchMedia = window.matchMedia;
    const handlers: ((event: MediaQueryListEvent) => void)[] = [];
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn((query: string) => ({
        matches: query === '(prefers-color-scheme: dark)',
        media: query,
        onchange: null,
        addEventListener: vi.fn((_event: string, cb: (event: MediaQueryListEvent) => void) => {
          handlers.push(cb);
        }),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    try {
      if (saved) localStorage.setItem(COLOR_SCHEME_STORAGE_KEY, saved);
      const theme = TestBed.inject(ThemeService);
      expect(theme.preference()).toBe(saved ?? 'light');
      expect(theme.colorScheme()).toBe(saved ? 'dark' : 'light');
      expect(localStorage.getItem(COLOR_SCHEME_STORAGE_KEY)).toBe(saved);
      theme.setPreference('system');
      expect(theme.colorScheme()).toBe('dark');
      expect(theme.isDark()).toBe(true);
      expect(localStorage.getItem(COLOR_SCHEME_STORAGE_KEY)).toBe('system');

      for (const handler of handlers) {
        handler({ matches: false } as MediaQueryListEvent);
      }
      expect(theme.colorScheme()).toBe('light');

      theme.setPreference('dark');
      for (const handler of handlers) {
        handler({ matches: false } as MediaQueryListEvent);
      }
      expect(theme.colorScheme()).toBe('dark');

      theme.setPreference('system');
      expect(theme.colorScheme()).toBe('light');
    } finally {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: originalMatchMedia,
      });
    }
  });
});
