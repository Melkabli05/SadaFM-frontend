import { isPlatformBrowser } from '@angular/common';
import {
  computed,
  DestroyRef,
  effect,
  EnvironmentInjector,
  inject,
  PLATFORM_ID,
  Service,
  signal,
  untracked,
} from '@angular/core';
import { IdentityStore } from '../../../core/auth/identity';
import { ThemeService } from '../../../core/services/theme';
import type { AppStore } from '../../../core/store/app.store';
import type { VoiceRoomDto } from '../../../shared/models/voice-room.model';
import type { RoomsStore } from '../../rooms/store/rooms.store';

export interface HomeGreeting {
  readonly text: string;
  readonly lang: string;
  readonly dir?: 'ltr' | 'rtl';
}

const HOME_GREETINGS: readonly [HomeGreeting, ...HomeGreeting[]] = [
  { text: 'Hola', lang: 'es', dir: 'ltr' },
  { text: 'Hello', lang: 'en', dir: 'ltr' },
  { text: 'مرحبا', lang: 'ar', dir: 'rtl' },
  { text: 'こんにちは', lang: 'ja', dir: 'ltr' },
  { text: 'Bonjour', lang: 'fr', dir: 'ltr' },
  { text: 'Ciao', lang: 'it', dir: 'ltr' },
];

/**
 * Home feature store: manages the landing greeting cycle and defers importing
 * authenticated AppStore / RoomsStore (and LiveKit / MatDialog / countries-list bundles)
 * unless signed in.
 */
@Service({ autoProvided: false })
export class HomeStore {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly envInjector = inject(EnvironmentInjector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly identity = inject(IdentityStore);
  private readonly theme = inject(ThemeService);

  private readonly loadedAppStore = signal<AppStore | null>(null);
  private readonly loadedRoomsStore = signal<RoomsStore | null>(null);
  private readonly loadedLanguageLabelFor = signal<((code: string) => string) | null>(null);
  private authenticatedLoadPromise: Promise<void> | null = null;
  private deferredLoadTimer: ReturnType<typeof setTimeout> | null = null;

  readonly greetings = HOME_GREETINGS;
  readonly greetingIndex = signal(1);
  readonly selectedRoomIndex = signal(0);
  readonly autoCyclePaused = signal(false);

  readonly isAuthenticated = this.identity.isAuthenticated;
  readonly isAuthLoading = this.identity.isLoading;
  readonly isDark = this.theme.isDark;
  readonly activeRoomId = computed<string | null>(
    () => this.loadedAppStore()?.activeRoomId() ?? null,
  );
  readonly rooms = computed<readonly VoiceRoomDto[]>(
    () => this.loadedRoomsStore()?.rooms() ?? [],
  );

  readonly activeGreeting = computed(
    () => this.greetings[this.greetingIndex()] ?? this.greetings[0],
  );

  readonly liveSummary = computed(() => {
    if (!this.isAuthenticated()) return 'Drop-in voice rooms';
    const count = this.loadedRoomsStore()?.liveCount() ?? 0;
    if (count <= 0) return 'Start the first room';
    return count === 1 ? '1 open now' : `${count} open now`;
  });

  readonly selectedRoom = computed<VoiceRoomDto | null>(() => {
    const list = this.rooms();
    if (list.length === 0) return null;
    const idx = this.selectedRoomIndex() % list.length;
    return list[idx] ?? list[0] ?? null;
  });

  readonly selectedRoomMeta = computed(() => {
    const room = this.selectedRoom();
    if (!room) return '';
    const labelFor = this.loadedLanguageLabelFor();
    const langLabel = labelFor ? labelFor(room.targetLanguage) : room.targetLanguage;
    return `${langLabel} · ${room.speakers.length} speaking · ${room.participantCount} participant${room.participantCount === 1 ? '' : 's'} · ${room.maxStageSeats} seats`;
  });

  readonly activeCounterLabel = computed(() => {
    const total = this.rooms().length;
    if (total === 0) return '00 / 00';
    const current = (this.selectedRoomIndex() % total) + 1;
    return `${String(current).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
  });

  constructor() {
    effect(() => {
      if (isPlatformBrowser(this.platformId) && this.identity.isAuthenticated()) {
        untracked(() => this.scheduleAuthenticatedStoresLoad());
      } else {
        untracked(() => this.cancelScheduledLoad());
      }
    });
    this.destroyRef.onDestroy(() => this.cancelScheduledLoad());
  }

  cycleGreeting(): void {
    this.greetingIndex.update((i) => (i + 1) % this.greetings.length);
  }

  cycleRoom(manual = true): boolean {
    const total = this.rooms().length;
    if (total < 2) return false;
    if (manual) {
      this.autoCyclePaused.set(true);
    }
    this.selectedRoomIndex.update((i) => (i + 1) % total);
    return true;
  }

  setAutoCyclePaused(paused: boolean): void {
    this.autoCyclePaused.set(paused);
  }

  toggleTheme(): void {
    this.theme.toggle();
  }

  openStartRoom(destroyRef: DestroyRef): void {
    if (!isPlatformBrowser(this.platformId)) return;
    void this.ensureAuthenticatedStoresLoaded().then(() => {
      if (destroyRef.destroyed || this.destroyRef.destroyed) return;
      this.loadedAppStore()?.openStartRoom(destroyRef);
    });
  }

  private scheduleAuthenticatedStoresLoad(): void {
    if (
      this.loadedAppStore() ||
      this.authenticatedLoadPromise ||
      this.deferredLoadTimer !== null ||
      this.destroyRef.destroyed
    ) {
      return;
    }
    this.deferredLoadTimer = setTimeout(() => {
      this.deferredLoadTimer = null;
      if (!this.destroyRef.destroyed && this.identity.isAuthenticated()) {
        void this.ensureAuthenticatedStoresLoaded();
      }
    }, 250);
  }

  private cancelScheduledLoad(): void {
    if (this.deferredLoadTimer !== null) {
      clearTimeout(this.deferredLoadTimer);
      this.deferredLoadTimer = null;
    }
  }

  private ensureAuthenticatedStoresLoaded(): Promise<void> {
    if (this.loadedAppStore() && this.loadedRoomsStore()) {
      return Promise.resolve();
    }
    if (!this.authenticatedLoadPromise) {
      this.authenticatedLoadPromise = Promise.all([
        import('../../../core/store/app.store'),
        import('../../rooms/store/rooms.store'),
        import('../../../core/utils/language-codes'),
      ]).then(([appMod, roomsMod, langMod]) => {
        if (this.destroyRef.destroyed) return;
        this.loadedAppStore.set(this.envInjector.get(appMod.AppStore));
        this.loadedRoomsStore.set(this.envInjector.get(roomsMod.RoomsStore));
        this.loadedLanguageLabelFor.set(langMod.languageLabelFor);
      });
    }
    return this.authenticatedLoadPromise;
  }
}
