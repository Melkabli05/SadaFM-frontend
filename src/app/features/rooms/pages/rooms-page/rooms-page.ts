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
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { SkeletonLoader } from '../../../../shared/ui/skeleton-loader/skeleton-loader';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import { ActivatedRoute, Router } from '@angular/router';
import { EmptyState } from '../../../../shared/ui/empty-state/empty-state';
import { PageHeader } from '../../../../shared/ui/page-header/page-header';
import { getIndexedLanguageOptions } from '../../../../shared/ui/searchable-picker-dialog/picker-catalogs';
import { openSearchablePicker } from '../../../../shared/ui/searchable-picker-dialog/searchable-picker-dialog';
import { PreferencesStore } from '../../../../core/preferences/preferences.store';
import { IdentityStore } from '../../../../core/auth/identity';
import { SocialRelationshipStore } from '../../../../core/auth/social-relationship.store';
import { PwaService } from '../../../../core/services/pwa';
import { GoogleAnalyticsService } from '../../../../core/services/google-analytics';
import type { VoiceRoomDto } from '../../../../shared/models/voice-room.model';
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

interface RoomBannerSelection {
  readonly state: DiscoveryBannerState;
  readonly room: VoiceRoomDto | null;
}

@Component({
  selector: 'app-rooms-page',
  imports: [
    AppButton,
    MatIconModule,
    MatButtonModule,
    MatMenuModule,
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
  private readonly dialog = inject(MatDialog);
  private readonly bottomSheet = inject(MatBottomSheet);
  private readonly breakpoints = inject(BreakpointObserver);
  private readonly pwa = inject(PwaService, { optional: true });
  private readonly analytics = inject(GoogleAnalyticsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly showProfileWelcome = signal(
    this.router.currentNavigation()?.extras.info === 'profile-created',
  );

  focusRoomsAfterSetup(): void {
    this.showProfileWelcome.set(false);
    this.directory()?.nativeElement.focus();
  }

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
  readonly directoryCards = computed(() => {
    const featuredId = this.shownBanner()?.room?.id;
    const rooms = this.displayedRooms();
    return featuredId ? rooms.filter(({ id }) => id !== featuredId) : rooms;
  });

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
  private readonly bannerRevision = signal(0);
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

  private bannerRoomDetails(room: VoiceRoomDto) {
    const host = room.host?.id === room.hostId ? room.host : null;
    const hostName = host?.displayName?.trim() || host?.username?.trim();
    const languageLabel = this.languageLabelByCode.get(parseRoomLangFilter(room.targetLanguage));
    return hostName && languageLabel && room.title.trim() ? { hostName, languageLabel } : null;
  }

  private readonly bannerRooms = computed(() =>
    this.displayedRooms()
      .filter((room) => this.bannerRoomDetails(room) !== null)
      .sort((a, b) => a.id.localeCompare(b.id)),
  );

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

  readonly banner = computed<RoomBannerSelection | null>(() => {
    const now = this.bannerDate();
    const revision = this.bannerRevision();
    const rotatedDate = new Date(now);
    if (revision) rotatedDate.setDate(now.getDate() + revision);
    const period = timePeriodFor(now);
    const time = { timePeriod: period };
    const liveConfirmed = !this.roomAvailabilityUnknown();
    const rooms = liveConfirmed ? this.bannerRooms() : [];
    const followed = liveConfirmed ? this.followedBannerRoom() : null;
    const learning = liveConfirmed ? this.learningBannerRoom() : null;
    const me = this.identity.me();
    const createdAt = me?.createdAt ? Date.parse(me.createdAt) : Number.NaN;
    const variant = selectBannerVariant({
      preference: this.bannerPreference(), online: this.roomConnectionAvailable(),
      liveConfirmed,
      activeRoom: this.facade.activeRoomId() !== null,
      followedHostLive: !!followed, relevantRooms: learning !== null,
      isNewUser: Number.isFinite(createdAt) && now.getTime() - createdAt < 7 * 86_400_000,
      roomCount: rooms.length, date: now, curatedKind: this.curatedDay()?.dailyKind,
    });
    if (!variant) return null;
    const langLabel = (code: string) => this.languageLabelByCode.get(parseRoomLangFilter(code)) ?? code;
    const liveRoom = variant === 'social' ? followed : variant === 'for-you' ? learning
      : variant === 'welcome' ? rooms[0] : null;
    const liveDetails = liveRoom ? this.bannerRoomDetails(liveRoom) : null;
    if (liveRoom && liveDetails) {
      return { room: liveRoom, state: { ...time, variant,
        eyebrow: variant === 'social' ? 'From your connections'
          : variant === 'for-you' ? 'For you' : 'Welcome',
        headline: liveRoom.title,
        meta: '',
        ...liveDetails,
        ctaLabel: 'Join room',
        icon: variant === 'social' ? 'groups' : variant === 'for-you' ? 'forum' : 'waving_hand',
        language: liveRoom.targetLanguage,
        liveParticipantCount: liveRoom.participantCount } };
    }
    if (variant === 'greeting') {
      const g = TIME_GREETINGS[period];
      return { room: null, state: { ...time, variant, eyebrow: period[0]!.toUpperCase() + period.slice(1),
        headline: g.headline, meta: g.meta, ctaLabel: liveConfirmed && this.displayedRooms().length ? 'Browse rooms' : 'Start a room',
        icon: g.icon } };
    }
    const language = this.bannerLanguage();
    const cards = this.curatedDay()?.byLanguage[language];
    const preferredCard = variant === 'language' ? cards?.expression ?? cards?.conversation
      : variant === 'activity' ? cards?.activity : cards?.conversation;
    const curatedCards = cards
      ? [cards.conversation, cards.expression, cards.activity].filter(
          (candidate, index, candidates) => candidate?.action.type === 'CREATE_ROOM'
            && candidate.action.payload.language === language
            && candidates.findIndex((entry) => entry?.id === candidate.id) === index,
        )
      : [];
    const preferredIndex = Math.max(0, curatedCards.indexOf(preferredCard));
    const card = revision > 0 && curatedCards.length > 1
      ? curatedCards[(preferredIndex + revision) % curatedCards.length] ?? preferredCard
      : preferredCard;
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
        : `Today · ${label}`;
      const description = card.description?.trim();
      const meta = description && description !== category?.label
        ? description
        : card.language === language ? '' : `Topic in ${langLabel(card.language)}`;
      return { room: null, state: { ...time, variant: resultVariant, eyebrow,
        headline: card.title, headlineLanguage: card.language, meta, metaLanguage: card.descriptionLanguage,
        ctaLabel: 'Start a room', icon: resultVariant === 'starter' ? 'chat_bubble_outline'
          : type === 'EXPRESSION' ? 'translate' : category?.icon ?? 'sports_esports',
        language, topic: card.action.payload.title, category: category ? card.visualKey : resultVariant,
        refreshable: curatedCards.length > 1 } };
    }
    if (variant === 'language' && supportsDailyContent(language)) {
      const expr = dailyExpressionFor(language, rotatedDate);
      return { room: null, state: { ...time, variant, eyebrow: `Expression of the day · ${langLabel(expr.language)}`,
        headline: expr.phrase, headlineLanguage: expr.language, meta: expr.meaning, ctaLabel: 'Start a room',
        icon: 'translate', language: expr.language, topic: expr.phrase, category: 'language',
        refreshable: true } };
    }
    if (variant === 'activity') {
      const act = activitySuggestionFor(rotatedDate);
      return { room: null, state: { ...time, variant, eyebrow: 'Try something different',
        headline: act.headline, meta: act.meta, ctaLabel: 'Start a room',
        icon: act.icon, language, topic: act.name, category: 'activity', refreshable: true } };
    }
    const mePrefs = {
      interests: me?.interests,
      objectives: me?.learningObjectives,
      proficiency: me?.learningLanguages.find(
        (entry) => parseRoomLangFilter(entry.languageCode) === language,
      )?.proficiencyLevel,
    };
    const starter = conversationStarterFor(language, now, revision, mePrefs);
    const meta = starter.language === language
      ? ''
      : `Topic in ${langLabel(starter.language)}`;
    return { room: null, state: { ...time, variant: 'starter',
      eyebrow: `Today · ${langLabel(language)}`,
      headline: starter.topic, headlineLanguage: starter.language, meta,
      ctaLabel: 'Start a room', icon: 'chat_bubble_outline',
      language, topic: starter.topic, category: starter.category, refreshable: true } };
  });

  readonly bannerFocused = signal(false);
  readonly bannerPressed = signal(false);
  // Hold a daily prompt during interaction; live destinations still obey current availability.
  readonly shownBanner = linkedSignal<
    { candidate: RoomBannerSelection | null; held: boolean; revision: number; filter: RoomLangFilter },
    RoomBannerSelection | null
  >({
    source: () => ({
      candidate: this.banner(),
      held: this.bannerFocused() || this.bannerPressed(),
      revision: this.bannerRevision(),
      filter: this.selectedFilter(),
    }),
    computation: ({ candidate, held, revision, filter }, previous) =>
      held && candidate && previous?.value?.state.topic &&
      previous.source.revision === revision && previous.source.filter === filter
        ? previous.value
        : candidate,
  });

  private readonly reportedBannerKeys = new Set<string>();

  private bannerEvent(name: string, preference = this.bannerPreference()): boolean {
    const state = this.shownBanner()?.state;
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
      const timeBoundaries = new Set([0, 5, 12, 18, 22]);
      const updateClock = () => {
        const now = new Date();
        if (localDayIndex(this.bannerDate()) !== localDayIndex(now)) this.bannerRevision.set(0);
        this.bannerDate.set(now);
        const nextBoundary = new Date(now);
        nextBoundary.setMinutes(0, 0, 0);
        nextBoundary.setHours(nextBoundary.getHours() + 1);
        while (!timeBoundaries.has(nextBoundary.getHours())) {
          nextBoundary.setHours(nextBoundary.getHours() + 1);
        }
        timer = setTimeout(updateClock, Math.max(1_000, nextBoundary.getTime() - now.getTime()));
      };
      const onVisibility = () => {
        clearTimeout(timer);
        if (!document.hidden) updateClock();
      };
      updateClock();
      document.addEventListener('visibilitychange', onVisibility);
      this.destroyRef.onDestroy(() => {
        clearTimeout(timer);
        document.removeEventListener('visibilitychange', onVisibility);
      });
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
      const banner = this.shownBanner();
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
    openSearchablePicker(
      this.dialog,
      this.breakpoints,
      {
        title: 'Browse languages',
        searchLabel: 'Filter rooms by language',
        searchPlaceholder: 'Search languages…',
        allGroupLabel: 'All languages',
        emptyNoun: 'languages',
        options: this.languageOptions,
        selectedValue: this.selectedFilter() === 'all' ? null : this.selectedFilter(),
      },
      this.bottomSheet,
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((language) => {
        if (language) this.onFilterChange(language, 'browse_picker');
      });
  }

  onBannerRefresh(): void {
    this.bannerEvent('banner_refresh_selected');
    this.bannerRevision.update((revision) => revision + 1);
  }

  onBannerAction(banner = this.shownBanner()): void {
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

  hideFeaturedRoom(room: VoiceRoomDto): void {
    this.facade.hideRoom(room.id);
    this.directory()?.nativeElement.focus();
  }

  startRoom(): void {
    this.facade.startRoom(this.destroyRef);
  }
}
