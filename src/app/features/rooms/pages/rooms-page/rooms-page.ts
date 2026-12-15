import { BreakpointObserver } from '@angular/cdk/layout';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { SkeletonLoader } from '../../../../shared/ui/skeleton-loader/skeleton-loader';
import { ActivatedRoute, Router } from '@angular/router';
import { EmptyState } from '../../../../shared/ui/empty-state/empty-state';
import { PageHeader } from '../../../../shared/ui/page-header/page-header';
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
import {
  activitySuggestionFor,
  CATEGORY_META,
  conversationStarterFor,
  dailyExpressionFor,
  supportsDailyContent,
  type StarterCategory,
} from '../../constants/conversation-starters.constants';
import {
  dailyRoomLanguage,
  localDayIndex,
  selectBannerVariant,
  timePeriodFor,
  TIME_GREETINGS,
  type BannerPreference,
} from '../../utils/discovery-banner-policy';
import {
  LANGUAGE_FILTER_CHIPS,
  parseRoomLangFilter,
  type LanguageFilterChip,
  type RoomLangFilter,
} from '../../constants/rooms.constants';
import { directoryActivityFor, nextDirectoryPollDeadline } from '../../utils/room-directory-activity';
import { stableDirectoryOrder } from '../../utils/stable-directory-order';
import { RoomsFacade } from '../../store/rooms.facade';
import { LanguageChips } from '../../ui/language-chips/language-chips';
import { RoomCard, type RoomRecommendation } from '../../ui/room-card/room-card';
import {
  DiscoveryBanner,
  type DiscoveryBannerState,
} from '../../ui/discovery-banner/discovery-banner';

const MAX_DIRECT_LANGUAGE_FILTERS = 6;

/** Keep an eligible live suggestion until it closes or loses its recommendation reason. */
function stableBannerRoom(source: () => readonly VoiceRoomDto[]) {
  return linkedSignal<readonly VoiceRoomDto[], VoiceRoomDto | null>({
    source,
    computation: (rooms, previous) =>
      rooms.find((room) => room.id === previous?.value?.id) ?? rooms[0] ?? null,
  });
}

@Component({
  selector: 'app-rooms-page',
  imports: [
    MatButtonModule,
    MatIconModule,
    SkeletonLoader,
    DiscoveryBanner,
    EmptyState,
    PageHeader,
    LanguageChips,
    RoomCard,
  ],
  templateUrl: './rooms-page.html',
  styleUrl: './rooms-page.scss',
})
export class RoomsPage {
  readonly facade = inject(RoomsFacade);
  private readonly directory = viewChild<ElementRef<HTMLElement>>('directory');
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
    const chips: LanguageFilterChip[] = [{ value: 'all', label: 'All' }];
    const included = new Set<string>(['all']);
    const visibleCodes = [
      selected,
      preferred,
      ...learningLanguages,
      ...[...available].sort((a, b) => a.localeCompare(b)),
      ...LANGUAGE_FILTER_CHIPS.slice(1).map((chip) => chip.value),
    ];

    for (const code of visibleCodes) {
      if (chips.length - 1 >= MAX_DIRECT_LANGUAGE_FILTERS) break;
      if (code === 'all' || included.has(code)) continue;
      const label = this.languageLabelByCode.get(code);
      if (!label) continue;
      included.add(code);
      chips.push({ value: code, label });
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
    () => !this.facade.directoryConfirmed() || !this.roomConnectionAvailable(),
  );
  readonly joiningRoomId = signal<string | null>(null);

  readonly recommendationByRoomId = computed<ReadonlyMap<string, RoomRecommendation>>(() => {
    const learningLanguages = this.learningLanguageCodes();
    const recommendations = new Map<string, RoomRecommendation>();

    for (const room of this.facade.rooms()) {
      if (this.relationships.relationship(room.hostId)?.following) {
        recommendations.set(room.id, {
          kind: 'followed-host',
          label: 'Someone you follow',
        });
        continue;
      }

      const targetLanguage = parseRoomLangFilter(room.targetLanguage);
      if (learningLanguages.has(targetLanguage)) {
        recommendations.set(room.id, {
          kind: 'learning-language',
          label: 'Your learning language',
        });
      }
    }

    return recommendations;
  });

