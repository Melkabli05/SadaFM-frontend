import type { BreakpointObserver } from '@angular/cdk/layout';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  isSignal,
  linkedSignal,
  OnInit,
  signal,
  untracked,
  type Signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import type {
  EngagementMode,
  EngagementSnapshot,
} from '../../../../shared/models/voice-room.model';
import type { ConfirmActionDialogData } from '../../models/live-room.model';
import type { EngagementContentFetchOptions } from '../../data-access/engagement-content-catalog';
import { PreferencesStore } from '../../../../core/preferences/preferences.store';
import { supportsTriviaCategory } from '../../data-access/engagement-trivia-categories';
import {
  normalizeQuizPackLanguage,
  PREBUILT_QUIZ_PACKS,
  QuizPackRotationStorage,
  selectQuizPacksForLanguage,
} from '../../data-access/quiz-packs';
import type { PrebuiltQuizPack, QuizPackLanguageCode } from '../../data-access/quiz-packs';
import { quizFlagIconClass } from '../../data-access/quiz-packs/geography/quiz-flag-assets';
import { textDirection } from '../../data-access/quiz-packs/quiz-pack-locale';
import { MAX_SAVED_QUIZ_DECKS, QuizDeckStorage } from '../../data-access/quiz-deck-storage';
import type { RoomListener, RoomSpeaker } from '../../models/live-room.model';
import type {
  DifficultyFilter,
  EngagementSuggestion,
} from '../../models/engagement-suggestion.model';
import type { SavedQuizDeck } from '../../models/saved-quiz-deck.model';
import {
  countGamePackItemsByDifficulty,
  filterGamePackItems,
  groupGamePackItemsByDifficulty,
  HOT_SEAT_PACKS,
  POLL_PACKS,
  selectGamePacks,
  STORY_CHAIN_PACKS,
  suggestGamePackIdForRoom,
  TWO_TRUTHS_PACKS,
  WORD_CLUE_PACKS,
  wordChainItemsFromGamePack,
  type HotSeatGamePack,
  type HotSeatPackItem,
  type PollGamePack,
  type PollPackItem,
  type StoryChainGamePack,
  type StoryChainPackItem,
  type TwoTruthsGamePack,
  type TwoTruthsPackItem,
  type WordClueGamePack,
  type WordCluePackItem,
} from '../../data-access/game-packs';
import {
  buildQuizChainQueue,
  buildWordChainQueue,
  classifyCategoryFromLabel,
  countByDifficulty,
  difficultyLabel,
  ENGAGEMENT_CATEGORIES,
  filterItemsByDifficulty,
  filterSuggestionsByCategoryAndQuery,
  getEngagementCategoryOption,
  groupItemsByDifficulty,
  QUIZ_CHAIN_COUNT_OPTIONS,
  quizChainItemFromSuggestion,
  WORD_CHAIN_COUNT_OPTIONS,
  wordChainItemFromSuggestion,
  type EngagementCategoryId,
  type QuizChainItem,
  type WordChainItem,
} from '../../utils/engagement-categories';
import { ENGAGEMENT_SUGGESTION_RESULT_LIMIT } from '../../utils/engagement-limits';
import {
  getSmartEngagementSuggestions,
  hasDuplicateEntries,
  sortListenersForMicInvite,
} from '../../utils/room-engagement-suggestions';
import { shuffleQuizOptions } from '../../utils/quiz-options.utils';
import type {
  SmartPollPreset,
  SmartTruthsTemplate,
} from '../../models/room-engagement-suggestions.model';
import {
  buildQuizPackPreview,
  buildStudioActivitySummary,
} from '../../utils/engagement-studio.utils';
import {
  normalizeShuffleKey,
  pickRandomUnseen,
  type ShuffleHistory,
} from '../../utils/engagement-shuffle.utils';

import { EngagementIcon } from '../engagement-icon/engagement-icon';
import { ConfirmActionDialog } from '../confirm-action-dialog/confirm-action-dialog';
import { EngagementStudioDifficultyBar } from './studio-sections/engagement-studio-difficulty-bar';
import {
  EngagementStudioGamePicker,
  STUDIO_GAME_OPTIONS,
} from './studio-sections/engagement-studio-game-picker';
import { EngagementStudioGamePacks } from './studio-sections/engagement-studio-game-packs';
import { EngagementStudioQuizPacks } from './studio-sections/engagement-studio-quiz-packs';
import {
  EngagementStudioMicSection,
  type StudioMicPerson,
} from './studio-sections/engagement-studio-mic-section';
import { EngagementStudioPollSection } from './studio-sections/engagement-studio-poll-section';

export type EngagementStudioTab = 'warmup' | 'poll' | 'mic' | 'submit-truths';

export interface StartActivityRequest {
  readonly type: EngagementMode;
  readonly prompt?: string;
  readonly stem?: string;
  readonly durationSeconds?: number;
  readonly speakerUserId?: string;
  readonly statements?: readonly string[];
  readonly oddIndex?: number;
  readonly options?: readonly string[];
  readonly answerIndex?: number;
  readonly answerText?: string;
  readonly oddExplanation?: string;
}

export interface StartQuizChainRequest {
  readonly items: readonly QuizChainItem[];
  readonly categoryLabel: string;
  readonly durationSeconds?: number;
}

export interface StartWordChainRequest {
  readonly items: readonly WordChainItem[];
  readonly categoryLabel: string;
  readonly durationSeconds?: number;
}

export type SignalInput<T> = T | Signal<T>;

function readSignalInput<T>(value: SignalInput<T>): T {
  return isSignal(value) ? value() : value;
}

function suggestionPreview(
  suggestions: readonly EngagementSuggestion[],
  categoryId: EngagementCategoryId,
  query: string,
  showUpToResultLimitPerCategory = false,
): readonly EngagementSuggestion[] {
  const filtered = filterSuggestionsByCategoryAndQuery(suggestions, categoryId, query);
  if (categoryId !== 'all' || query.trim()) {
    return filtered.slice(0, ENGAGEMENT_SUGGESTION_RESULT_LIMIT);
  }

  const countsByCategory = new Map<EngagementCategoryId, number>();
  return filtered.filter((suggestion) => {
    const categoryId =
      suggestion.categoryId && suggestion.categoryId !== 'all'
        ? suggestion.categoryId
        : classifyCategoryFromLabel(suggestion.categoryLabel ?? suggestion.text);
    const count = countsByCategory.get(categoryId) ?? 0;
    const categoryLimit = showUpToResultLimitPerCategory ? ENGAGEMENT_SUGGESTION_RESULT_LIMIT : 1;
    if (count >= categoryLimit) return false;
    countsByCategory.set(categoryId, count + 1);
    return true;
  });
}

interface QuizSuggestionCategoryGroup {
  readonly id: EngagementCategoryId;
  readonly categoryId: EngagementCategoryId;
  readonly label: string;
  readonly suggestions: readonly EngagementSuggestion[];
}

function groupQuizSuggestions(
  suggestions: readonly EngagementSuggestion[],
): readonly QuizSuggestionCategoryGroup[] {
  const groups = new Map<
    EngagementCategoryId,
    {
      id: EngagementCategoryId;
      categoryId: EngagementCategoryId;
      label: string;
      suggestions: EngagementSuggestion[];
    }
  >();

  for (const suggestion of suggestions) {
    const categoryFallback =
      suggestion.categoryId && suggestion.categoryId !== 'all'
        ? getEngagementCategoryOption(suggestion.categoryId).label
        : 'General';
    const categoryId =
      suggestion.categoryId && suggestion.categoryId !== 'all'
        ? suggestion.categoryId
        : classifyCategoryFromLabel(suggestion.categoryLabel ?? suggestion.text);
    const label =
      categoryId === 'all'
        ? suggestion.categoryLabel?.trim() || categoryFallback
        : getEngagementCategoryOption(categoryId).label;
    const id = categoryId;
    const group = groups.get(id);
    if (group) {
      group.suggestions.push(suggestion);
    } else {
      groups.set(id, { id, categoryId, label, suggestions: [suggestion] });
    }
  }

  return [...groups.values()];
}

function twoTruthsShuffleKey(statements: readonly string[]): string {
  return statements.map(normalizeShuffleKey).sort().join('|');
}

function pollShuffleKey(
  item: Pick<PollPackItem | SmartPollPreset, 'question' | 'optionA' | 'optionB'>,
): string {
  const options = [item.optionA, item.optionB].map(normalizeShuffleKey).sort();
  return `${normalizeShuffleKey(item.question)}|${options.join('|')}`;
}

const QUIZ_PACK_KEYWORDS: readonly { readonly id: string; readonly terms: readonly string[] }[] = [
  {
    id: 'everyday-english',
    terms: ['english', 'phrase', 'idiom', 'speak', 'fluency', 'vocabulary', 'slang', 'grammar'],
  },
  {
    id: 'food-around-world',
    terms: ['food', 'cook', 'dish', 'kitchen', 'coffee', 'tea', 'eat', 'cuisine', 'dinner'],
  },
  {
    id: 'flag-clues',
    terms: ['flag', 'flags'],
  },
  {
    id: 'landmarks',
    terms: ['travel', 'trip', 'sight', 'landmark', 'monument', 'tokyo', 'paris', 'kyoto', 'visit'],
  },
  {
    id: 'capital-cities',
    terms: ['capital', 'city', 'cities', 'country', 'countries', 'world', 'geography'],
  },
  {
    id: 'everyday-science',
    terms: ['science', 'space', 'planet', 'body', 'nature', 'physics', 'weather'],
  },
];

const QUIZ_PACK_LANGUAGES: readonly {
  readonly code: QuizPackLanguageCode;
  readonly label: string;
  readonly shortLabel: string;
}[] = [
  { code: 'en', label: 'English', shortLabel: 'EN' },
  { code: 'fr', label: 'Français', shortLabel: 'FR' },
  { code: 'ar', label: 'العربية', shortLabel: 'AR' },
];

function suggestQuizPackForRoom(
  roomTitle: string,
  roomTopic: string,
  practiseLang: string,
): string | null {
  const haystack = `${roomTitle} ${roomTopic} ${practiseLang}`.toLowerCase();
  for (const candidate of QUIZ_PACK_KEYWORDS) {
    if (candidate.terms.some((term) => haystack.includes(term))) {
      return candidate.id;
    }
  }
  return null;
}

export interface RoomEngagementDialogData {
  readonly initialTab: EngagementStudioTab;
  readonly initialMode?: EngagementMode;
  readonly canModerate: SignalInput<boolean>;
  readonly isHost: SignalInput<boolean>;
  readonly isStageFull: SignalInput<boolean>;
  readonly contentSuggestions: Signal<readonly EngagementSuggestion[]>;
  readonly contentLoading: Signal<boolean>;
  readonly onLoadContent: (options?: EngagementContentFetchOptions) => void;
  readonly roomTitle?: SignalInput<string>;
  readonly roomTopic?: SignalInput<string>;
  readonly practiseLang?: SignalInput<string>;
  readonly targetLanguageCode?: SignalInput<string>;
  readonly snapshot: SignalInput<EngagementSnapshot | null>;
  readonly currentUserId?: SignalInput<string>;
  readonly listeners: SignalInput<readonly RoomListener[]>;
  readonly speakers: SignalInput<readonly RoomSpeaker[]>;
  readonly preselectedListenerId?: string;
  readonly preselectedNote?: string;
  readonly pendingSubmitActivityId?: string;
  readonly onStartActivity: (payload: StartActivityRequest) => void;
  readonly onStartQuizChain?: (payload: StartQuizChainRequest) => void;
  readonly onStartWordChain?: (payload: StartWordChainRequest) => void;
  readonly onSubmitStatements: (payload: {
    readonly activityId: string;
    readonly statements: readonly string[];
    readonly oddIndex: number;
    readonly oddExplanation?: string;
  }) => void;
  readonly onOpenPoll: (payload: {
    readonly question: string;
    readonly optionA: string;
    readonly optionB: string;
  }) => void;
  readonly onToggleMicroMic: (enabled: boolean) => void;
  readonly onInviteToMic: (payload: { readonly userId: string; readonly note: string }) => void;
  readonly onPromoteMicroMic: (userId: string) => void;
  readonly onExtendMicroMic: (userId: string) => void;
}

