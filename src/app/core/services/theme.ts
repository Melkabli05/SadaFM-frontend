import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { computed, DestroyRef, inject, PLATFORM_ID, Service, signal } from '@angular/core';
import { COLOR_SCHEME_STORAGE_KEY } from '../../shared/constants/storage-keys.constants';
import { type ColorScheme, isThemePreference, type ThemePreference } from '../models/theme.model';
import { Subject } from 'rxjs';
import { BrowserStorage } from './browser-storage';

const THEME_COLOR_BY_SCHEME = {
  light: '#f5fafa',
  dark: '#101819',
} as const satisfies Record<ColorScheme, string>;

@Service()
export class ThemeService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly storage = inject(BrowserStorage);

  private readonly preferenceState = signal<ThemePreference>('light');
  private readonly systemScheme = signal<ColorScheme>('light');

  private readonly changes = new Subject<ThemePreference>();
  readonly preferenceChanges = this.changes.asObservable();
  readonly preference = this.preferenceState.asReadonly();
  readonly colorScheme = computed<ColorScheme>(() => {
    const pref = this.preferenceState();
    return pref === 'system' ? this.systemScheme() : pref;
  });
  readonly isDark = computed(() => this.colorScheme() === 'dark');

  constructor() {
    if (!isPlatformBrowser(this.platformId)) return;

    const mediaQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;
    this.systemScheme.set(mediaQuery?.matches ? 'dark' : 'light');

    if (mediaQuery) {
      const onSystemChange = (event: MediaQueryListEvent): void => {
        const next: ColorScheme = event.matches ? 'dark' : 'light';
        this.systemScheme.set(next);
        if (this.preferenceState() === 'system') {
          this.syncThemeColorMeta(next);
        }
      };
      mediaQuery.addEventListener('change', onSystemChange);
      this.destroyRef.onDestroy(() => mediaQuery.removeEventListener('change', onSystemChange));
    }

    const saved = this.storage.getString('local', COLOR_SCHEME_STORAGE_KEY);
    this.applyPreference(isThemePreference(saved) ? saved : 'light');
  }

  setPreference(preference: ThemePreference): void {
    this.applySyncedPreference(preference);
    this.changes.next(preference);
  }

  applySyncedPreference(preference: ThemePreference): void {
    this.applyPreference(preference);
    if (isPlatformBrowser(this.platformId)) {
      this.storage.setString('local', COLOR_SCHEME_STORAGE_KEY, preference);
    }
  }

  private applyPreference(preference: ThemePreference): void {
    this.preferenceState.set(preference);
    if (!isPlatformBrowser(this.platformId)) return;
    this.document.documentElement.style.colorScheme = preference === 'system' ? 'light dark' : preference;
    this.syncThemeColorMeta(this.colorScheme());
  }

  setColorScheme(scheme: ColorScheme): void {
    this.setPreference(scheme);
  }

  toggle(): void {
    this.setPreference(this.colorScheme() === 'dark' ? 'light' : 'dark');
  }

  private syncThemeColorMeta(scheme: ColorScheme): void {
    const head = this.document.head;
    if (!head) return;
    let meta = head.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) {
      meta = this.document.createElement('meta');
      meta.name = 'theme-color';
      head.appendChild(meta);
    }
    meta.content = THEME_COLOR_BY_SCHEME[scheme];
  }
}