  private readonly directoryOrder = linkedSignal({
    source: () => ({
      filter: this.selectedFilter(),
      pins: this.facade.pinnedIdsSet(),
      rooms: this.facade.rooms(),
      recommendations: this.recommendationByRoomId(),
    }),
    computation: (state, previous): readonly VoiceRoomDto[] => {
      const matching = state.rooms.filter(
        (room) =>
          state.filter === 'all' || parseRoomLangFilter(room.targetLanguage) === state.filter,
      );
      if (
        previous?.value.length &&
        previous.source.filter === state.filter &&
        previous.source.pins === state.pins
      ) {
        return stableDirectoryOrder(previous.value, matching);
      }
      // Initial view, a selected language or an explicit Pin can apply a new order.
      const ranked: VoiceRoomDto[] = [];
      const remaining: VoiceRoomDto[] = [];
      for (const room of matching) {
        if (state.pins.has(room.id)) ranked.push(room);
        else if (!state.recommendations.has(room.id)) remaining.push(room);
      }
      for (const room of matching) {
        if (!state.pins.has(room.id) && state.recommendations.has(room.id)) ranked.push(room);
      }
      return [...ranked, ...remaining];
    },
  });
  readonly displayedRooms = this.directoryOrder.asReadonly();

  private readonly activityClock = signal(Date.now());
  private readonly activityClockReady = signal(false);
  private readonly nextPollDeadline = computed(() =>
    this.roomAvailabilityUnknown() ? null : nextDirectoryPollDeadline(this.facade.rooms(), this.activityClock()),
  );
  readonly roomActivities = computed(() => {
    const byRoom = new Map<string, NonNullable<ReturnType<typeof directoryActivityFor>>>();
    if (this.roomAvailabilityUnknown()) return byRoom;
    const now = Math.max(this.activityClock(), Date.now());
    for (const room of this.displayedRooms()) {
      const activity = directoryActivityFor(room.engagement, now);
      if (activity) byRoom.set(room.id, activity);
    }
    return byRoom;
  });


  readonly bannerPreference = signal<BannerPreference>('smart');
  private readonly bannerDate = signal(new Date());
  private readonly curatedDay = computed(() => {
    const content = this.identity.me()?.dailyDiscovery;
    const localDate = new Date(localDayIndex(this.bannerDate()) * 86_400_000)
      .toISOString()
      .slice(0, 10);
    return content?.localDate === localDate ? content : null;
  });

  private readonly bannerLanguage = computed(() => {
    const filter = this.selectedFilter();
    const serverLanguage = this.curatedDay()?.primaryLanguage;
    if (filter === 'all' && serverLanguage && parseRoomLangFilter(serverLanguage) !== 'all') {
      return serverLanguage;
    }
    return dailyRoomLanguage(
      filter,
      [...this.learningLanguageCodes()],
      parseRoomLangFilter(this.identity.me()?.nativeLanguage ?? null),
      this.bannerDate(),
    );
  });

  private readonly bannerRooms = computed(() => {
    const filter = this.selectedFilter();
    return this.facade
      .rooms()
      .filter((room) => filter === 'all' || parseRoomLangFilter(room.targetLanguage) === filter)
      .sort((a, b) => a.id.localeCompare(b.id));
  });

  private readonly followedBannerRoom = stableBannerRoom(() => {
    const recommendations = this.recommendationByRoomId();
    return this.bannerRooms().filter(
      (room) => recommendations.get(room.id)?.kind === 'followed-host',
    );
  });

  private readonly learningBannerRoom = stableBannerRoom(() => {
    const recommendations = this.recommendationByRoomId();
    return this.bannerRooms().filter(
      (room) => recommendations.get(room.id)?.kind === 'learning-language',
    );
  });