export function openEngagementStudio(
  dialog: MatDialog,
  breakpoints: BreakpointObserver,
  data: RoomEngagementDialogData,
): void {
  const isMobile = breakpoints.isMatched('(max-width: 47.99rem)');
  dialog.open<RoomEngagementDialog, RoomEngagementDialogData, void>(RoomEngagementDialog, {
    data,
    autoFocus: 'first-tabbable',
    maxWidth: isMobile ? '100vw' : 'calc(100vw - 32px)',
    width: isMobile ? '100vw' : 'min(880px, calc(100vw - 32px))',
    ...(isMobile ? { panelClass: 'spd-sheet-panel' } : {}),
  });
}

@Component({
  selector: 'app-room-engagement-dialog',
  imports: [
    EngagementIcon,
    MatButtonModule,
    MatButtonToggleModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    EngagementStudioDifficultyBar,
    EngagementStudioGamePicker,
    EngagementStudioGamePacks,
    EngagementStudioQuizPacks,
    EngagementStudioMicSection,
    EngagementStudioPollSection,
  ],
  templateUrl: './room-engagement-dialog.html',
  styleUrl: './room-engagement-dialog.scss',
})
export class RoomEngagementDialog implements OnInit {
  private readonly preferences = inject(PreferencesStore);
  private readonly dialog = inject(MatDialog);
  private readonly dialogRef = inject(MatDialogRef<RoomEngagementDialog, void>);
  private readonly destroyRef = inject(DestroyRef);
  private readonly quizDeckStorage = inject(QuizDeckStorage);
  private readonly quizPackRotationStorage = inject(QuizPackRotationStorage);
  readonly data = inject<RoomEngagementDialogData>(MAT_DIALOG_DATA);

  readonly canModerate = computed(() => readSignalInput(this.data.canModerate));
  readonly isHost = computed(() => readSignalInput(this.data.isHost));
  readonly isStageFull = computed(() => readSignalInput(this.data.isStageFull));
  readonly roomTitle = computed(() => readSignalInput(this.data.roomTitle ?? ''));
  readonly roomTopic = computed(() => readSignalInput(this.data.roomTopic ?? ''));
  readonly practiseLang = computed(() => readSignalInput(this.data.practiseLang ?? ''));
  readonly snapshot = computed(() => readSignalInput(this.data.snapshot));
  readonly currentUserId = computed(() => readSignalInput(this.data.currentUserId ?? '').trim());
  readonly listeners = computed(() => readSignalInput(this.data.listeners));
  readonly speakers = computed(() => readSignalInput(this.data.speakers));

  readonly effectiveSuggestionCategoryId = computed<EngagementCategoryId>(() => {
    const category = this.selectedCategoryId();
    if (category !== 'all' || this.topicSearchDraft().trim()) return category;
    const engagement = this.preferences.preferences()?.engagement;
    return engagement?.personalizationEnabled
      ? (engagement.preferredCategories[0] ?? category)
      : category;
  });

  readonly smart = computed(() =>
    getSmartEngagementSuggestions({
      roomTitle: this.roomTitle(),
      roomTopic: this.roomTopic(),
      practiseLang: this.practiseLang(),
      categoryId: this.effectiveSuggestionCategoryId(),
      speakerCount: this.speakers().length,
      listenerCount: this.listeners().length,
    }),
  );

  readonly categories = ENGAGEMENT_CATEGORIES;
  readonly suggestionResultLimit = ENGAGEMENT_SUGGESTION_RESULT_LIMIT;
  readonly quizChainCounts = QUIZ_CHAIN_COUNT_OPTIONS;
  private readonly studioLanguageOverride = signal<QuizPackLanguageCode | null>(null);
  readonly quizPackLanguageCode = computed(
    () =>
      this.studioLanguageOverride() ??
      normalizeQuizPackLanguage(
        readSignalInput(this.data.targetLanguageCode ?? this.data.practiseLang ?? 'en'),
      ),
  );
  readonly quizPackDirection = computed(() =>
    this.quizPackLanguageCode() === 'ar' ? 'rtl' : 'ltr',
  );
  readonly quizPackLanguages = QUIZ_PACK_LANGUAGES;
  readonly prebuiltQuizPacks = computed(() =>
    selectQuizPacksForLanguage(PREBUILT_QUIZ_PACKS, this.quizPackLanguageCode()),
  );
  readonly selectedDifficulty = signal<DifficultyFilter>('all');
  readonly groupSuggestionsByDifficulty = groupItemsByDifficulty;
  readonly wordChainCounts = WORD_CHAIN_COUNT_OPTIONS;
  readonly maxSavedQuizDecks = MAX_SAVED_QUIZ_DECKS;
  readonly durationChoices = [1, 2, 3, 5] as const;
  readonly quizDurationChoices = [15, 30, 45, 60] as const;
  readonly wordDurationChoices = [15, 30, 45, 60] as const;

  readonly orderedGameOptions = computed(() => {
    const recommended = this.smart().recommendedMode;
    return [...STUDIO_GAME_OPTIONS].sort((a, b) => {
      if (a.mode === recommended) return -1;
      if (b.mode === recommended) return 1;
      return 0;
    });
  });

  readonly activeTab = signal<EngagementStudioTab>(
    this.data.initialTab === 'submit-truths'
      ? 'submit-truths'
      : untracked(() => this.canModerate())
        ? this.data.initialTab
        : 'warmup',
  );
  readonly mode = signal<EngagementMode>(
    untracked(() => this.canModerate()) ? (this.data.initialMode ?? 'HOT_SEAT') : 'TWO_TRUTHS',
  );
  readonly quizSource = signal<'packs' | 'browse'>('packs');
  readonly gameSource = signal<'packs' | 'suggestions'>('packs');
  private readonly shuffleHistory = new Map<string, ShuffleHistory>();
  private readonly autoSuggestedHotSeatPrompt = signal('');
  private readonly hasEditedHotSeatPrompt = signal(false);
  readonly prompt = signal('');
  readonly stem = signal('');

  // Shared category + search across browse-based game modes
  readonly selectedCategoryId = signal<EngagementCategoryId>('all');
  readonly topicSearchDraft = signal('');
  readonly quizChainCount = signal<number>(5);
  readonly suggestedQuizPackId = computed(() =>
    this.findLocalizedQuizPackId(
      suggestQuizPackForRoom(this.roomTitle(), this.roomTopic(), this.practiseLang()),
    ),
  );
  private readonly selectedQuizPackIdOverride = signal<string | null>(null);
  readonly selectedQuizPackId = computed(
    () =>
      this.selectedQuizPackIdOverride() ??
      this.suggestedQuizPackId() ??
      this.prebuiltQuizPacks()[0]?.id ??
      null,
  );
  readonly savedQuizDecks = signal<readonly SavedQuizDeck[]>([]);
  readonly quizDeckName = signal('');
  readonly quizDeckSaveOpen = signal(false);
  readonly quizDeckNotice = signal('');
  readonly wordChainCount = signal<number>(1);
  readonly selectedCategoryLabel = computed(
    () => getEngagementCategoryOption(this.selectedCategoryId()).label,
  );
  readonly hasActiveTopicFilter = computed(
    () => this.selectedCategoryId() !== 'all' || this.topicSearchDraft().trim().length > 0,
  );
  readonly showTopicSearchBar = computed(() => {
    const mode = this.mode();
    const isSuggestionMode =
      (mode === 'QUIZ_ROUND' && this.quizSource() === 'browse') ||
      ((mode === 'HOT_SEAT' || mode === 'WORD_CHALLENGE' || mode === 'FINISH_SENTENCE') &&
        this.gameSource() === 'suggestions' &&
        !(mode === 'WORD_CHALLENGE' && this.wordCustomMode()));
    return this.canModerate() && this.activeTab() === 'warmup' && isSuggestionMode;
  });

  // Ready-made localized packs for all non-quiz engagement games
  readonly hotSeatPacks = computed(() =>
    selectGamePacks(HOT_SEAT_PACKS, this.quizPackLanguageCode()),
  );
  readonly suggestedHotSeatPackId = computed(() =>
    suggestGamePackIdForRoom(
      HOT_SEAT_PACKS,
      this.quizPackLanguageCode(),
      this.roomTitle(),
      this.roomTopic(),
      this.practiseLang(),
    ),
  );
  private readonly selectedHotSeatPackIdOverride = signal<string | null>(null);
  readonly selectedHotSeatPackId = computed(
    () =>
      this.selectedHotSeatPackIdOverride() ??
      this.suggestedHotSeatPackId() ??
      this.hotSeatPacks()[0]?.id ??
      null,
  );
  readonly selectedHotSeatPack = computed<HotSeatGamePack | null>(
    () => this.hotSeatPacks().find((pack) => pack.id === this.selectedHotSeatPackId()) ?? null,
  );
  readonly hotSeatPackDifficultyCounts = computed(() => {
    const pack = this.selectedHotSeatPack();
    return pack ? countGamePackItemsByDifficulty(pack.items) : null;
  });
  readonly hotSeatPackGroups = computed(() =>
    groupGamePackItemsByDifficulty(
      this.selectedHotSeatPack()?.items ?? [],
      this.selectedDifficulty(),
    ),
  );
  readonly hotSeatFilteredPackItems = computed(() =>
    filterGamePackItems(this.selectedHotSeatPack()?.items ?? [], this.selectedDifficulty()),
  );
  readonly canShuffleHotSeatPrompt = computed(
    () =>
      (this.gameSource() === 'packs'
        ? this.hotSeatFilteredPackItems().length
        : filterItemsByDifficulty(this.hotSeatSuggestions(), this.selectedDifficulty()).length) > 1,
  );

