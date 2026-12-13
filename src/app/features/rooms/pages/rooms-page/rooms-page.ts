import { BreakpointObserver } from '@angular/cdk/layout';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ActivatedRoute, Router } from '@angular/router';
import { getIndexedLanguageOptions } from '../../../../shared/ui/searchable-picker-dialog/picker-catalogs';
import { openSearchablePicker } from '../../../../shared/ui/searchable-picker-dialog/searchable-picker-dialog';
import { PreferencesStore } from '../../../../core/preferences/preferences.store';
import { IdentityStore } from '../../../../core/auth/identity';
import { SocialRelationshipStore } from '../../../../core/auth/social-relationship.store';
import { ToastNotifier } from '../../../../core/services/toast-notifier';
import { PwaService } from '../../../../core/services/pwa';
import { GoogleAnalyticsService } from '../../../../core/services/google-analytics';
import {
  buildRecapCopyText,
  formatRecapDuration,
  RoomRecapService,
} from '../../../room/services/room-recap.service';
import type { RoomSessionRecap } from '../../../room/models/live-room.model';
import type { VoiceRoomDto } from '../../../../shared/models/voice-room.model';
import { openRoomRecapDialog } from '../../../room/ui/room-recap-dialog/room-recap-dialog';
import { conversationStarterFor } from '../../constants/conversation-starters.constants';
import {
  LANGUAGE_FILTER_CHIPS,
  parseRoomLangFilter,
  type LanguageFilterChip,
  type RoomLangFilter,
} from '../../constants/rooms.constants';
import { RoomsFacade } from '../../store/rooms.facade';
import { LanguageChips } from '../../ui/language-chips/language-chips';
import { RoomCard, type RoomRecommendation } from '../../ui/room-card/room-card';
import { DiscoveryBanner, type DiscoveryBannerState } from '../../ui/discovery-banner/discovery-banner';

const MAX_DIRECT_LANGUAGE_FILTERS = 6;