  readonly banner = computed<{ state: DiscoveryBannerState; room: VoiceRoomDto | null } | null>(() => {
    const now = this.bannerDate();
    const period = timePeriodFor(now);
    const time = { timePeriod: period };
    const rooms = this.bannerRooms();
    const followed = this.followedBannerRoom();
    const learning = this.learningBannerRoom();
    const me = this.identity.me();
    const createdAt = me?.createdAt ? Date.parse(me.createdAt) : Number.NaN;
    const variant = selectBannerVariant({
      preference: this.bannerPreference(), loaded: this.facade.hasLoaded(),
      unavailable: this.roomAvailabilityUnknown(),
      activeRoom: this.facade.activeRoomId() !== null,
      followedHostLive: !!followed, relevantRooms: learning !== null,
      isNewUser: Number.isFinite(createdAt) && now.getTime() - createdAt < 7 * 86_400_000,
      roomCount: rooms.length, date: now, curatedKind: this.curatedDay()?.dailyKind,
    });
    if (!variant) return null;
    const langLabel = (code: string) => this.languageLabelByCode.get(parseRoomLangFilter(code)) ?? code;
    if (variant === 'social' && followed) {
      const host = followed.host?.displayName?.trim() || followed.host?.username?.trim() || 'Someone you follow';
      return { room: followed, state: { ...time, variant, eyebrow: 'From your connections',
        headline: `${host} is live`,
        meta: `${langLabel(followed.targetLanguage)} · ${followed.title}`,
        ctaLabel: 'Join room', icon: 'groups', language: followed.targetLanguage } };
    }
    if (variant === 'for-you' && learning) {
      const first = learning;
      return { room: first, state: { ...time, variant, eyebrow: 'For you',
        headline: `Practise ${langLabel(first.targetLanguage)}?`,
        meta: first.title,
        ctaLabel: 'Join room', icon: 'forum', language: first.targetLanguage } };
    }
    if (variant === 'welcome' && rooms[0]) {
      return { room: rooms[0], state: { ...time, variant, eyebrow: 'Welcome',
        headline: 'Your first conversation', meta: 'Listen in first',
        ctaLabel: 'Join room', icon: 'waving_hand' } };
    }
    if (variant === 'greeting') {
      const g = TIME_GREETINGS[period];
      return { room: null, state: { ...time, variant, eyebrow: period[0]!.toUpperCase() + period.slice(1),
        headline: g.headline, meta: g.meta, ctaLabel: rooms.length ? 'Browse rooms' : 'Start a room',
        icon: g.icon } };
    }
    const language = this.bannerLanguage();
    const cards = this.curatedDay()?.byLanguage[language];
    const card = variant === 'language' ? cards?.expression ?? cards?.conversation
      : variant === 'activity' ? cards?.activity : cards?.conversation;
    if (card?.action.type === 'CREATE_ROOM' && card.action.payload.language === language) {
      const type = card.type;
      const resultVariant = type === 'EXPRESSION' ? 'language' : type === 'ACTIVITY' ? 'activity' : 'starter';
      const category = Object.hasOwn(CATEGORY_META, card.visualKey)
        ? CATEGORY_META[card.visualKey as StarterCategory]
        : null;
      const label = langLabel(language);
      const eyebrow = type === 'EXPRESSION' ? `Expression of the day · ${label}`
        : type === 'ACTIVITY' ? 'Try an activity'
        : type === 'CULTURAL_DISCOVERY' ? `Cultural discovery · ${label}`
        : `Today's conversation · ${label}`;
      const meta = card.description ?? (card.language === language
        ? category?.label ?? 'Conversation'
        : `Topic in ${langLabel(card.language)}`);
      return { room: null, state: { ...time, variant: resultVariant, eyebrow,
        headline: card.title, headlineLanguage: card.language, meta, metaLanguage: card.descriptionLanguage,
        ctaLabel: 'Start a room', icon: category?.icon ?? (type === 'EXPRESSION' ? 'translate' : 'sports_esports'),
        language, topic: card.action.payload.title, category: category ? card.visualKey : resultVariant } };
    }
    if (variant === 'language' && supportsDailyContent(language)) {
      const expr = dailyExpressionFor(language, now);
      return { room: null, state: { ...time, variant, eyebrow: `Expression of the day · ${langLabel(expr.language)}`,
        headline: expr.phrase, headlineLanguage: expr.language, meta: expr.meaning, ctaLabel: 'Start a room',
        icon: 'translate', language: expr.language, topic: expr.phrase, category: 'language' } };
    }
    if (variant === 'activity') {
      const act = activitySuggestionFor(now);
      return { room: null, state: { ...time, variant, eyebrow: 'Try something different',
        headline: act.headline, meta: act.meta, ctaLabel: 'Start a room',
        icon: act.icon, language, topic: act.name, category: 'activity' } };
    }
    const mePrefs = {
      interests: me?.interests,
      objectives: me?.learningObjectives,
      proficiency: me?.learningLanguages.find(
        (entry) => parseRoomLangFilter(entry.languageCode) === language,
      )?.proficiencyLevel,
    };
    const starter = conversationStarterFor(language, now, 0, mePrefs);
    const meta = starter.language === language
      ? starter.categoryLabel
      : `Topic in ${langLabel(starter.language)}`;
    return { room: null, state: { ...time, variant: 'starter',
      eyebrow: `Today's conversation · ${langLabel(language)}`,
      headline: starter.topic, headlineLanguage: starter.language, meta,
      ctaLabel: 'Start a room', icon: starter.icon,
      language, topic: starter.topic, category: starter.category } };
  });