  readonly wordCluePacks = computed(() =>
    selectGamePacks(WORD_CLUE_PACKS, this.quizPackLanguageCode()),
  );
  readonly suggestedWordCluePackId = computed(() =>
    suggestGamePackIdForRoom(
      WORD_CLUE_PACKS,
      this.quizPackLanguageCode(),
      this.roomTitle(),
      this.roomTopic(),
      this.practiseLang(),
    ),
  );
  private readonly selectedWordCluePackIdOverride = signal<string | null>(null);
  readonly selectedWordCluePackId = computed(
    () =>
      this.selectedWordCluePackIdOverride() ??
      this.suggestedWordCluePackId() ??
      this.wordCluePacks()[0]?.id ??
      null,
  );
  readonly selectedWordCluePack = computed<WordClueGamePack | null>(
    () => this.wordCluePacks().find((pack) => pack.id === this.selectedWordCluePackId()) ?? null,
  );
  readonly wordPackDifficultyCounts = computed(() => {
    const pack = this.selectedWordCluePack();
    return pack ? countGamePackItemsByDifficulty(pack.items) : null;
  });
  readonly wordPackGroups = computed(() =>
    groupGamePackItemsByDifficulty(
      this.selectedWordCluePack()?.items ?? [],
      this.selectedDifficulty(),
    ),
  );
  readonly wordPackFilteredItems = computed(() =>
    filterGamePackItems(this.selectedWordCluePack()?.items ?? [], this.selectedDifficulty()),
  );
  readonly selectedWordPackItemId = signal<string | null>(null);
  readonly selectedWordPackItem = computed<WordCluePackItem | null>(() => {
    const id = this.selectedWordPackItemId();
    return (
      this.wordPackFilteredItems().find((item) => item.id === id) ??
      this.wordPackFilteredItems()[0] ??
      null
    );
  });
  readonly canShuffleWordClue = computed(
    () =>
      !this.wordCustomMode() &&
      (this.gameSource() === 'packs'
        ? this.wordPackFilteredItems().length
        : this.wordSuggestionsFiltered().length) > 1,
  );

  readonly storyChainPacks = computed(() =>
    selectGamePacks(STORY_CHAIN_PACKS, this.quizPackLanguageCode()),
  );
  readonly suggestedStoryChainPackId = computed(() =>
    suggestGamePackIdForRoom(
      STORY_CHAIN_PACKS,
      this.quizPackLanguageCode(),
      this.roomTitle(),
      this.roomTopic(),
      this.practiseLang(),
    ),
  );
  private readonly selectedStoryChainPackIdOverride = signal<string | null>(null);
  readonly selectedStoryChainPackId = computed(
    () =>
      this.selectedStoryChainPackIdOverride() ??
      this.suggestedStoryChainPackId() ??
      this.storyChainPacks()[0]?.id ??
      null,
  );
  readonly selectedStoryChainPack = computed<StoryChainGamePack | null>(
    () =>
      this.storyChainPacks().find((pack) => pack.id === this.selectedStoryChainPackId()) ?? null,
  );
  readonly storyPackDifficultyCounts = computed(() => {
    const pack = this.selectedStoryChainPack();
    return pack ? countGamePackItemsByDifficulty(pack.items) : null;
  });
  readonly storyPackGroups = computed(() =>
    groupGamePackItemsByDifficulty(
      this.selectedStoryChainPack()?.items ?? [],
      this.selectedDifficulty(),
    ),
  );
  readonly storyFilteredPackItems = computed(() =>
    filterGamePackItems(this.selectedStoryChainPack()?.items ?? [], this.selectedDifficulty()),
  );
  readonly canShuffleStoryOpening = computed(
    () =>
      (this.gameSource() === 'packs'
        ? this.storyFilteredPackItems().length
        : this.storySuggestionsFiltered().length) > 1,
  );

  readonly twoTruthsPacks = computed(() =>
    selectGamePacks(TWO_TRUTHS_PACKS, this.quizPackLanguageCode()),
  );
  readonly suggestedTwoTruthsPackId = computed(() =>
    suggestGamePackIdForRoom(
      TWO_TRUTHS_PACKS,
      this.quizPackLanguageCode(),
      this.roomTitle(),
      this.roomTopic(),
      this.practiseLang(),
    ),
  );
  private readonly selectedTwoTruthsPackIdOverride = signal<string | null>(null);
  readonly selectedTwoTruthsPackId = computed(
    () =>
      this.selectedTwoTruthsPackIdOverride() ??
      this.suggestedTwoTruthsPackId() ??
      this.twoTruthsPacks()[0]?.id ??
      null,
  );
  readonly selectedTwoTruthsPack = computed<TwoTruthsGamePack | null>(
    () => this.twoTruthsPacks().find((pack) => pack.id === this.selectedTwoTruthsPackId()) ?? null,
  );
  readonly twoTruthsPackDifficultyCounts = computed(() => {
    const pack = this.selectedTwoTruthsPack();
    return pack ? countGamePackItemsByDifficulty(pack.items) : null;
  });
  readonly twoTruthsPackGroups = computed(() =>
    groupGamePackItemsByDifficulty(
      this.selectedTwoTruthsPack()?.items ?? [],
      this.selectedDifficulty(),
    ),
  );
  readonly canShuffleTwoTruthsStarter = computed(() => {
    const packItems = filterGamePackItems(
      this.selectedTwoTruthsPack()?.items ?? [],
      this.selectedDifficulty(),
    );
    return (
      packItems.length > 1 ||
      (packItems.length === 0 &&
        filterItemsByDifficulty(this.smart().twoTruthsTemplates, this.selectedDifficulty()).length >
          1)
    );
  });

  readonly pollPacks = computed(() => selectGamePacks(POLL_PACKS, this.quizPackLanguageCode()));
  readonly suggestedPollPackId = computed(() =>
    suggestGamePackIdForRoom(
      POLL_PACKS,
      this.quizPackLanguageCode(),
      this.roomTitle(),
      this.roomTopic(),
      this.practiseLang(),
    ),
  );
  private readonly selectedPollPackIdOverride = signal<string | null>(null);
  readonly selectedPollPackId = computed(
    () =>
      this.selectedPollPackIdOverride() ??
      this.suggestedPollPackId() ??
      this.pollPacks()[0]?.id ??
      null,
  );
  readonly selectedPollPack = computed<PollGamePack | null>(
    () => this.pollPacks().find((pack) => pack.id === this.selectedPollPackId()) ?? null,
  );

  // Quiz state supports API suggestions, quiz chains, spoiler-safe preview, and custom authoring.
  readonly quizCustomMode = signal(false);
  readonly randomizedQuizPackItems = signal<readonly QuizChainItem[] | null>(null);
  private readonly quizPackPreviewIds = signal<ReadonlySet<string>>(new Set());
  readonly shuffleAnnouncement = signal('');
  readonly quizGroupOverrides = signal<ReadonlyMap<string, boolean>>(new Map());
  readonly selectedQuizSuggestion = signal<EngagementSuggestion | null>(null);
  readonly customQuizQuestion = signal('');
  readonly customQuizOptions = signal<readonly string[]>(['', '']);
  readonly customQuizAnswerIndex = signal<0 | 1 | 2 | 3>(0);
  readonly quizDurationSeconds = signal(15);

  // Word clue state supports API suggestions and custom authoring.
  readonly wordCustomMode = signal(false);
  readonly selectedWordSuggestion = signal<EngagementSuggestion | null>(null);
  readonly customWordClue = signal('');
  readonly customWordAnswer = signal('');
  readonly wordDurationSeconds = signal(15);

  readonly durationMinutes = signal<number>(
    untracked(() => this.smart().recommendedDurationMinutes),
  );
  readonly statementOne = signal(
    untracked(
      () =>
        this.selectedTwoTruthsPack()?.items[0]?.statements[0] ??
        this.smart().twoTruthsTemplates[0]?.statements[0] ??
        '',
    ),
  );
  readonly statementTwo = signal(
    untracked(
      () =>
        this.selectedTwoTruthsPack()?.items[0]?.statements[1] ??
        this.smart().twoTruthsTemplates[0]?.statements[1] ??
        '',
    ),
  );
  readonly statementThree = signal(
    untracked(
      () =>
        this.selectedTwoTruthsPack()?.items[0]?.statements[2] ??
        this.smart().twoTruthsTemplates[0]?.statements[2] ??
        '',
    ),
  );
  readonly oddIndex = signal<number>(
    untracked(
      () =>
        this.selectedTwoTruthsPack()?.items[0]?.oddIndex ??
        this.smart().twoTruthsTemplates[0]?.oddIndex ??
        2,
    ),
  );
  readonly oddExplanation = signal(
    untracked(
      () =>
        this.selectedTwoTruthsPack()?.items[0]?.explanation ??
        this.smart().twoTruthsTemplates[0]?.explanation ??
        '',
    ),
  );

  readonly pollQuestion = signal(
    untracked(
      () =>
        this.selectedPollPack()?.items[0]?.question ?? this.smart().pollPresets[0]?.question ?? '',
    ),
  );
  readonly pollOptionA = signal(
    untracked(
      () =>
        this.selectedPollPack()?.items[0]?.optionA ?? this.smart().pollPresets[0]?.optionA ?? '',
    ),
  );
  readonly pollOptionB = signal(
    untracked(
      () =>
        this.selectedPollPack()?.items[0]?.optionB ?? this.smart().pollPresets[0]?.optionB ?? '',
    ),
  );

  readonly now = signal(Date.now());
  private readonly serverOffset = signal(0);
  private readonly optimisticInvitedIds = signal<ReadonlySet<string>>(new Set());
  readonly microMicEnabled = linkedSignal(() => this.snapshot()?.microMicEnabled ?? false);
  readonly inviteNote = signal(
    this.data.preselectedNote || untracked(() => this.smart().inviteNotes[0] || ''),
  );
  readonly listenerQuery = signal('');
  readonly contentSuggestions = this.data.contentSuggestions;
  readonly contentLoading = this.data.contentLoading;