@Component({
  selector: 'app-rooms-page',
  imports: [
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    DiscoveryBanner,
    LanguageChips,
    RoomCard,
  ],
  templateUrl: './rooms-page.html',
  styleUrl: './rooms-page.scss',
})
export class RoomsPage {
  readonly facade = inject(RoomsFacade);
  private readonly identity = inject(IdentityStore);
  private readonly relationships = inject(SocialRelationshipStore);
  private readonly preferences = inject(PreferencesStore);
  private readonly recapService = inject(RoomRecapService);
  private readonly dialog = inject(MatDialog);
  private readonly breakpoints = inject(BreakpointObserver);
  private readonly toast = inject(ToastNotifier);
  private readonly pwa = inject(PwaService, { optional: true });
  private readonly analytics = inject(GoogleAnalyticsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly languageOptions = getIndexedLanguageOptions();
  private readonly languageLabelByCode = new Map(
    this.languageOptions.map(({ item }) => [item.value, item.label]),
  );
  private readonly learningLanguageCodes = computed(
    () =>
      new Set(
        (this.identity.me()?.learningLanguages ?? [])
          .map(({ languageCode }) => parseRoomLangFilter(languageCode))
          .filter((language) => language !== 'all'),
      ),
  );

  readonly completedRecap = this.recapService.completedRecap;
  readonly recapCopied = signal(false);
  private recapCopyTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly queryParams = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });

  private readonly preferredFilter = computed(() =>
    parseRoomLangFilter(
      this.preferences
        .preferences()
        ?.roomLanguages.find((language) => parseRoomLangFilter(language) !== 'all') ?? null,
    ),
  );

  readonly selectedFilter = linkedSignal<RoomLangFilter>(() => {
    const routeFilter = this.queryParams().get('lang');
    if (routeFilter !== null) return parseRoomLangFilter(routeFilter);
    const preferred = this.preferences
      .preferences()
      ?.roomLanguages.find((language) => parseRoomLangFilter(language) !== 'all');
    return parseRoomLangFilter(preferred ?? null);
  });

  readonly filterChips = computed(() => {
    const preferred = this.preferredFilter();
    const selected = this.selectedFilter();
    const learningLanguages = [...this.learningLanguageCodes()];
    const available = new Set(
      this.facade.rooms().map((room) => parseRoomLangFilter(room.targetLanguage)),
    );
    const chips: LanguageFilterChip[] = [{ value: 'all', label: 'All languages' }];
    const included = new Set<string>(['all']);
    const visibleCodes = [
      ...learningLanguages,
      preferred,
      selected,
      ...LANGUAGE_FILTER_CHIPS.slice(1).map((chip) => chip.value),
      ...[...available].sort((a, b) => a.localeCompare(b)),
    ];

    for (const code of visibleCodes) {
      if (chips.length - 1 >= MAX_DIRECT_LANGUAGE_FILTERS) break;
      if (code === 'all' || included.has(code)) continue;
      const label = this.languageLabelByCode.get(code);
      if (!label) continue;
      included.add(code);
      chips.push({
        value: code,
        label:
          code === preferred || learningLanguages.includes(code) ? `For you · ${label}` : label,
      });
    }

    return chips;
  });

  readonly activeFilterLabel = computed(
    () =>
      LANGUAGE_FILTER_CHIPS.find((c) => c.value === this.selectedFilter())?.label ??
      this.languageLabelByCode.get(this.selectedFilter()) ??
      'All languages',
  );
  readonly selectedLanguageLabel = computed(
    () => this.languageLabelByCode.get(this.selectedFilter()) ?? this.activeFilterLabel(),
  );
  readonly roomConnectionAvailable = computed(() => this.pwa?.isOnline() ?? true);
  readonly roomAvailabilityUnknown = computed(
    () => this.facade.error() !== null || !this.roomConnectionAvailable(),
  );
  readonly joiningRoomId = signal<string | null>(null);

  readonly recommendationByRoomId = computed<ReadonlyMap<string, RoomRecommendation>>(() => {
    const learningLanguages = this.learningLanguageCodes();
    const recommendations = new Map<string, RoomRecommendation>();

    for (const room of this.facade.rooms()) {
      if (this.relationships.relationship(room.hostId)?.following) {
        recommendations.set(room.id, {
          kind: 'followed-host',
          label: 'Someone you follow is hosting',
        });
        continue;
      }

      const targetLanguage = parseRoomLangFilter(room.targetLanguage);
      if (learningLanguages.has(targetLanguage)) {
        const label = this.languageLabelByCode.get(targetLanguage) ?? targetLanguage;
        recommendations.set(room.id, {
          kind: 'learning-language',
          label: `Practise ${label}, a language you're learning`,
        });
      }
    }

    return recommendations;
  });

  readonly recommendedRooms = computed(() => {
    const recommendations = this.recommendationByRoomId();
    return this.facade.rooms().filter((room) => recommendations.has(room.id));
  });

  readonly otherRooms = computed(() => {
    const recommendations = this.recommendationByRoomId();
    return this.facade.rooms().filter((room) => !recommendations.has(room.id));
  });

  readonly displayedRooms = computed(() => [...this.recommendedRooms(), ...this.otherRooms()]);
  readonly firstRecommendedRoomId = computed(() => this.recommendedRooms()[0]?.id ?? null);
  readonly firstOtherRoomId = computed(() => this.otherRooms()[0]?.id ?? null);

  readonly banner = computed<{ state: DiscoveryBannerState; room: VoiceRoomDto | null } | null>(() => {
    if (!this.facade.hasLoaded() || this.facade.error() || !this.roomConnectionAvailable()) {
      return null;
    }
    const rooms = this.facade.rooms();
    const recommendations = this.recommendationByRoomId();
    const followed = rooms.find((room) => recommendations.get(room.id)?.kind === 'followed-host');
    if (followed) {
      const host = followed.host?.displayName?.trim() || followed.host?.username?.trim() || 'Someone you follow';
      const language = this.languageLabelByCode.get(parseRoomLangFilter(followed.targetLanguage)) ?? followed.targetLanguage;
      return {
        room: followed,
        state: {
          variant: 'social',
          eyebrow: 'From your connections',
          headline: `${host} is live`,
          meta: `${language} · ${followed.participantCount} ${followed.participantCount === 1 ? 'person' : 'people'}`,
          ctaLabel: 'Join room',
          ctaIcon: 'headphones',
          icon: 'groups',
        },
      };
    }
    const learning = rooms.filter((room) => recommendations.get(room.id)?.kind === 'learning-language');
    if (learning.length > 0) {
      const first = learning[0]!;
      const language = this.languageLabelByCode.get(parseRoomLangFilter(first.targetLanguage)) ?? first.targetLanguage;
      return {
        room: first,
        state: {
          variant: 'for-you',
          eyebrow: 'For you',
          headline: `Practise ${language}?`,
          meta: `${learning.length} ${learning.length === 1 ? 'room' : 'rooms'} live`,
          ctaLabel: 'Join room',
          ctaIcon: 'headphones',
          icon: 'more_horiz',
        },
      };
    }
    const me = this.identity.me();
    const createdAt = me?.createdAt ? Date.parse(me.createdAt) : Number.NaN;
    const isNewUser = Number.isFinite(createdAt) && Date.now() - createdAt < 7 * 86_400_000;
    if (isNewUser && rooms.length > 0) {
      return {
        room: rooms[0]!,
        state: {
          variant: 'welcome',
          eyebrow: 'Welcome',
          headline: 'Your first conversation',
          meta: `${rooms.length} ${rooms.length === 1 ? 'room' : 'rooms'} live`,
          ctaLabel: 'Find a room',
          ctaIcon: 'mic',
          icon: 'waving_hand',
        },
      };
    }
    if (rooms.length === 0) {
      const selected = this.selectedFilter();
      const language = selected !== 'all' ? selected : ([...this.learningLanguageCodes()][0] ?? 'en');
      const starter = this.bannerStarter();
      const label = this.languageLabelByCode.get(starter.language) ?? starter.language;
      return {
        room: null,
        state: {
          variant: 'starter',
          eyebrow: "Today's conversation",
          headline: starter.topic,
          meta: `${label} · Everyday conversation`,
          ctaLabel: 'Start a conversation',
          ctaIcon: 'mic',
          icon: 'more_horiz',
          refreshable: true,
        },
      };
    }
    return null;
  });

  private readonly starterOffset = signal(0);

  readonly bannerStarter = computed(() => {
    const selected = this.selectedFilter();
    const language = selected !== 'all' ? selected : ([...this.learningLanguageCodes()][0] ?? 'en');
    return conversationStarterFor(language, new Date(), this.starterOffset());
  });

  onBannerRefresh(): void {
    this.starterOffset.update((offset) => offset + 1);
  }

  private readonly reportedListFilters = new Set<string>();

  constructor() {
    effect(() => {
      const filter = this.selectedFilter();
      untracked(() => this.facade.setTargetLanguage(filter));
    });

    // Demand vs supply, once per filter per page visit once the list has
    // settled (loaded and not switching), never on every feed update.
    effect(() => {
      const filter = this.selectedFilter();
      const loaded = this.facade.hasLoaded();
      const loading = this.facade.loading();
      const count = this.facade.rooms().length;
      if (!loaded || loading || this.reportedListFilters.has(filter)) return;
      this.reportedListFilters.add(filter);
      this.analytics.sendEvent('rooms_list_viewed', {
        language: filter,
        rooms_available: count,
      });
      if (count === 0) {
        try {
          this.analytics.sendEvent('empty_state_viewed', {
            empty_reason: 'no_rooms',
            language: filter,
            rooms_available: 0,
          });
        } catch {
          // Analytics is best-effort.
        }
      }
      if (filter !== 'all' && count === 0) {
        this.analytics.sendEvent('no_rooms_for_language', {
          language: filter,
          rooms_available: 0,
        });
      }
    });

    effect(() => {
      if (this.queryParams().get('action') !== 'start') return;
      untracked(() => {
        void this.router.navigate([], {
          relativeTo: this.route,
          queryParams: { action: null },
          queryParamsHandling: 'merge',
          replaceUrl: true,
        });
        this.facade.startRoom(this.destroyRef);
      });
    });

    this.destroyRef.onDestroy(() => {
      this.facade.setTargetLanguage('all');
      if (this.recapCopyTimer) clearTimeout(this.recapCopyTimer);
    });

  }

  joinRoom(room: VoiceRoomDto): void {
    if (this.joiningRoomId()) return;
    this.joiningRoomId.set(room.id);
    void this.facade.joinRoom(room.id).finally(() => {
      if (this.joiningRoomId() === room.id) this.joiningRoomId.set(null);
    });
  }

  retryRooms(): void {
    if (this.roomConnectionAvailable()) this.facade.refresh();
  }

  onFilterChange(filter: RoomLangFilter, filterSource: 'chip' | 'browse_picker' = 'chip'): void {
    this.selectedFilter.set(filter);
    this.preferences.update({ roomLanguages: filter === 'all' ? [] : [filter] });
    this.facade.setTargetLanguage(filter, this.route);
    try {
      // result_count is not known until the list settles; rooms_list_viewed
      // (once per filter) carries rooms_available for that.
      this.analytics.sendEvent('filter_applied', {
        filter_type: 'language',
        filter_value: filter,
        source: 'rooms_filter',
        filter_source: filterSource,
      });
      if (filter !== 'all') {
        this.analytics.sendEvent('language_selected', {
          language: filter,
          source: 'rooms_filter',
        });
      }
    } catch {
      // Analytics is best-effort; never break filtering.
    }
  }

  browseLanguages(): void {
    openSearchablePicker(this.dialog, this.breakpoints, {
      title: 'Browse languages',
      searchLabel: 'Filter rooms by language',
      searchPlaceholder: 'Search languages…',
      allGroupLabel: 'All languages',
      emptyNoun: 'languages',
      options: this.languageOptions,
      selectedValue: this.selectedFilter() === 'all' ? null : this.selectedFilter(),
    }).subscribe((language) => {
      if (language) this.onFilterChange(language, 'browse_picker');
    });
  }

  onBannerAction(): void {
    const banner = this.banner();
    if (!banner) return;
    if (banner.state.variant === 'starter') {
      const starter = this.bannerStarter();
      this.facade.startRoomWithTopic(starter.topic, starter.language, this.destroyRef);
      return;
    }
    if (banner.room) this.joinRoom(banner.room);
  }

  recapSummaryLine(recap: RoomSessionRecap): string {
    const parts: string[] = [formatRecapDuration(recap.durationSeconds)];
    if (recap.correctionsReceived.length > 0) {
      parts.push(
        `${recap.correctionsReceived.length} ${recap.correctionsReceived.length === 1 ? 'phrase' : 'phrases'}`,
      );
    }
    if (recap.personalNotes.length > 0) {
      parts.push(
        `${recap.personalNotes.length} ${recap.personalNotes.length === 1 ? 'note' : 'notes'}`,
      );
    }
    const closedPolls = recap.pollHighlights.filter((p) => p.closed).length;
    const pollCount = Math.max(recap.pollsVoted, closedPolls);
    if (pollCount > 0) {
      parts.push(`${pollCount} ${pollCount === 1 ? 'poll' : 'polls'}`);
    }
    const warmupCount = Math.max(recap.activitiesPlayed, recap.gameHighlights.length);
    if (warmupCount > 0) {
      parts.push(`${warmupCount} ${warmupCount === 1 ? 'warm-up' : 'warm-ups'}`);
    }
    if (parts.length === 1) {
      parts.push('Ready to review');
    }
    return parts.join(' · ');
  }

  openRecapDialog(): void {
    const recap = this.completedRecap();
    if (!recap) return;
    openRoomRecapDialog(this.dialog, this.breakpoints, recap, this.toast, { isLive: false });
  }

  copyRecapNotes(): void {
    const recap = this.completedRecap();
    if (!recap || typeof navigator === 'undefined' || !navigator.clipboard) {
      this.toast.show("Couldn't copy room notes.");
      return;
    }
    void navigator.clipboard.writeText(buildRecapCopyText(recap)).then(
      () => {
        this.recapCopied.set(true);
        if (this.recapCopyTimer) clearTimeout(this.recapCopyTimer);
        this.recapCopyTimer = setTimeout(() => this.recapCopied.set(false), 2000);
        this.toast.show('Room notes copied.');
      },
      () => this.toast.show("Couldn't copy room notes."),
    );
  }

  dismissRecap(): void {
    this.recapService.dismissCompletedRecap();
  }

  startRoom(): void {
    this.facade.startRoom(this.destroyRef);
  }
}