  private readonly reportedBannerKeys = new Set<string>();

  private bannerEvent(name: string, preference = this.bannerPreference()): boolean {
    const state = this.banner()?.state;
    try {
      return this.analytics.sendEvent(name, {
        variant: state?.variant ?? 'none', category: state?.category ?? 'none',
        language: state?.language ?? 'none', time_period: state?.timePeriod ?? 'none',
        preference,
      });
    } catch {
      /* Analytics is best-effort; no PII in params. */
      return false;
    }
  }

  private readonly reportedListFilters = new Set<string>();

  constructor() {
    // Polls carry an authoritative end time, including when nobody votes after the deadline.
    // One timer for the next expiration; no background tick per card or network polling.
    afterNextRender(() => {
      const syncClock = (): void => this.activityClock.set(Date.now());
      syncClock();
      this.activityClockReady.set(true);
      const onVisibility = (): void => { if (!document.hidden) syncClock(); };
      document.addEventListener('visibilitychange', onVisibility);
      this.destroyRef.onDestroy(() => document.removeEventListener('visibilitychange', onVisibility));
    });
    effect((onCleanup) => {
      if (!this.activityClockReady()) return;
      const deadline = this.nextPollDeadline();
      if (deadline === null) return;
      const timer = setTimeout(
        () => this.activityClock.set(Date.now()),
        Math.max(0, Math.min(2_147_483_647, deadline - Date.now())),
      );
      onCleanup(() => clearTimeout(timer));
    });

    afterNextRender(() => {
      let timer: ReturnType<typeof setTimeout>;
      const updateDay = () => {
        const now = new Date();
        this.bannerDate.set(now);
        const midnight = new Date(now);
        midnight.setHours(24, 0, 0, 0);
        timer = setTimeout(updateDay, midnight.getTime() - now.getTime());
      };
      updateDay();
      this.destroyRef.onDestroy(() => clearTimeout(timer));
    });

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
      // Only consume the dedupe key when the hit actually went out, so a
      // denied-consent / not-yet-ready attempt can still report later.
      const sent = this.analytics.sendEvent('rooms_list_viewed', {
        language: filter,
        rooms_available: count,
      });
      if (!sent) return;
      this.reportedListFilters.add(filter);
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
      const banner = this.banner();
      if (!banner) return;
      const key = `${banner.state.variant}:${banner.state.category ?? ''}:${this.bannerDate().toDateString()}`;
      if (this.reportedBannerKeys.has(key)) return;
      // Consume the once-per-variant/day key only on a confirmed send;
      // otherwise the next banner change retries instead of losing the
      // impression for the whole day.
      if (untracked(() => this.bannerEvent('banner_viewed'))) {
        this.reportedBannerKeys.add(key);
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
    void this.facade
      .joinRoom(room.id)
      .catch(() => false)
      .finally(() => {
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
    this.bannerEvent('banner_action_selected');
    if (banner.state.topic && banner.state.language) {
      this.facade.startRoomWithTopic(banner.state.topic, banner.state.language, this.destroyRef);
      return;
    }
    if (banner.state.variant === 'greeting') {
      if (this.displayedRooms().length) this.directory()?.nativeElement.focus();
      else this.facade.startRoom(this.destroyRef);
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