  readonly hotSeatSuggestions = computed(() =>
    suggestionPreview(
      this.filterByPreferredTopics(
        this.contentSuggestions().filter((suggestion) => suggestion.mode === 'HOT_SEAT'),
      ),
      this.selectedCategoryId(),
      this.topicSearchDraft(),
    ),
  );
  readonly storySuggestions = computed(() =>
    suggestionPreview(
      this.filterByPreferredTopics(
        this.contentSuggestions().filter((suggestion) => suggestion.mode === 'FINISH_SENTENCE'),
      ),
      this.selectedCategoryId(),
      this.topicSearchDraft(),
    ),
  );
  readonly storySuggestionsFiltered = computed(() =>
    filterItemsByDifficulty(this.storySuggestions(), this.selectedDifficulty()),
  );
  readonly quizSuggestionsBeforeDifficulty = computed(() => {
    return suggestionPreview(
      this.filterByPreferredTopics(
        this.contentSuggestions().filter((suggestion) => suggestion.mode === 'QUIZ_ROUND'),
      ),
      this.selectedCategoryId(),
      this.topicSearchDraft(),
      true,
    );
  });
  readonly quizBrowseDifficultyCounts = computed(() => {
    const list = this.quizSuggestionsBeforeDifficulty();
    return list.some((item) => item.difficulty !== undefined) ? countByDifficulty(list) : null;
  });
  readonly quizSuggestions = computed(() =>
    filterItemsByDifficulty(this.quizSuggestionsBeforeDifficulty(), this.selectedDifficulty()),
  );
  readonly canShuffleQuizSuggestion = computed(() => this.quizSuggestions().length > 1);
  readonly quizPackLanguageShortLabel = computed(
    () =>
      QUIZ_PACK_LANGUAGES.find((lang) => lang.code === this.quizPackLanguageCode())?.shortLabel ??
      this.quizPackLanguageCode().toUpperCase(),
  );
  readonly selectedQuizPack = computed<PrebuiltQuizPack | null>(
    () => this.prebuiltQuizPacks().find((pack) => pack.id === this.selectedQuizPackId()) ?? null,
  );
  readonly selectedQuizPackPreview = computed(() =>
    buildQuizPackPreview(
      this.selectedQuizPack(),
      this.quizChainCount(),
      this.quizDurationSeconds(),
      3,
      this.selectedDifficulty(),
      this.randomizedQuizPackItems(),
    ),
  );
  readonly canShuffleQuizPack = computed(() => {
    const preview = this.selectedQuizPackPreview();
    return Boolean(preview && preview.filteredQuestionCount >= this.quizChainCount());
  });
  readonly previewWordSuggestion = computed<EngagementSuggestion | null>(() => {
    const packItem = this.selectedWordPackItem();
    if (this.gameSource() === 'packs') {
      if (!packItem) return null;
      return {
        id: packItem.id,
        mode: 'WORD_CHALLENGE',
        text: packItem.clue,
        answerText: packItem.answerText,
        difficulty: packItem.difficulty,
      };
    }
    return this.selectedWordSuggestion() ?? this.wordSuggestionsFiltered()[0] ?? null;
  });
  readonly studioActivitySummary = computed(() =>
    buildStudioActivitySummary({
      mode: this.mode(),
      tab: this.activeTab(),
      quizSource: this.quizSource(),
      quizCustomMode: this.quizCustomMode(),
      quizChainCount: this.quizChainCount(),
      quizDurationSeconds: this.quizDurationSeconds(),
      packPreview: this.selectedQuizPackPreview(),
      activeQuizSuggestion: this.activeQuizSuggestion(),
      customQuizQuestion: this.customQuizQuestion(),
      wordCustomMode: this.wordCustomMode(),
      wordChainCount: this.wordChainCount(),
      wordDurationSeconds: this.wordDurationSeconds(),
      selectedWordSuggestion: this.previewWordSuggestion(),
      customWordClue: this.customWordClue(),
      hotSeatPrompt: this.prompt(),
      hotSeatMinutes: this.durationMinutes(),
      storyStem: this.stem(),
      truthStatementsCount: [
        this.statementOne(),
        this.statementTwo(),
        this.statementThree(),
      ].filter((s) => s.trim().length > 0).length,
      pollQuestion: this.pollQuestion(),
      microMicEnabled: this.microMicEnabled(),
    }),
  );
  readonly activeQuizSuggestion = computed(() => {
    const suggestions = this.quizSuggestions();
    const selectedId = this.selectedQuizSuggestion()?.id;
    return suggestions.find((suggestion) => suggestion.id === selectedId) ?? suggestions[0] ?? null;
  });
  readonly quizSuggestionGroups = computed(() => groupQuizSuggestions(this.quizSuggestions()));
  readonly wordSuggestions = computed(() =>
    suggestionPreview(
      this.filterByPreferredTopics(
        this.contentSuggestions().filter((suggestion) => suggestion.mode === 'WORD_CHALLENGE'),
      ),
      this.selectedCategoryId(),
      this.topicSearchDraft(),
      true,
    ),
  );
  readonly wordSuggestionsFiltered = computed(() =>
    filterItemsByDifficulty(this.wordSuggestions(), this.selectedDifficulty()),
  );
  readonly wordSuggestionGroups = computed(() =>
    groupItemsByDifficulty(this.wordSuggestionsFiltered()),
  );
  readonly preferredFirstChainItem = computed<QuizChainItem | null>(() => {
    const selectedSug = this.activeQuizSuggestion();
    if (selectedSug) {
      const converted = quizChainItemFromSuggestion(selectedSug);
      if (converted) return converted;
    }
    return null;
  });

  readonly queuedQuizItems = computed(() =>
    buildQuizChainQueue({
      categoryId: this.selectedCategoryId(),
      query: this.topicSearchDraft(),
      difficulty: this.selectedDifficulty(),
      contentSuggestions: this.filterByPreferredTopics(this.contentSuggestions()),
      localPresets: this.smart().quizPresets,
      preferredFirst: this.preferredFirstChainItem(),
      count: this.quizChainCount(),
    }),
  );
  readonly exactQuizChainItems = computed(() =>
    buildQuizChainQueue({
      categoryId: this.selectedCategoryId(),
      query: this.topicSearchDraft(),
      difficulty: this.selectedDifficulty(),
      contentSuggestions: this.filterByPreferredTopics(this.contentSuggestions()),
      localPresets: this.smart().quizPresets,
      preferredFirst: this.preferredFirstChainItem(),
      count: this.quizChainCount(),
      allowSearchBackfill: false,
    }),
  );
  readonly quizSearchBackfillNotice = computed(() => {
    const query = this.topicSearchDraft().trim();
    const addedCount = this.queuedQuizItems().length - this.exactQuizChainItems().length;
    if (this.quizChainCount() < 2 || !query || addedCount < 1) return null;
    const source =
      this.selectedCategoryId() === 'all' ? 'other topics' : this.selectedCategoryLabel();
    return `${this.exactQuizChainItems().length} matched “${query}”. Added ${addedCount} more from ${source}.`;
  });

  readonly canSaveQuizDeck = computed(() => {
    const name = this.quizDeckName().trim();
    return (
      this.isHost() &&
      Boolean(this.currentUserId()) &&
      this.savedQuizDecks().length < MAX_SAVED_QUIZ_DECKS &&
      this.queuedQuizItems().length >= 2 &&
      name.length >= 2 &&
      name.length <= 40 &&
      !this.quizDeckNameConflict()
    );
  });

  readonly quizDeckNameConflict = computed(() => {
    const name = this.quizDeckName().trim();
    return (
      name.length >= 2 &&
      this.savedQuizDecks().some((deck) => deck.name.toLowerCase() === name.toLowerCase())
    );
  });

  readonly preferredFirstWordItem = computed<WordChainItem | null>(() => {
    const selectedSug = this.selectedWordSuggestion();
    if (this.gameSource() === 'suggestions' && selectedSug) {
      const converted = wordChainItemFromSuggestion(selectedSug);
      if (converted) return converted;
    }
    const packItem = this.selectedWordPackItem();
    const pack = this.selectedWordCluePack();
    if (this.gameSource() === 'packs' && packItem && pack) {
      return {
        id: packItem.id,
        prompt: packItem.clue,
        answerText: packItem.answerText,
        categoryId: pack.categoryId,
        categoryLabel: packItem.categoryLabel ?? pack.categoryLabel,
        difficulty: packItem.difficulty,
      };
    }
    return null;
  });

  readonly queuedWordItems = computed(() => {
    const packItems = wordChainItemsFromGamePack(
      this.selectedWordCluePack(),
      this.selectedDifficulty(),
    );
    const usePackFirst = this.gameSource() === 'packs';

    return buildWordChainQueue({
      categoryId: this.selectedCategoryId(),
      query: this.topicSearchDraft(),
      difficulty: this.selectedDifficulty(),
      contentSuggestions: usePackFirst
        ? []
        : this.filterByPreferredTopics(this.contentSuggestions()),
      localPresets: [],
      extraItems: usePackFirst ? packItems : [],
      preferredFirst: this.preferredFirstWordItem(),
      count: this.wordChainCount(),
    });
  });

  private suggestionsRequested = false;
  private readonly requestedQuizCategoryPools = new Set<EngagementCategoryId>();

  readonly isSubmittingPendingTruths = computed(
    () => this.activeTab() === 'submit-truths' && Boolean(this.data.pendingSubmitActivityId),
  );

  readonly dialogTitle = computed(() => {
    if (this.isSubmittingPendingTruths()) return 'Write 3 lines';
    if (!this.canModerate()) return 'Two truths';
    switch (this.activeTab()) {
      case 'poll':
        return 'Room poll';
      case 'mic':
        return '30s mic';
      default:
        return 'Games';
    }
  });

  readonly truthsHasDuplicate = computed(() =>
    hasDuplicateEntries([this.statementOne(), this.statementTwo(), this.statementThree()]),
  );

  readonly hasThreeDistinctStatements = computed(
    () =>
      [this.statementOne(), this.statementTwo(), this.statementThree()].every(
        (item) => item.trim().length > 0,
      ) && !this.truthsHasDuplicate(),
  );

  readonly customQuizHasDuplicate = computed(() => hasDuplicateEntries(this.customQuizOptions()));

  readonly hasValidCustomQuiz = computed(
    () =>
      this.customQuizQuestion().trim().length > 0 &&
      this.customQuizOptions().length >= 2 &&
      this.customQuizOptions().every((opt) => opt.trim().length > 0) &&
      this.customQuizAnswerIndex() < this.customQuizOptions().length &&
      !this.customQuizHasDuplicate(),
  );

  readonly hasValidCustomWord = computed(
    () => this.customWordClue().trim().length > 0 && this.customWordAnswer().trim().length > 0,
  );

  readonly pollHasDuplicate = computed(() =>
    hasDuplicateEntries([this.pollOptionA(), this.pollOptionB()]),
  );

  readonly canLaunchWarmup = computed(() => {
    if (this.isSubmittingPendingTruths()) return this.hasThreeDistinctStatements();
    if (!this.canModerate() || this.mode() === 'TWO_TRUTHS') {
      return this.hasThreeDistinctStatements();
    }
    if (this.mode() === 'HOT_SEAT') {
      return this.prompt().trim().length > 0;
    }
    if (this.mode() === 'QUIZ_ROUND') {
      if (this.quizSource() === 'packs') {
        const preview = this.selectedQuizPackPreview();
        return Boolean(
          this.data.onStartQuizChain &&
          this.currentUserId() &&
          preview &&
          preview.filteredQuestionCount >= this.quizChainCount(),
        );
      }
      if (this.quizCustomMode()) return this.hasValidCustomQuiz();
      return this.activeQuizSuggestion() !== null || this.queuedQuizItems().length > 0;
    }
    if (this.mode() === 'WORD_CHALLENGE') {
      if (this.gameSource() === 'packs') {
        return this.selectedWordPackItem() !== null && this.queuedWordItems().length > 0;
      }
      if (this.wordCustomMode()) return this.hasValidCustomWord();
      return this.selectedWordSuggestion() !== null || this.queuedWordItems().length > 0;
    }
    return this.stem().trim().length > 0;
  });

  readonly primaryLaunchLabel = computed(() => {
    if (this.isSubmittingPendingTruths()) return 'Share statements';
    switch (this.mode()) {
      case 'HOT_SEAT':
        return 'Start hot seat';
      case 'TWO_TRUTHS':
        return 'Start two truths';
      case 'QUIZ_ROUND': {
        if (this.quizSource() === 'packs') {
          return `Start ${this.quizChainCount()}-question quiz`;
        }
        if (!this.quizCustomMode() && this.quizChainCount() > 1) {
          const total = this.queuedQuizItems().length;
          if (total > 1) return `Start ${total}-question chain`;
        }
        return 'Start quiz';
      }
      case 'WORD_CHALLENGE': {
        if (!this.wordCustomMode() && this.wordChainCount() > 1) {
          const total = this.queuedWordItems().length;
          if (total > 1) return `Start ${total}-word chain`;
        }
        return 'Start word clue';
      }
      case 'FINISH_SENTENCE':
        return 'Start story chain';
    }
  });

  readonly canOpenPoll = computed(
    () =>
      this.pollQuestion().trim().length > 0 &&
      this.pollOptionA().trim().length > 0 &&
      this.pollOptionB().trim().length > 0 &&
      !this.pollHasDuplicate(),
  );

  readonly microSpeakers = computed(() =>
    this.speakers().filter((speaker) => speaker.seatMode === 'MICRO_MIC'),
  );

  readonly orderedListeners = computed(() =>
    sortListenersForMicInvite(
      this.listeners(),
      this.data.preselectedListenerId,
      this.listenerQuery(),
    ),
  );
  readonly microSpeakerRows = computed<readonly StudioMicPerson[]>(() =>
    this.microSpeakers().map((speaker) => ({
      id: speaker.id,
      name: speaker.name,
      initial: speaker.initial,
      avatarUrl: speaker.avatarUrl,
      chipClass: speaker.chipClass,
      remainingLabel: this.speakerRemainingLabel(speaker),
    })),
  );
  readonly micListenerRows = computed<readonly StudioMicPerson[]>(() =>
    this.orderedListeners().map((listener) => ({
      id: listener.id,
      name: listener.name,
      initial: listener.initial,
      avatarUrl: listener.avatarUrl,
      chipClass: listener.chipClass,
      statusLabel: this.listenerStatusLabel(listener),
      highlighted: listener.id === this.data.preselectedListenerId,
      invited: this.isListenerInvited(listener),
    })),
  );

  constructor() {
    effect(() => {
      this.savedQuizDecks.set(this.quizDeckStorage.read(this.currentUserId()));
    });

    effect(() => {
      if (
        this.mode() !== 'QUIZ_ROUND' ||
        this.selectedCategoryId() !== 'all' ||
        this.topicSearchDraft().trim()
      ) {
        return;
      }

      const groups = this.quizSuggestionGroups();
      const overrides = this.quizGroupOverrides();
      const expandedGroups = groups.filter(
        (group, index) => overrides.get(group.id) ?? index === 0,
      );
      for (const group of expandedGroups) {
        untracked(() => this.onQuizCategoryOpened(group.categoryId));
      }
    });

    let seededHotSeatPrompt = '';
    let seededStoryStem = '';

    effect(() => {
      const hotSeatPrompt =
        this.gameSource() === 'packs'
          ? this.hotSeatFilteredPackItems()[0]?.prompt
          : this.hotSeatSuggestions()[0]?.text;
      const currentPrompt = this.prompt().trim();
      if (
        hotSeatPrompt &&
        !this.hasEditedHotSeatPrompt() &&
        (!currentPrompt || currentPrompt === seededHotSeatPrompt)
      ) {
        seededHotSeatPrompt = hotSeatPrompt;
        this.autoSuggestedHotSeatPrompt.set(seededHotSeatPrompt);
        this.prompt.set(seededHotSeatPrompt);
      }

      const storyStem =
        this.gameSource() === 'packs'
          ? this.storyFilteredPackItems()[0]?.stem
          : this.storySuggestions()[0]?.text;
      if (storyStem && (!this.stem().trim() || this.stem() === seededStoryStem)) {
        seededStoryStem = storyStem;
        this.stem.set(storyStem);
      }
    });

    effect(() => {
      const state = this.snapshot();
      if (state) this.serverOffset.set(state.serverNow - Date.now());
    });

    // Clear optimistic mic-invite tracking if a listener joins the stage or leaves the room.
    effect(() => {
      const listenerIds = new Set(this.listeners().map((l) => l.id));
      const optimistic = this.optimisticInvitedIds();
      if (optimistic.size === 0) return;
      const pruned = new Set([...optimistic].filter((id) => listenerIds.has(id)));
      if (pruned.size !== optimistic.size) {
        this.optimisticInvitedIds.set(pruned);
      }
    });

    const timer = setInterval(() => this.now.set(Date.now()), 1000);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  ngOnInit(): void {
    if (this.activeTab() === 'warmup') this.requestContent();
  }

  private requestContent(): void {
    if (this.suggestionsRequested) return;
    this.suggestionsRequested = true;
    this.fetchSuggestionsForControls(false);
  }

  private fetchSuggestionsForControls(refresh: boolean): void {
    const mode = this.mode();
    if (
      mode === 'TWO_TRUTHS' ||
      (mode === 'QUIZ_ROUND' && this.quizSource() === 'packs') ||
      ((mode === 'HOT_SEAT' || mode === 'WORD_CHALLENGE' || mode === 'FINISH_SENTENCE') &&
        this.gameSource() === 'packs')
    ) {
      return;
    }

    const categoryId = this.selectedCategoryId();
    const typedQuery = this.topicSearchDraft().trim();
    this.data.onLoadContent({
      categoryId,
      query: typedQuery,
      mode,
      refresh,
    });
  }

  onCategoryChange(categoryId: EngagementCategoryId): void {
    this.selectedCategoryId.set(categoryId);
    this.quizGroupOverrides.set(new Map());
    this.selectedQuizSuggestion.set(null);
    this.selectedWordSuggestion.set(null);
    this.fetchSuggestionsForControls(false);
  }

  private onQuizCategoryOpened(categoryId: EngagementCategoryId): void {
    if (
      categoryId === 'all' ||
      this.selectedCategoryId() !== 'all' ||
      this.topicSearchDraft().trim() ||
      this.requestedQuizCategoryPools.has(categoryId)
    ) {
      return;
    }

    const categoryCount = this.contentSuggestions().filter((suggestion) => {
      if (suggestion.mode !== 'QUIZ_ROUND') return false;
      const suggestionCategoryId =
        suggestion.categoryId && suggestion.categoryId !== 'all'
          ? suggestion.categoryId
          : classifyCategoryFromLabel(suggestion.categoryLabel ?? suggestion.text);
      return suggestionCategoryId === categoryId;
    }).length;
    if (categoryCount >= ENGAGEMENT_SUGGESTION_RESULT_LIMIT) return;

    this.requestedQuizCategoryPools.add(categoryId);
    this.data.onLoadContent({ categoryId, mode: 'QUIZ_ROUND' });
  }

  onTopicSearchInput(query: string): void {
    this.topicSearchDraft.set(query);
    this.quizGroupOverrides.set(new Map());
    this.selectedQuizSuggestion.set(null);
    this.selectedWordSuggestion.set(null);
  }

  onQuizChainCountChange(count: number): void {
    this.quizChainCount.set(count);
    this.resetQuizPackPreview();
    if (count > 1) {
      this.quizCustomMode.set(false);
    }
  }

  openQuizDeckSave(): void {
    this.quizDeckNotice.set('');
    this.quizDeckName.set('');
    this.quizDeckSaveOpen.set(true);
  }

  cancelQuizDeckSave(): void {
    this.quizDeckSaveOpen.set(false);
    this.quizDeckName.set('');
  }

  saveCurrentQuizDeck(event?: Event): void {
    event?.preventDefault();
    if (!this.canSaveQuizDeck()) {
      this.quizDeckNotice.set('Choose a name and at least two questions.');
      return;
    }

    const next = this.quizDeckStorage.save(
      this.currentUserId(),
      this.quizDeckName(),
      this.selectedCategoryLabel(),
      this.queuedQuizItems(),
    );
    if (!next) {
      this.quizDeckNotice.set('That name is already in use, or your deck list is full.');
      return;
    }

    const savedName = this.quizDeckName().trim();
    this.savedQuizDecks.set(next);
    this.quizDeckSaveOpen.set(false);
    this.quizDeckName.set('');
    this.quizDeckNotice.set(`${savedName} saved on this device.`);
  }

  deleteQuizDeck(deckId: string): void {
    this.savedQuizDecks.set(this.quizDeckStorage.delete(this.currentUserId(), deckId));
    this.quizDeckNotice.set('Deck deleted.');
  }

  playSavedQuizDeck(deck: SavedQuizDeck): void {
    if (!this.isHost() || !this.data.onStartQuizChain || deck.items.length < 2) return;
    this.confirmActiveGameReplacement(() => {
      this.data.onStartQuizChain?.({
        items: deck.items,
        categoryLabel: deck.categoryLabel,
        durationSeconds: this.quizDurationSeconds(),
      });
      this.dialogRef.close();
    });
  }

  private confirmActiveGameReplacement(onConfirm: () => void): void {
    const active = this.snapshot()?.activity;
    const copy = active ? this.activeGameReplacementCopy(active) : null;
    if (!copy) {
      onConfirm();
      return;
    }

    const data: ConfirmActionDialogData = {
      ...copy,
      danger: true,
    };
    this.dialog
      .open<ConfirmActionDialog, ConfirmActionDialogData, boolean>(ConfirmActionDialog, {
        width: '400px',
        maxWidth: 'calc(100vw - 24px)',
        data,
      })
      .afterClosed()
      .subscribe((confirmed) => {
        if (confirmed) onConfirm();
      });
  }

  private activeGameReplacementCopy(
    active: NonNullable<EngagementSnapshot['activity']>,
  ): Pick<ConfirmActionDialogData, 'title' | 'message' | 'confirmLabel'> | null {
    switch (active.type) {
      case 'QUIZ_ROUND': {
        const revealed = active.answerIndex !== null && active.answerIndex !== undefined;
        const hasVotes = (active.counts ?? []).some((count) => count > 0);
        const hasRemainingChain = (active.quizChain?.remainingCount ?? 0) > 0;
        if ((!revealed && hasVotes) || hasRemainingChain) {
          return {
            title: 'Replace this quiz?',
            message: 'Starting a new game will end this quiz and clear its votes.',
            confirmLabel: 'Replace quiz',
          };
        }
        return null;
      }
      case 'WORD_CHALLENGE': {
        const solvedOrRevealed = Boolean(active.answerText?.trim());
        const hasRemainingChain = (active.wordChain?.remainingCount ?? 0) > 0;
        if (!solvedOrRevealed || hasRemainingChain) {
          return {
            title: 'Replace this word clue?',
            message: 'Starting a new game will end this word clue round.',
            confirmLabel: 'Replace word',
          };
        }
        return null;
      }
      case 'TWO_TRUTHS': {
        const revealed = active.oddIndex !== null && active.oddIndex !== undefined;
        if (!revealed) {
          return {
            title: 'Replace two truths?',
            message: 'Starting a new game will end the current Two truths round.',
            confirmLabel: 'Replace round',
          };
        }
        return null;
      }
      case 'FINISH_SENTENCE': {
        const hasLines = (active.storyLines?.length ?? 0) > 0;
        const goalReached = Boolean(active.storySummary?.goalReached);
        if (hasLines && !goalReached) {
          return {
            title: 'Replace this story?',
            message: 'Starting a new game will end the current story chain.',
            confirmLabel: 'Replace story',
          };
        }
        return null;
      }
      default:
        return null;
    }
  }

  onWordChainCountChange(count: number): void {
    this.wordChainCount.set(count);
    if (count > 1) {
      this.wordCustomMode.set(false);
    }
    this.fetchSuggestionsForControls(false);
  }

  submitTopicSearch(event?: Event): void {
    event?.preventDefault();
    if (
      this.mode() === 'HOT_SEAT' &&
      !this.hasEditedHotSeatPrompt() &&
      this.prompt().trim() === this.autoSuggestedHotSeatPrompt()
    ) {
      this.prompt.set('');
      this.autoSuggestedHotSeatPrompt.set('');
    }
    this.quizGroupOverrides.set(new Map());
    this.selectedQuizSuggestion.set(null);
    this.selectedWordSuggestion.set(null);
    this.fetchSuggestionsForControls(true);
  }

  clearTopicSearch(): void {
    this.topicSearchDraft.set('');
    this.quizGroupOverrides.set(new Map());
    this.selectedQuizSuggestion.set(null);
    this.selectedWordSuggestion.set(null);
    this.fetchSuggestionsForControls(false);
  }

  refreshTopicSuggestions(): void {
    this.fetchSuggestionsForControls(true);
  }

  resetTopicFilters(): void {
    this.selectedCategoryId.set('all');
    this.topicSearchDraft.set('');
    this.quizGroupOverrides.set(new Map());
    this.selectedQuizSuggestion.set(null);
    this.selectedWordSuggestion.set(null);
    this.fetchSuggestionsForControls(false);
  }

  selectTab(tab: EngagementStudioTab): void {
    this.activeTab.set(tab);
    if (tab === 'warmup') this.requestContent();
  }

  selectMode(mode: EngagementMode): void {
    if (this.mode() !== mode) {
      this.selectedDifficulty.set('all');
      this.selectedCategoryId.set('all');
      this.topicSearchDraft.set('');
      this.resetQuizPackPreview();
    }
    this.mode.set(mode);
    this.fetchSuggestionsForControls(false);
  }

  selectQuizSource(source: 'packs' | 'browse'): void {
    this.quizSource.set(source);
    this.resetQuizPackPreview();
    if (source === 'browse') {
      this.fetchSuggestionsForControls(false);
    }
  }

  selectGameSource(source: 'packs' | 'suggestions'): void {
    this.gameSource.set(source);

    if (this.mode() === 'WORD_CHALLENGE') {
      this.wordCustomMode.set(false);
      if (source === 'packs') {
        this.selectedWordSuggestion.set(null);
        this.wordChainCount.set(1);
      }
    }

    if (source === 'suggestions') {
      this.fetchSuggestionsForControls(false);
    }
  }

  selectQuizPack(packId: string): void {
    this.selectedQuizPackIdOverride.set(packId);
    this.resetQuizPackPreview();
  }

  setDifficulty(filter: DifficultyFilter): void {
    this.selectedDifficulty.set(filter);
    this.resetQuizPackPreview();
    this.selectedQuizSuggestion.set(null);
    this.selectedWordSuggestion.set(null);
    this.selectedWordPackItemId.set(null);
  }

  selectQuizPackLanguage(languageCode: QuizPackLanguageCode): void {
    this.selectStudioLanguage(languageCode);
  }

  selectStudioLanguage(languageCode: QuizPackLanguageCode): void {
    this.resetQuizPackPreview();
    const selectedQuizSeries = this.selectedQuizPack()?.seriesId;
    const quizPacks = selectQuizPacksForLanguage(PREBUILT_QUIZ_PACKS, languageCode);
    const nextQuizPack =
      quizPacks.find((pack) => pack.seriesId === selectedQuizSeries) ?? quizPacks[0] ?? null;

    const hotSeatSeries = this.selectedHotSeatPack()?.seriesId;
    const hotPacks = selectGamePacks(HOT_SEAT_PACKS, languageCode);
    const nextHotPack =
      hotPacks.find((pack) => pack.seriesId === hotSeatSeries) ?? hotPacks[0] ?? null;

    const wordSeries = this.selectedWordCluePack()?.seriesId;
    const wordPacks = selectGamePacks(WORD_CLUE_PACKS, languageCode);
    const nextWordPack =
      wordPacks.find((pack) => pack.seriesId === wordSeries) ?? wordPacks[0] ?? null;

    const storySeries = this.selectedStoryChainPack()?.seriesId;
    const storyPacks = selectGamePacks(STORY_CHAIN_PACKS, languageCode);
    const nextStoryPack =
      storyPacks.find((pack) => pack.seriesId === storySeries) ?? storyPacks[0] ?? null;

    const truthsSeries = this.selectedTwoTruthsPack()?.seriesId;
    const truthsPacks = selectGamePacks(TWO_TRUTHS_PACKS, languageCode);
    const nextTruthsPack =
      truthsPacks.find((pack) => pack.seriesId === truthsSeries) ?? truthsPacks[0] ?? null;

    const pollSeries = this.selectedPollPack()?.seriesId;
    const localizedPollPacks = selectGamePacks(POLL_PACKS, languageCode);
    const nextPollPack =
      localizedPollPacks.find((pack) => pack.seriesId === pollSeries) ??
      localizedPollPacks[0] ??
      null;

    this.studioLanguageOverride.set(languageCode);
    this.selectedQuizPackIdOverride.set(nextQuizPack?.id ?? null);
    this.selectedHotSeatPackIdOverride.set(nextHotPack?.id ?? null);
    this.selectedWordCluePackIdOverride.set(nextWordPack?.id ?? null);
    this.selectedStoryChainPackIdOverride.set(nextStoryPack?.id ?? null);
    this.selectedTwoTruthsPackIdOverride.set(nextTruthsPack?.id ?? null);
    this.selectedPollPackIdOverride.set(nextPollPack?.id ?? null);

    if (this.activeTab() === 'poll' && nextPollPack) {
      const firstPoll = filterGamePackItems(nextPollPack.items, this.selectedDifficulty())[0];
      if (firstPoll) {
        this.applyPollPreset(firstPoll);
      }
      return;
    }

    switch (this.mode()) {
      case 'HOT_SEAT': {
        const firstPrompt = filterGamePackItems(
          nextHotPack?.items ?? [],
          this.selectedDifficulty(),
        )[0];
        if (firstPrompt) {
          this.applyHotSeatPackPrompt(firstPrompt);
        }
        break;
      }
      case 'WORD_CHALLENGE': {
        this.wordCustomMode.set(false);
        this.selectedWordSuggestion.set(null);
        const firstWord = filterGamePackItems(
          nextWordPack?.items ?? [],
          this.selectedDifficulty(),
        )[0];
        this.selectedWordPackItemId.set(firstWord?.id ?? null);
        break;
      }
      case 'FINISH_SENTENCE': {
        const firstStem = filterGamePackItems(
          nextStoryPack?.items ?? [],
          this.selectedDifficulty(),
        )[0];
        if (firstStem) {
          this.stem.set(firstStem.stem);
        }
        break;
      }
      case 'TWO_TRUTHS': {
        const firstTruth = filterGamePackItems(
          nextTruthsPack?.items ?? [],
          this.selectedDifficulty(),
        )[0];
        if (firstTruth) {
          this.applyTwoTruthsPackItem(firstTruth);
        }
        break;
      }
      default:
        break;
    }
  }

  private findLocalizedQuizPackId(seriesId: string | null): string | null {
    if (!seriesId) return null;
    return this.prebuiltQuizPacks().find((pack) => pack.seriesId === seriesId)?.id ?? null;
  }

  selectHotSeatPack(packId: string): void {
    this.selectedHotSeatPackIdOverride.set(packId);
    const pack = this.hotSeatPacks().find((item) => item.id === packId);
    const first = filterGamePackItems(pack?.items ?? [], this.selectedDifficulty())[0];
    if (first) {
      this.applyHotSeatPackPrompt(first);
    }
  }

  applyHotSeatPackPrompt(item: HotSeatPackItem): void {
    this.hasEditedHotSeatPrompt.set(true);
    this.autoSuggestedHotSeatPrompt.set('');
    this.prompt.set(item.prompt);
  }

  selectWordCluePack(packId: string): void {
    this.wordCustomMode.set(false);
    this.selectedWordSuggestion.set(null);
    this.selectedWordCluePackIdOverride.set(packId);
    const pack = this.wordCluePacks().find((item) => item.id === packId);
    const first = filterGamePackItems(pack?.items ?? [], this.selectedDifficulty())[0];
    this.selectedWordPackItemId.set(first?.id ?? null);
  }

  applyWordPackItem(item: WordCluePackItem): void {
    this.wordCustomMode.set(false);
    this.selectedWordSuggestion.set(null);
    this.selectedWordPackItemId.set(item.id);
  }

  selectStoryChainPack(packId: string): void {
    this.selectedStoryChainPackIdOverride.set(packId);
    const pack = this.storyChainPacks().find((item) => item.id === packId);
    const first = filterGamePackItems(pack?.items ?? [], this.selectedDifficulty())[0];
    if (first) {
      this.stem.set(first.stem);
    }
  }

  applyStoryPackItem(item: StoryChainPackItem): void {
    this.stem.set(item.stem);
  }

  selectTwoTruthsPack(packId: string): void {
    this.selectedTwoTruthsPackIdOverride.set(packId);
    const pack = this.twoTruthsPacks().find((item) => item.id === packId);
    const first = filterGamePackItems(pack?.items ?? [], this.selectedDifficulty())[0];
    if (first) {
      this.applyTwoTruthsPackItem(first);
    }
  }

  applyTwoTruthsPackItem(item: TwoTruthsPackItem): void {
    this.statementOne.set(item.statements[0]);
    this.statementTwo.set(item.statements[1]);
    this.statementThree.set(item.statements[2]);
    this.oddIndex.set(item.oddIndex);
    this.oddExplanation.set(item.explanation ?? '');
  }

  selectPollPack(packId: string): void {
    this.selectedPollPackIdOverride.set(packId);
    const pack = this.pollPacks().find((item) => item.id === packId);
    const first = filterGamePackItems(pack?.items ?? [], this.selectedDifficulty())[0];
    if (first) {
      this.applyPollPreset(first);
    }
  }

  editHotSeatPrompt(text: string): void {
    this.hasEditedHotSeatPrompt.set(true);
    this.autoSuggestedHotSeatPrompt.set('');
    this.prompt.set(text);
  }

  applyHotSeatSuggestion(suggestion: EngagementSuggestion): void {
    this.hasEditedHotSeatPrompt.set(true);
    this.autoSuggestedHotSeatPrompt.set('');
    this.prompt.set(suggestion.text);
  }

  clearHotSeatPrompt(): void {
    this.hasEditedHotSeatPrompt.set(true);
    this.autoSuggestedHotSeatPrompt.set('');
    this.prompt.set('');
  }

  shuffleHotSeatPrompt(): void {
    this.hasEditedHotSeatPrompt.set(true);
    this.autoSuggestedHotSeatPrompt.set('');
    if (this.gameSource() === 'packs') {
      const items = this.hotSeatFilteredPackItems();
      const current = items.find((item) => item.prompt === this.prompt()) ?? null;
      const next = this.pickUnseenItem(
        this.shuffleContextKey('hot-seat', 'packs', this.selectedHotSeatPackId()),
        items,
        (item) => item.prompt,
        (item) => item.difficulty,
        current,
      );
      if (next) {
        this.applyHotSeatPackPrompt(next);
        this.announceShuffle('New Hot Seat prompt', next.prompt);
      }
      return;
    }

    const suggestions = filterItemsByDifficulty(
      this.hotSeatSuggestions(),
      this.selectedDifficulty(),
    );
    const current = suggestions.find((item) => item.text === this.prompt()) ?? null;
    const next = this.pickUnseenItem(
      this.shuffleContextKey('hot-seat', 'suggestions'),
      suggestions,
      (item) => item.text,
      (item) =>
        this.selectedCategoryId() === 'all'
          ? (item.categoryId ?? item.categoryLabel ?? item.difficulty ?? 'mixed')
          : (item.difficulty ?? 'mixed'),
      current,
    );
    if (next) {
      this.applyHotSeatSuggestion(next);
      this.announceShuffle('New Hot Seat prompt', next.text);
    }
  }

  applyStorySuggestion(suggestion: EngagementSuggestion): void {
    this.stem.set(suggestion.text);
  }

  applyQuizSuggestion(suggestion: EngagementSuggestion): void {
    this.quizCustomMode.set(false);
    this.selectedQuizSuggestion.set(suggestion);
  }

  flagIconClass(assetId: string | null | undefined): string | null {
    return quizFlagIconClass(assetId);
  }

  detectTextDirection(value: string | null | undefined): 'ltr' | 'rtl' {
    return textDirection(value);
  }

  isQuizGroupExpanded(groupId: string, isFirst: boolean): boolean {
    const override = this.quizGroupOverrides().get(groupId);
    return override !== undefined ? override : isFirst;
  }

  toggleQuizGroup(groupId: string, isFirst: boolean): void {
    const nextState = !this.isQuizGroupExpanded(groupId, isFirst);
    this.quizGroupOverrides.update((prev) => {
      const next = new Map(prev);
      next.set(groupId, nextState);
      return next;
    });
  }

  supportsTriviaPool(categoryId: EngagementCategoryId): boolean {
    return supportsTriviaCategory(categoryId);
  }

  reloadTriviaCategory(categoryId: EngagementCategoryId): void {
    if (!supportsTriviaCategory(categoryId) || this.contentLoading()) return;
    this.data.onLoadContent({ categoryId, mode: 'QUIZ_ROUND', refresh: true });
  }

  shuffleQuizDeck(): void {
    const list = this.quizSuggestions();
    const current = this.activeQuizSuggestion();
    const next = this.pickUnseenItem(
      this.shuffleContextKey('quiz-browse', 'browse'),
      list,
      (item) => item.text,
      (item) =>
        this.selectedCategoryId() === 'all'
          ? (item.categoryId ?? item.categoryLabel ?? item.difficulty ?? 'mixed')
          : (item.difficulty ?? 'mixed'),
      current,
    );
    if (next) {
      this.selectedQuizSuggestion.set(next);
      this.announceShuffle('New quiz question', next.text);
    }
  }

  shuffleQuizPackQueue(): void {
    const pack = this.selectedQuizPack();
    if (!pack || !this.canShuffleQuizPack()) return;
    const items = this.quizPackRotationStorage.preview(
      this.currentUserId() ?? '',
      pack,
      this.quizChainCount(),
      this.selectedDifficulty(),
      [...this.quizPackPreviewIds()],
    );
    if (items.length !== this.quizChainCount()) return;
    this.randomizedQuizPackItems.set(items);
    this.quizPackPreviewIds.update(
      (previousIds) => new Set([...previousIds, ...items.map(({ id }) => id)]),
    );
    this.announceShuffle('New quiz set', items[0]?.prompt);
  }

  shuffleWordClue(): void {
    if (this.wordCustomMode()) return;
    if (this.gameSource() === 'packs') {
      const items = this.wordPackFilteredItems();
      const next = this.pickUnseenItem(
        this.shuffleContextKey('word-clue', 'packs', this.selectedWordCluePackId()),
        items,
        (item) => item.clue,
        (item) => item.difficulty,
        this.selectedWordPackItem(),
      );
      if (next) {
        this.applyWordPackItem(next);
        this.announceShuffle('New word clue', next.clue);
      }
      return;
    }

    const items = this.wordSuggestionsFiltered();
    const current =
      items.find((item) => item.id === this.selectedWordSuggestion()?.id) ?? items[0] ?? null;
    const next = this.pickUnseenItem(
      this.shuffleContextKey('word-clue', 'suggestions'),
      items,
      (item) => item.text,
      (item) =>
        this.selectedCategoryId() === 'all'
          ? (item.categoryId ?? item.categoryLabel ?? item.difficulty ?? 'mixed')
          : (item.difficulty ?? 'mixed'),
      current,
    );
    if (next) {
      this.applyWordSuggestion(next);
      this.announceShuffle('New word clue', next.text);
    }
  }

  shuffleStoryOpening(): void {
    if (this.gameSource() === 'packs') {
      const items = this.storyFilteredPackItems();
      const current = items.find((item) => item.stem === this.stem()) ?? null;
      const next = this.pickUnseenItem(
        this.shuffleContextKey('story-chain', 'packs', this.selectedStoryChainPackId()),
        items,
        (item) => item.stem,
        (item) => item.difficulty,
        current,
      );
      if (next) {
        this.applyStoryPackItem(next);
        this.announceShuffle('New story opening', next.stem);
      }
      return;
    }

    const items = this.storySuggestionsFiltered();
    const current = items.find((item) => item.text === this.stem()) ?? null;
    const next = this.pickUnseenItem(
      this.shuffleContextKey('story-chain', 'suggestions'),
      items,
      (item) => item.text,
      (item) =>
        this.selectedCategoryId() === 'all'
          ? (item.categoryId ?? item.categoryLabel ?? item.difficulty ?? 'mixed')
          : (item.difficulty ?? 'mixed'),
      current,
    );
    if (next) {
      this.applyStorySuggestion(next);
      this.announceShuffle('New story opening', next.text);
    }
  }

  shuffleTwoTruthsStarter(): void {
    const packItems = filterGamePackItems(
      this.selectedTwoTruthsPack()?.items ?? [],
      this.selectedDifficulty(),
    );
    if (packItems.length > 0) {
      const currentKey = twoTruthsShuffleKey([
        this.statementOne(),
        this.statementTwo(),
        this.statementThree(),
      ] as const);
      const current =
        packItems.find((item) => twoTruthsShuffleKey(item.statements) === currentKey) ?? null;
      const next = this.pickUnseenItem(
        this.shuffleContextKey('two-truths', 'packs', this.selectedTwoTruthsPackId()),
        packItems,
        (item) => twoTruthsShuffleKey(item.statements),
        (item) => item.difficulty,
        current,
      );
      if (next) {
        this.applyTwoTruthsPackItem(next);
        this.announceShuffle('New two truths set', next.statements[0]);
      }
      return;
    }

    const templates = filterItemsByDifficulty(
      this.smart().twoTruthsTemplates,
      this.selectedDifficulty(),
    );
    const currentKey = twoTruthsShuffleKey([
      this.statementOne(),
      this.statementTwo(),
      this.statementThree(),
    ] as const);
    const current =
      templates.find((item) => twoTruthsShuffleKey(item.statements) === currentKey) ?? null;
    const next = this.pickUnseenItem(
      this.shuffleContextKey('two-truths', 'smart'),
      templates,
      (item) => twoTruthsShuffleKey(item.statements),
      (item) => item.category ?? item.difficulty ?? 'mixed',
      current,
    );
    if (next) {
      this.applyTruthTemplate(next);
      this.announceShuffle('New two truths set', next.statements[0]);
    }
  }

  editQuizSuggestion(suggestion: EngagementSuggestion): void {
    const options = suggestion.options ?? [];
    this.customQuizQuestion.set(suggestion.text);
    this.customQuizOptions.set(options.slice(0, 4));
    const idx = suggestion.answerIndex ?? 0;
    this.customQuizAnswerIndex.set((idx >= 0 && idx <= 3 ? idx : 0) as 0 | 1 | 2 | 3);
    this.quizCustomMode.set(true);
  }

  updateCustomQuizOption(index: number, value: string): void {
    this.customQuizOptions.update((options) =>
      options.map((option, optionIndex) => (optionIndex === index ? value : option)),
    );
  }

  addCustomQuizOption(): void {
    this.customQuizOptions.update((options) => (options.length < 4 ? [...options, ''] : options));
  }

  removeCustomQuizOption(): void {
    this.customQuizOptions.update((options) =>
      options.length > 2 ? options.slice(0, -1) : options,
    );
    if (this.customQuizAnswerIndex() >= this.customQuizOptions().length) {
      this.customQuizAnswerIndex.set(0);
    }
  }

  shuffleCustomQuizOptions(): void {
    const shuffled = shuffleQuizOptions(this.customQuizOptions(), this.customQuizAnswerIndex());
    this.customQuizOptions.set(shuffled.options);
    this.customQuizAnswerIndex.set(
      (shuffled.answerIndex >= 0 && shuffled.answerIndex <= 3 ? shuffled.answerIndex : 0) as
        0 | 1 | 2 | 3,
    );
  }

  quizDifficultyLabel(difficulty: EngagementSuggestion['difficulty']): string | null {
    switch (difficulty) {
      case 'easy':
        return 'Easy';
      case 'medium':
        return 'Medium';
      case 'hard':
        return 'Hard';
      default:
        return null;
    }
  }

  enableCustomQuiz(): void {
    this.quizCustomMode.set(true);
  }

  applyWordSuggestion(suggestion: EngagementSuggestion): void {
    this.wordCustomMode.set(false);
    this.selectedWordPackItemId.set(null);
    this.selectedWordSuggestion.set(suggestion);
  }

  enableCustomWord(): void {
    this.wordCustomMode.set(true);
  }

  clearStoryStem(): void {
    this.stem.set('');
  }

  formatDifficultyBadge(difficulty: DifficultyFilter | null | undefined): string {
    return difficultyLabel(difficulty);
  }

  private filterByPreferredTopics(
    suggestions: readonly EngagementSuggestion[],
  ): readonly EngagementSuggestion[] {
    if (this.selectedCategoryId() !== 'all' || this.topicSearchDraft().trim()) return suggestions;
    const engagement = this.preferences.preferences()?.engagement;
    if (!engagement?.personalizationEnabled || engagement.preferredCategories.length === 0) {
      return suggestions;
    }
    const preferred = new Set(engagement.preferredCategories);
    const matches = suggestions.filter(
      (suggestion) =>
        suggestion.categoryId !== undefined &&
        suggestion.categoryId !== 'all' &&
        preferred.has(suggestion.categoryId),
    );
    return matches.length > 0 ? matches : suggestions;
  }

  private pickUnseenItem<T>(
    historyKey: string,
    items: readonly T[],
    keyOf: (item: T) => string,
    groupOf: (item: T) => string,
    current: T | null,
  ): T | null {
    const selection = pickRandomUnseen({
      items,
      keyOf,
      groupOf,
      currentKey: current ? keyOf(current) : null,
      history: this.shuffleHistory.get(historyKey) ?? { itemKeys: [], groupKeys: [] },
    });
    this.shuffleHistory.delete(historyKey);
    this.shuffleHistory.set(historyKey, selection.history);
    while (this.shuffleHistory.size > 32) {
      const oldestContext = this.shuffleHistory.keys().next().value;
      if (oldestContext === undefined) break;
      this.shuffleHistory.delete(oldestContext);
    }
    return selection.item;
  }

  private shuffleContextKey(
    game: string,
    source: 'packs' | 'suggestions' | 'browse' | 'smart',
    packId: string | null = null,
  ): string {
    const sharedContext = [game, source, this.selectedDifficulty()];
    const sourceContext =
      source === 'packs'
        ? [this.quizPackLanguageCode(), packId ?? '']
        : source === 'smart'
          ? [this.practiseLang(), normalizeShuffleKey(this.roomTopic())]
          : [this.selectedCategoryId(), normalizeShuffleKey(this.topicSearchDraft())];
    return [...sharedContext, ...sourceContext].map(encodeURIComponent).join('|');
  }

  private announceShuffle(label: string, detail?: string | null): void {
    this.shuffleAnnouncement.set(`${label}${detail ? `: ${detail.trim().slice(0, 180)}` : ''}`);
  }

  private resetQuizPackPreview(): void {
    this.randomizedQuizPackItems.set(null);
    this.quizPackPreviewIds.set(new Set());
    this.shuffleAnnouncement.set('');
  }

  clearTruths(): void {
    this.statementOne.set('');
    this.statementTwo.set('');
    this.statementThree.set('');
    this.oddExplanation.set('');
  }

  applyTruthTemplate(template: SmartTruthsTemplate): void {
    this.statementOne.set(template.statements[0]);
    this.statementTwo.set(template.statements[1]);
    this.statementThree.set(template.statements[2]);
    this.oddIndex.set(template.oddIndex);
    this.oddExplanation.set(template.explanation ?? '');
  }

  applyPollPreset(preset: SmartPollPreset): void {
    this.pollQuestion.set(preset.question);
    this.pollOptionA.set(preset.optionA);
    this.pollOptionB.set(preset.optionB);
  }

  shufflePollPreset(): void {
    const packItems = filterGamePackItems(
      this.selectedPollPack()?.items ?? [],
      this.selectedDifficulty(),
    );
    if (packItems.length > 0) {
      const currentKey = pollShuffleKey({
        question: this.pollQuestion(),
        optionA: this.pollOptionA(),
        optionB: this.pollOptionB(),
      });
      const current = packItems.find((item) => pollShuffleKey(item) === currentKey) ?? null;
      const next = this.pickUnseenItem(
        this.shuffleContextKey('poll', 'packs', this.selectedPollPackId()),
        packItems,
        pollShuffleKey,
        (item) => item.difficulty,
        current,
      );
      if (next) {
        this.applyPollPreset(next);
        this.announceShuffle('New poll', next.question);
      }
      return;
    }

    const presets = filterItemsByDifficulty(this.smart().pollPresets, this.selectedDifficulty());
    const currentKey = pollShuffleKey({
      question: this.pollQuestion(),
      optionA: this.pollOptionA(),
      optionB: this.pollOptionB(),
    });
    const current = presets.find((item) => pollShuffleKey(item) === currentKey) ?? null;
    const next = this.pickUnseenItem(
      this.shuffleContextKey('poll', 'smart'),
      presets,
      pollShuffleKey,
      (item) => item.difficulty ?? 'mixed',
      current,
    );
    if (next) {
      this.applyPollPreset(next);
      this.announceShuffle('New poll', next.question);
    }
  }

  onMicroMicToggle(enabled: boolean): void {
    this.microMicEnabled.set(enabled);
    this.data.onToggleMicroMic(enabled);
  }

  speakerRemainingLabel(speaker: RoomSpeaker): string | null {
    if (speaker.softExpiresAt == null) return null;
    const secs = Math.max(
      0,
      Math.ceil((speaker.softExpiresAt - (this.now() + this.serverOffset())) / 1000),
    );
    if (secs <= 0) return 'Wrap up';
    if (secs < 60) return `${secs}s left`;
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${mins}:${rem.toString().padStart(2, '0')} left`;
  }

  isListenerInvited(listener: RoomListener): boolean {
    return (
      this.optimisticInvitedIds().has(listener.id) ||
      listener.stageRequest.kind === 'invited' ||
      listener.stageRequest.kind === 'handRaisedAndInvited'
    );
  }

  listenerStatusLabel(listener: RoomListener): string | null {
    if (
      listener.stageRequest.kind === 'handRaised' ||
      listener.stageRequest.kind === 'handRaisedAndInvited'
    ) {
      return 'Hand raised';
    }
    if (this.isListenerInvited(listener)) return 'Invited';
    if (listener.id === this.data.preselectedListenerId) return 'Selected';
    return null;
  }

  launchWarmup(confirmedReplacement = false): void {
    if (!this.canLaunchWarmup()) return;

    const explanation = this.oddExplanation().trim();
    const pendingId = this.data.pendingSubmitActivityId;
    if (this.isSubmittingPendingTruths() && pendingId) {
      this.data.onSubmitStatements({
        activityId: pendingId,
        statements: [this.statementOne(), this.statementTwo(), this.statementThree()].map((s) =>
          s.trim(),
        ),
        oddIndex: this.oddIndex(),
        ...(explanation ? { oddExplanation: explanation } : {}),
      });
      this.dialogRef.close();
      return;
    }

    if (!confirmedReplacement) {
      this.confirmActiveGameReplacement(() => this.launchWarmup(true));
      return;
    }

    if (!this.canModerate() || this.mode() === 'TWO_TRUTHS') {
      this.data.onStartActivity({
        type: 'TWO_TRUTHS',
        statements: [this.statementOne(), this.statementTwo(), this.statementThree()].map((s) =>
          s.trim(),
        ),
        oddIndex: this.oddIndex(),
        ...(explanation ? { oddExplanation: explanation } : {}),
      });
      this.dialogRef.close();
      return;
    }

    if (this.mode() === 'HOT_SEAT') {
      this.data.onStartActivity({
        type: 'HOT_SEAT',
        prompt: this.prompt().trim(),
        ...(this.isHost() ? { durationSeconds: this.durationMinutes() * 60 } : {}),
      });
      this.dialogRef.close();
      return;
    }

    if (this.mode() === 'QUIZ_ROUND') {
      if (this.quizSource() === 'packs') {
        const pack = this.selectedQuizPack();
        const preparedItems = this.randomizedQuizPackItems();
        const items = pack
          ? preparedItems?.length === this.quizChainCount()
            ? this.quizPackRotationStorage.commitSelection(
                this.currentUserId(),
                pack,
                preparedItems,
                this.selectedDifficulty(),
              )
            : this.quizPackRotationStorage.pick(
                this.currentUserId(),
                pack,
                this.quizChainCount(),
                this.selectedDifficulty(),
              )
          : [];
        if (!pack || items.length !== this.quizChainCount() || !this.data.onStartQuizChain) return;
        this.data.onStartQuizChain({
          items,
          categoryLabel: pack.title,
          ...(this.isHost() ? { durationSeconds: this.quizDurationSeconds() } : {}),
        });
        this.dialogRef.close();
        return;
      }

      if (this.quizCustomMode()) {
        this.data.onStartActivity({
          type: 'QUIZ_ROUND',
          prompt: this.customQuizQuestion().trim(),
          options: this.customQuizOptions().map((opt) => opt.trim()),
          answerIndex: this.customQuizAnswerIndex(),
          ...(this.isHost() ? { durationSeconds: this.quizDurationSeconds() } : {}),
        });
        this.dialogRef.close();
        return;
      }

      if (this.quizChainCount() > 1 && this.data.onStartQuizChain) {
        const chainItems = this.queuedQuizItems();
        if (chainItems.length > 1) {
          this.data.onStartQuizChain({
            items: chainItems,
            categoryLabel: this.selectedCategoryLabel(),
            ...(this.isHost() ? { durationSeconds: this.quizDurationSeconds() } : {}),
          });
          this.dialogRef.close();
          return;
        }
      }

      const selectedSuggestion = this.activeQuizSuggestion();
      if (selectedSuggestion?.options && selectedSuggestion.answerIndex !== undefined) {
        this.data.onStartActivity({
          type: 'QUIZ_ROUND',
          prompt: selectedSuggestion.text,
          options: selectedSuggestion.options,
          answerIndex: selectedSuggestion.answerIndex,
          ...(this.isHost() ? { durationSeconds: this.quizDurationSeconds() } : {}),
        });
        this.dialogRef.close();
        return;
      }

      const fallbackQuiz = this.queuedQuizItems()[0];
      if (!fallbackQuiz) return;
      this.data.onStartActivity({
        type: 'QUIZ_ROUND',
        prompt: fallbackQuiz.prompt,
        options: fallbackQuiz.options,
        answerIndex: fallbackQuiz.answerIndex,
        ...(this.isHost() ? { durationSeconds: this.quizDurationSeconds() } : {}),
      });
      this.dialogRef.close();
      return;
    }

    if (this.mode() === 'WORD_CHALLENGE') {
      if (this.gameSource() === 'suggestions' && this.wordCustomMode()) {
        this.data.onStartActivity({
          type: 'WORD_CHALLENGE',
          prompt: this.customWordClue().trim(),
          answerText: this.customWordAnswer().trim(),
          ...(this.isHost() ? { durationSeconds: this.wordDurationSeconds() } : {}),
        });
        this.dialogRef.close();
        return;
      }

      if (this.wordChainCount() > 1 && this.data.onStartWordChain) {
        const wordItems = this.queuedWordItems();
        if (wordItems.length > 1) {
          this.data.onStartWordChain({
            items: wordItems,
            categoryLabel:
              this.gameSource() === 'packs' && this.selectedWordCluePack()
                ? this.selectedWordCluePack()!.title
                : this.selectedCategoryLabel(),
            ...(this.isHost() ? { durationSeconds: this.wordDurationSeconds() } : {}),
          });
          this.dialogRef.close();
          return;
        }
      }

      const selectedSuggestion =
        this.gameSource() === 'suggestions' ? this.selectedWordSuggestion() : null;
      if (selectedSuggestion?.answerText) {
        this.data.onStartActivity({
          type: 'WORD_CHALLENGE',
          prompt: selectedSuggestion.text,
          answerText: selectedSuggestion.answerText,
          ...(this.isHost() ? { durationSeconds: this.wordDurationSeconds() } : {}),
        });
        this.dialogRef.close();
        return;
      }

      const packItem = this.selectedWordPackItem();
      if (this.gameSource() === 'packs' && packItem) {
        this.data.onStartActivity({
          type: 'WORD_CHALLENGE',
          prompt: packItem.clue,
          answerText: packItem.answerText,
          ...(this.isHost() ? { durationSeconds: this.wordDurationSeconds() } : {}),
        });
        this.dialogRef.close();
        return;
      }

      const fallbackRemote =
        this.gameSource() === 'suggestions' ? this.wordSuggestionsFiltered()[0] : null;
      if (fallbackRemote?.answerText) {
        this.data.onStartActivity({
          type: 'WORD_CHALLENGE',
          prompt: fallbackRemote.text,
          answerText: fallbackRemote.answerText,
          ...(this.isHost() ? { durationSeconds: this.wordDurationSeconds() } : {}),
        });
        this.dialogRef.close();
        return;
      }

      if (this.gameSource() !== 'packs' || !packItem) return;
      this.data.onStartActivity({
        type: 'WORD_CHALLENGE',
        prompt: packItem.clue,
        answerText: packItem.answerText,
        ...(this.isHost() ? { durationSeconds: this.wordDurationSeconds() } : {}),
      });
      this.dialogRef.close();
      return;
    }

    this.data.onStartActivity({
      type: 'FINISH_SENTENCE',
      stem: this.stem().trim(),
    });
    this.dialogRef.close();
  }

  launchPoll(): void {
    if (!this.canOpenPoll()) return;
    this.data.onOpenPoll({
      question: this.pollQuestion().trim(),
      optionA: this.pollOptionA().trim(),
      optionB: this.pollOptionB().trim(),
    });
    this.dialogRef.close();
  }

  sendInvite(userId: string): void {
    this.optimisticInvitedIds.update((prev) => new Set(prev).add(userId));
    this.data.onInviteToMic({ userId, note: this.inviteNote().trim() });
  }

  promoteListener(userId: string): void {
    if (this.isStageFull()) return;
    this.data.onPromoteMicroMic(userId);
  }

  extendSpeaker(userId: string): void {
    this.data.onExtendMicroMic(userId);
  }
}
