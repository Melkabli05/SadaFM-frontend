import type { BreakpointObserver } from '@angular/cdk/layout';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  Injector,
  inject,
  isSignal,
  linkedSignal,
  OnInit,
  signal,
  untracked,
  type WritableSignal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import type { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import type { EngagementMode } from '../../../../shared/models/voice-room.model';
import { SearchField } from '../../../../shared/ui/search-field/search-field';
import { PreferencesStore } from '../../../../core/preferences/preferences.store';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import { SectionHeader } from '../../../../shared/ui/section-header/section-header';
import { supportsTriviaCategory } from '../../data-access/engagement-trivia-categories';
import {
  normalizeQuizPackLanguage,
  PREBUILT_QUIZ_PACKS,
  QuizPackRotationStorage,
  selectQuizPacksForLanguage,
} from '../../data-access/quiz-packs';
import type { PrebuiltQuizPack, QuizPackLanguageCode } from '../../data-access/quiz-packs';
import { MAX_SAVED_QUIZ_DECKS, QuizDeckStorage } from '../../data-access/quiz-deck-storage';
import type { RoomListener, RoomSpeaker } from '../../models/live-room.model';
import type {
  DifficultyFilter,
  EngagementSuggestion,
} from '../../models/engagement-suggestion.model';
import type { SavedQuizDeck } from '../../models/saved-quiz-deck.model';
import {
  filterGamePackItems,
  HOT_SEAT_PACKS,
  POLL_PACKS,
  selectGamePacks,
  STORY_CHAIN_PACKS,
  TWO_TRUTHS_PACKS,
  twoTruthsIcebreakersForLanguage,
  WORD_CLUE_PACKS,
  wordChainItemsFromGamePack,
  type AnyGamePack,
  type HotSeatPackItem,
  type StoryChainPackItem,
  type TwoTruthsIcebreaker,
  type TwoTruthsPackItem,
  type WordCluePackItem,
} from '../../data-access/game-packs';
import {
  buildQuizChainQueue,
  buildWordChainQueue,
  countByDifficulty,
  filterItemsByDifficulty,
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
import { normalizeQuizAnswerIndex, shuffleQuizOptions } from '../../utils/quiz-options.utils';
import type {
  SmartPollPreset,
  SmartTruthsTemplate,
} from '../../models/room-engagement-suggestions.model';
import { buildQuizPackPreview } from '../../utils/engagement-studio.utils';
import {
  normalizeShuffleKey,
  pickRandomUnseen,
  type ShuffleHistory,
} from '../../utils/engagement-shuffle.utils';
import { createLocalizedGamePackSelection } from '../../utils/localized-game-pack-selection.utils';
import { createEngagementGamePackView } from '../../utils/engagement-game-pack-view.utils';
import { getActiveGameReplacementCopy } from '../../utils/engagement-replacement.utils';
import {
  groupQuizSuggestions,
  pollShuffleKey,
  suggestionPreview,
  suggestQuizPackForRoom,
  twoTruthsShuffleKey,
} from '../../utils/engagement-studio-content.utils';
import type {
  EngagementStudioTab,
  RoomEngagementDialogData,
  SignalInput,
} from './room-engagement-dialog.model';
import { readTextInputValue } from '../../utils/input-event.utils';

import { EngagementIcon } from '../engagement-icon/engagement-icon';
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
import { EngagementStudioCustomQuiz } from './studio-sections/engagement-studio-custom-quiz';
import { EngagementStudioPromptEditor } from './studio-sections/engagement-studio-prompt-editor';
import { EngagementStudioPollSection } from './studio-sections/engagement-studio-poll-section';
import { EngagementStudioTruthsSection } from './studio-sections/engagement-studio-truths-section';

function readSignalInput<T>(value: SignalInput<T>): T {
  return isSignal(value) ? value() : value;
}

export function openEngagementStudio(
  dialog: MatDialog,
  breakpoints: BreakpointObserver,
  data: RoomEngagementDialogData,
): MatDialogRef<RoomEngagementDialog, void> {
  const isMobile = breakpoints.isMatched('(max-width: 47.99rem)');
  return dialog.open<RoomEngagementDialog, RoomEngagementDialogData, void>(RoomEngagementDialog, {
    data,
    autoFocus: '#engagementStudioTitle',
    ariaLabelledBy: 'engagementStudioTitle',
    maxWidth: isMobile ? '100vw' : 'calc(100vw - 32px)',
    width: isMobile ? '100vw' : 'min(720px, calc(100vw - 32px))',
    panelClass: isMobile
      ? ['spd-sheet-panel', 'engagement-studio-panel']
      : 'engagement-studio-panel',
    ...(isMobile ? { position: { bottom: '0px' } } : {}),
  });
}

@Component({
  selector: 'app-room-engagement-dialog',
  imports: [
    EngagementIcon,
    AppButton,
    SearchField,
    SectionHeader,
    MatButtonModule,
    MatButtonToggleModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatSlideToggleModule,
    EngagementStudioDifficultyBar,
    EngagementStudioGamePicker,
    EngagementStudioGamePacks,
    EngagementStudioQuizPacks,
    EngagementStudioMicSection,
    EngagementStudioPollSection,
    EngagementStudioCustomQuiz,
    EngagementStudioPromptEditor,
    EngagementStudioTruthsSection,
  ],
  host: { '[class.studio-quiz-focused]': 'quizFocused()' },
  templateUrl: './room-engagement-dialog.html',
  styleUrl: './room-engagement-dialog.scss',
})
export class RoomEngagementDialog implements OnInit {
  private readonly preferences = inject(PreferencesStore);
  private readonly dialogRef = inject(MatDialogRef<RoomEngagementDialog, void>);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly quizDeckStorage = inject(QuizDeckStorage);
  private readonly quizPackRotationStorage = inject(QuizPackRotationStorage);
  readonly data = inject<RoomEngagementDialogData>(MAT_DIALOG_DATA);

  readonly canModerate = computed(() => readSignalInput(this.data.canModerate));
  private readonly openedAsModerator = untracked(() => this.canModerate());
  readonly moderationLost = computed(() => this.openedAsModerator && !this.canModerate());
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

  readonly topicFilters: readonly {
    readonly id: EngagementCategoryId;
    readonly label: string;
  }[] = [
    { id: 'all', label: 'For this room' },
    { id: 'science', label: 'Science' },
    { id: 'geography', label: 'Travel' },
    { id: 'history', label: 'Culture' },
    { id: 'food', label: 'Food' },
    { id: 'daily_life', label: 'Life' },
    { id: 'work_study', label: 'Work' },
  ];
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
  readonly prebuiltQuizPacks = computed(() =>
    selectQuizPacksForLanguage(PREBUILT_QUIZ_PACKS, this.quizPackLanguageCode()),
  );
  readonly selectedDifficulty = signal<DifficultyFilter>('all');
  readonly groupSuggestionsByDifficulty = groupItemsByDifficulty;
  readonly wordChainCounts = WORD_CHAIN_COUNT_OPTIONS;
  readonly maxSavedQuizDecks = MAX_SAVED_QUIZ_DECKS;
  readonly durationChoices = [1, 2, 3, 5] as const;
  readonly quizDurationChoices = [15, 30, 45, 60] as const;
  readonly pollDurationChoices = [30, 60, 120] as const;
  readonly wordDurationChoices = [15, 30, 45, 60] as const;

  readonly suggestedActivity = computed(() =>
    STUDIO_GAME_OPTIONS.find((activity) => activity.mode === this.smart().recommendedMode)!,
  );
  readonly suggestedActivityDetail = computed(() => {
    const activity = this.suggestedActivity();
    if (activity.mode !== 'QUIZ_ROUND' || this.quizSource() !== 'packs') return activity.tagline;
    const pack = this.selectedQuizPack();
    const available = this.selectedQuizPackPreview()?.filteredQuestionCount ?? 0;
    return pack && available >= this.quizChainCount()
      ? `${this.quizChainCount()} questions · ${pack.title}`
      : activity.tagline;
  });
  readonly hasActivityToReplace = computed(() => {
    const activity = this.snapshot()?.activity;
    return activity ? Boolean(getActiveGameReplacementCopy(activity)) : false;
  });

  readonly activeTab = signal<EngagementStudioTab>(
    this.data.initialTab === 'submit-truths'
      ? 'submit-truths'
      : untracked(() => this.canModerate())
        ? this.data.initialTab
        : 'warmup',
  );
  readonly studioView = signal<'activities' | 'setup' | 'packs' | 'prompts'>(
    untracked(() =>
      this.canModerate() && this.data.initialTab === 'warmup' && !this.data.initialMode
        ? 'activities'
        : 'setup',
    ),
  );
  readonly packBrowserReturnView = signal<'setup' | 'prompts'>('setup');
  readonly mode = signal<EngagementMode>(
    untracked(() => this.canModerate()) ? (this.data.initialMode ?? 'HOT_SEAT') : 'TWO_TRUTHS',
  );
  readonly selectedActivityMode = computed<EngagementMode | 'POLL'>(() =>
    this.activeTab() === 'poll' ? 'POLL' : this.mode(),
  );
  readonly quizSource = signal<'packs' | 'browse'>('packs');
  readonly gameSource = signal<'packs' | 'suggestions'>('packs');
  private readonly shuffleHistory = new Map<string, ShuffleHistory>();
  private readonly autoSuggestedHotSeatPrompt = signal('');
  private readonly hasEditedHotSeatPrompt = signal(false);
  readonly prompt = signal('');
  /** Pack item chosen by id; cleared when the host edits or uses a suggestion. */
  private readonly selectedHotSeatPackItemId = signal<string | null>(null);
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
      mode === 'QUIZ_ROUND' ||
      mode === 'HOT_SEAT' ||
      mode === 'FINISH_SENTENCE' ||
      (mode === 'WORD_CHALLENGE' && !this.wordCustomMode());
    return (
      this.canModerate() &&
      this.studioView() === 'prompts' &&
      this.activeTab() === 'warmup' &&
      isSuggestionMode
    );
  });

  private createPackSelection<TPack extends AnyGamePack>(packs: readonly TPack[]) {
    return createLocalizedGamePackSelection(packs, {
      languageCode: this.quizPackLanguageCode,
      roomTitle: this.roomTitle,
      roomTopic: this.roomTopic,
      practiseLang: this.practiseLang,
    });
  }

  // Ready-made localized packs for all non-quiz engagement games
  private readonly hotSeatPackSelection = this.createPackSelection(HOT_SEAT_PACKS);
  readonly hotSeatPacks = this.hotSeatPackSelection.packs;
  readonly suggestedHotSeatPackId = this.hotSeatPackSelection.suggestedPackId;
  readonly selectedHotSeatPackId = this.hotSeatPackSelection.selectedPackId;
  readonly selectedHotSeatPack = this.hotSeatPackSelection.selectedPack;
  private readonly hotSeatPackView = createEngagementGamePackView(
    this.selectedHotSeatPack,
    this.selectedDifficulty,
  );
  readonly hotSeatFilteredPackItems = this.hotSeatPackView.filteredItems;
  /** Pack item matching the current prompt, for follow-up/vocab guidance. */
  readonly selectedHotSeatPackItem = computed<HotSeatPackItem | null>(() => {
    const pack = this.selectedHotSeatPack();
    if (!pack) return null;
    const itemId = this.selectedHotSeatPackItemId();
    if (itemId) return pack.items.find((item) => item.id === itemId) ?? null;
    // Seeded prompt (not yet edited): match the pack item it came from.
    if (this.hasEditedHotSeatPrompt() || this.gameSource() !== 'packs') return null;
    const current = this.prompt().trim();
    if (!current) return null;
    return pack.items.find((item) => item.prompt === current) ?? null;
  });
  readonly canShuffleHotSeatPrompt = computed(
    () =>
      (this.gameSource() === 'packs'
        ? this.hotSeatFilteredPackItems().length
        : filterItemsByDifficulty(this.hotSeatSuggestions(), this.selectedDifficulty()).length) > 1,
  );

  private readonly wordCluePackSelection = this.createPackSelection(WORD_CLUE_PACKS);
  readonly wordCluePacks = this.wordCluePackSelection.packs;
  readonly suggestedWordCluePackId = this.wordCluePackSelection.suggestedPackId;
  readonly selectedWordCluePackId = this.wordCluePackSelection.selectedPackId;
  readonly selectedWordCluePack = this.wordCluePackSelection.selectedPack;
  private readonly wordCluePackView = createEngagementGamePackView(
    this.selectedWordCluePack,
    this.selectedDifficulty,
  );
  readonly wordPackFilteredItems = this.wordCluePackView.filteredItems;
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

  private readonly storyChainPackSelection = this.createPackSelection(STORY_CHAIN_PACKS);
  readonly storyChainPacks = this.storyChainPackSelection.packs;
  readonly suggestedStoryChainPackId = this.storyChainPackSelection.suggestedPackId;
  readonly selectedStoryChainPackId = this.storyChainPackSelection.selectedPackId;
  readonly selectedStoryChainPack = this.storyChainPackSelection.selectedPack;
  private readonly storyChainPackView = createEngagementGamePackView(
    this.selectedStoryChainPack,
    this.selectedDifficulty,
  );
  readonly storyFilteredPackItems = this.storyChainPackView.filteredItems;
  readonly canShuffleStoryOpening = computed(
    () =>
      (this.gameSource() === 'packs'
        ? this.storyFilteredPackItems().length
        : this.storySuggestionsFiltered().length) > 1,
  );

  private readonly twoTruthsPackSelection = this.createPackSelection(TWO_TRUTHS_PACKS);
  readonly twoTruthsPacks = this.twoTruthsPackSelection.packs;
  readonly suggestedTwoTruthsPackId = this.twoTruthsPackSelection.suggestedPackId;
  readonly selectedTwoTruthsPackId = this.twoTruthsPackSelection.selectedPackId;
  readonly selectedTwoTruthsPack = this.twoTruthsPackSelection.selectedPack;
  private readonly twoTruthsPackView = createEngagementGamePackView(
    this.selectedTwoTruthsPack,
    this.selectedDifficulty,
  );
  readonly canShuffleTwoTruthsStarter = computed(() => {
    const packItems = this.twoTruthsPackView.filteredItems();
    return (
      packItems.length > 1 ||
      (packItems.length === 0 &&
        filterItemsByDifficulty(this.smart().twoTruthsTemplates, this.selectedDifficulty()).length >
          1)
    );
  });

  private readonly pollPackSelection = this.createPackSelection(POLL_PACKS);
  readonly pollPacks = this.pollPackSelection.packs;
  readonly suggestedPollPackId = this.pollPackSelection.suggestedPackId;
  readonly selectedPollPackId = this.pollPackSelection.selectedPackId;
  readonly selectedPollPack = this.pollPackSelection.selectedPack;

  // Quiz state supports API suggestions, quiz chains, spoiler-safe preview, and custom authoring.
  readonly quizCustomMode = signal(false);
  readonly randomizedQuizPackItems = signal<readonly QuizChainItem[] | null>(null);
  private readonly quizPackPreviewIds = signal<ReadonlySet<string>>(new Set());
  readonly shuffleAnnouncement = signal('');
  readonly replacementConfirmation = signal<ReturnType<typeof getActiveGameReplacementCopy>>(null);
  private pendingReplacementAction: (() => void) | null = null;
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
  readonly pollAnonymous = signal(true);
  readonly pollHideResults = signal(false);
  readonly pollDurationSeconds = signal<number | null>(null);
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
  readonly promptBrowserItems = computed(() => {
    switch (this.mode()) {
      case 'QUIZ_ROUND':
        return this.quizSuggestions();
      case 'HOT_SEAT':
        return filterItemsByDifficulty(this.hotSeatSuggestions(), this.selectedDifficulty());
      case 'WORD_CHALLENGE':
        return this.wordSuggestionsFiltered();
      case 'FINISH_SENTENCE':
        return this.storySuggestionsFiltered();
      default:
        return [];
    }
  });
  readonly promptBrowserGroups = computed(() => groupItemsByDifficulty(this.promptBrowserItems()));
  readonly promptBrowserDifficultyCounts = computed(() => {
    const items = (() => {
      switch (this.mode()) {
        case 'QUIZ_ROUND':
          return this.quizSuggestionsBeforeDifficulty();
        case 'HOT_SEAT':
          return this.hotSeatSuggestions();
        case 'WORD_CHALLENGE':
          return this.wordSuggestions();
        case 'FINISH_SENTENCE':
          return this.storySuggestions();
        default:
          return [];
      }
    })();
    return items.some((item) => item.difficulty !== undefined) ? countByDifficulty(items) : null;
  });
  readonly pollBrowserPresets = computed(() =>
    filterItemsByDifficulty(this.smart().pollPresets, this.selectedDifficulty()),
  );
  readonly pollBrowserDifficultyCounts = computed(() => {
    const presets = this.smart().pollPresets;
    return presets.some((preset) => preset.difficulty !== undefined)
      ? countByDifficulty(presets)
      : null;
  });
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
  readonly wordSetupPreviewGroups = computed(() => {
    const answer = this.previewWordSuggestion()?.answerText?.trim();
    if (!answer || typeof Intl.Segmenter !== 'function') return [];
    const segmenter = new Intl.Segmenter(undefined, {
      granularity: 'grapheme',
    });
    return answer.split(/\s+/u).map((word) => Array.from(segmenter.segment(word), () => null));
  });

  showCustomWordSetup(): void {
    this.gameSource.set('suggestions');
    this.enableCustomWord();
  }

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
  private topicSearchTimer: ReturnType<typeof setTimeout> | null = null;

  readonly isSubmittingPendingTruths = computed(
    () => this.activeTab() === 'submit-truths' && Boolean(this.data.pendingSubmitActivityId),
  );

  readonly pollDraftEdited = signal(false);
  readonly truthsDraftEdited = signal(false);
  private readonly storyDraftEdited = signal(false);
  private readonly hotSeatDraftEdited = signal(false);
  readonly contentReplacement = signal<(() => void) | null>(null);

  requestContentReplacement(edited: boolean, action: () => void): void {
    if (this.setupSubmitting() || this.moderationLost()) return;
    if (edited) this.contentReplacement.set(action);
    else action();
  }

  requestShuffleTruths(): void {
    this.requestContentReplacement(this.truthsDraftEdited(), () => this.shuffleTwoTruthsStarter());
  }

  requestClearTruths(): void {
    this.requestContentReplacement(this.truthsDraftEdited(), () => this.clearTruths());
  }

  requestShufflePollPreset(): void {
    this.requestContentReplacement(this.pollDraftEdited(), () => this.shufflePollPreset());
  }

  confirmContentReplacement(): void {
    const action = this.contentReplacement();
    this.contentReplacement.set(null);
    if (!this.setupSubmitting() && !this.moderationLost()) action?.();
  }

  editPollContent(field: 'question' | 'a' | 'b', value: string): void {
    this.pollDraftEdited.set(true);
    (field === 'question'
      ? this.pollQuestion
      : field === 'a'
        ? this.pollOptionA
        : this.pollOptionB
    ).set(value);
  }

  editTruthStatement(index: number, value: string): void {
    this.truthsDraftEdited.set(true);
    [this.statementOne, this.statementTwo, this.statementThree][index]?.set(value);
  }

  editTruthExplanation(value: string): void {
    this.truthsDraftEdited.set(true);
    this.oddExplanation.set(value);
  }

  editTruthLieIndex(index: number): void {
    this.truthsDraftEdited.set(true);
    this.oddIndex.set(index);
  }

  editStoryOpening(value: string): void {
    this.storyDraftEdited.set(true);
    this.stem.set(value);
  }

  readonly setupSubmitting = signal(false);
  readonly setupSubmitError = signal(false);
  readonly quizFocused = computed(
    () =>
      this.activeTab() === 'warmup' &&
      this.mode() === 'QUIZ_ROUND' &&
      this.studioView() !== 'activities',
  );
  readonly quizDifficultyLabel = computed(() => {
    const value = this.selectedDifficulty();
    return value === 'all' ? 'All difficulties' : value.charAt(0).toUpperCase() + value.slice(1);
  });
  readonly shorterQuizCount = computed(() => {
    const available = this.selectedQuizPackPreview()?.filteredQuestionCount ?? 0;
    return this.quizChainCounts
      .filter((count) => count < this.quizChainCount() && count <= available)
      .at(-1);
  });

  readonly promptBrowserTitle = computed(() => {
    if (this.activeTab() === 'poll') return 'Poll ideas';
    switch (this.mode()) {
      case 'HOT_SEAT':
        return 'Speaking prompts';
      case 'FINISH_SENTENCE':
        return 'Story openings';
      case 'WORD_CHALLENGE':
        return 'Browse clues';
      default:
        return 'Find a question';
    }
  });

  readonly dialogTitle = computed(() => {
    const replacement = this.replacementConfirmation();
    if (replacement) return replacement.title;
    if (this.studioView() === 'activities') return 'Games';
    if (this.studioView() === 'prompts') {
      return this.promptBrowserTitle();
    }
    if (this.studioView() === 'packs')
      return this.quizFocused() ? 'Question packs' : 'Choose a pack';
    if (this.isSubmittingPendingTruths() || !this.canModerate()) return 'Two truths & a lie';
    switch (this.activeTab()) {
      case 'poll':
        return 'Poll';
      case 'mic':
        return '30-second mic';
      default:
        return (
          STUDIO_GAME_OPTIONS.find((activity) => activity.mode === this.mode())?.title ??
          'Activity setup'
        );
    }
  });

  readonly showStudioBack = computed(
    () =>
      !this.replacementConfirmation() &&
      !this.contentReplacement() &&
      (this.studioView() === 'packs' ||
        this.studioView() === 'prompts' ||
        (this.canModerate() &&
          this.studioView() === 'setup' &&
          this.activeTab() !== 'submit-truths')),
  );

  readonly studioBackLabel = computed(() =>
    this.studioView() === 'packs' && this.packBrowserReturnView() === 'prompts'
      ? this.activeTab() === 'poll'
        ? 'Back to poll ideas'
        : 'Back to questions'
      : this.studioView() === 'packs' || this.studioView() === 'prompts'
        ? 'Back to setup'
        : 'Back to games',
  );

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
    if (
      this.setupSubmitting() ||
      this.moderationLost() ||
      (this.quizFocused() && !this.canModerate())
    )
      return false;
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
      this.canModerate() &&
      !this.setupSubmitting() &&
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
    const keydown = this.dialogRef.keydownEvents().subscribe((event) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (this.contentReplacement()) {
        event.preventDefault();
        this.contentReplacement.set(null);
      } else if (this.replacementConfirmation()) {
        event.preventDefault();
        this.cancelReplacement();
      } else if (this.studioView() === 'packs' || this.studioView() === 'prompts') {
        event.preventDefault();
        this.backFromCurrentView();
      }
    });
    this.destroyRef.onDestroy(() => keydown.unsubscribe());
    effect(() => {
      this.studioView();
      this.dialogTitle();
      const confirmation = this.contentReplacement();
      afterNextRender(
        () => {
          const target = confirmation ? '#studioDraftReplaceTitle' : '#engagementStudioTitle';
          this.element.nativeElement
            .querySelector<HTMLElement>(target)
            ?.focus({ preventScroll: true });
        },
        { injector: this.injector },
      );
    });
    effect(() => {
      this.dialogRef.disableClose =
        this.studioView() === 'packs' ||
        this.studioView() === 'prompts' ||
        !!this.replacementConfirmation() ||
        !!this.contentReplacement();
    });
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
      if (
        storyStem &&
        !this.storyDraftEdited() &&
        (!this.stem().trim() || this.stem() === seededStoryStem)
      ) {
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
    this.destroyRef.onDestroy(() => {
      clearInterval(timer);
      this.cancelTopicSearch();
    });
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
    const browsingPrompts = this.studioView() === 'prompts';
    if (
      mode === 'TWO_TRUTHS' ||
      (!browsingPrompts &&
        ((mode === 'QUIZ_ROUND' && this.quizSource() === 'packs') ||
          ((mode === 'HOT_SEAT' || mode === 'WORD_CHALLENGE' || mode === 'FINISH_SENTENCE') &&
            this.gameSource() === 'packs')))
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
    this.selectedQuizSuggestion.set(null);
    this.selectedWordSuggestion.set(null);
    this.fetchSuggestionsForControls(false);
  }

  onTopicSearchChange(query: string): void {
    if (!query) {
      this.clearTopicSearch();
      return;
    }
    this.topicSearchDraft.set(query);
    this.selectedQuizSuggestion.set(null);
    this.selectedWordSuggestion.set(null);
    this.scheduleTopicSearch();
  }

  private scheduleTopicSearch(): void {
    this.cancelTopicSearch();
    this.topicSearchTimer = setTimeout(() => {
      this.topicSearchTimer = null;
      this.fetchSuggestionsForControls(true);
    }, 220);
  }

  private cancelTopicSearch(): void {
    if (this.topicSearchTimer === null) return;
    clearTimeout(this.topicSearchTimer);
    this.topicSearchTimer = null;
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
      if (
        !this.isHost() ||
        !this.canModerate() ||
        this.setupSubmitting() ||
        !this.data.onStartQuizChain
      )
        return;
      this.beginSetupSubmit();
      this.data.onStartQuizChain({
        onComplete: this.completeSetupSubmit,
        items: deck.items,
        categoryLabel: deck.categoryLabel,
        durationSeconds: this.quizDurationSeconds(),
      });
    });
  }

  private confirmActiveGameReplacement(onConfirm: () => void): void {
    const active = this.snapshot()?.activity;
    const copy = active ? getActiveGameReplacementCopy(active) : null;
    if (!copy) {
      onConfirm();
      return;
    }

    this.pendingReplacementAction = () => {
      if (this.snapshot()?.activity?.id !== active?.id) {
        this.confirmActiveGameReplacement(onConfirm);
      } else {
        onConfirm();
      }
    };
    this.replacementConfirmation.set(copy);
  }

  cancelReplacement(): void {
    this.pendingReplacementAction = null;
    this.replacementConfirmation.set(null);
  }

  confirmReplacement(): void {
    const action = this.pendingReplacementAction;
    this.cancelReplacement();
    action?.();
  }

  onWordChainCountChange(count: number): void {
    this.wordChainCount.set(count);
    if (count > 1) {
      this.wordCustomMode.set(false);
    }
    this.fetchSuggestionsForControls(false);
  }

  clearTopicSearch(): void {
    this.cancelTopicSearch();
    this.topicSearchDraft.set('');
    this.selectedQuizSuggestion.set(null);
    this.selectedWordSuggestion.set(null);
    this.fetchSuggestionsForControls(false);
  }

  refreshTopicSuggestions(): void {
    this.cancelTopicSearch();
    this.fetchSuggestionsForControls(true);
  }

  resetTopicFilters(): void {
    this.cancelTopicSearch();
    this.selectedCategoryId.set('all');
    this.topicSearchDraft.set('');
    this.selectedQuizSuggestion.set(null);
    this.selectedWordSuggestion.set(null);
    this.fetchSuggestionsForControls(false);
  }

  selectActivity(mode: EngagementMode | 'POLL'): void {
    this.studioView.set('setup');
    if (mode === 'POLL') {
      this.activeTab.set('poll');
      return;
    }
    this.activeTab.set('warmup');
    this.selectMode(mode);
  }

  backToActivities(): void {
    this.activeTab.set('warmup');
    this.studioView.set('activities');
  }

  backFromCurrentView(): void {
    this.contentReplacement.set(null);
    if (this.studioView() === 'packs') {
      this.studioView.set(this.packBrowserReturnView());
      return;
    }
    if (this.studioView() === 'prompts') {
      this.studioView.set('setup');
      return;
    }
    this.backToActivities();
  }

  openPackBrowser(): void {
    this.packBrowserReturnView.set(this.studioView() === 'prompts' ? 'prompts' : 'setup');
    this.studioView.set('packs');
  }

  openPromptBrowser(): void {
    this.studioView.set('prompts');
    if (this.activeTab() === 'poll') return;
    this.fetchSuggestionsForControls(false);
  }

  usePromptSuggestion(suggestion: EngagementSuggestion, confirmed = false): void {
    const edited =
      (suggestion.mode === 'HOT_SEAT' && this.hotSeatDraftEdited()) ||
      (suggestion.mode === 'FINISH_SENTENCE' && this.storyDraftEdited());
    if (!confirmed && edited) {
      this.requestContentReplacement(true, () => this.usePromptSuggestion(suggestion, true));
      return;
    }
    if (suggestion.mode !== 'QUIZ_ROUND') this.gameSource.set('suggestions');
    switch (suggestion.mode) {
      case 'QUIZ_ROUND':
        this.quizSource.set('browse');
        this.applyQuizSuggestion(suggestion);
        break;
      case 'HOT_SEAT':
        this.applyHotSeatSuggestion(suggestion);
        break;
      case 'WORD_CHALLENGE':
        this.applyWordSuggestion(suggestion);
        break;
      case 'FINISH_SENTENCE':
        this.applyStorySuggestion(suggestion);
        break;
      default:
        return;
    }
    this.studioView.set('setup');
  }

  usePollPreset(preset: SmartPollPreset, confirmed = false): void {
    if (!confirmed && this.pollDraftEdited()) {
      this.requestContentReplacement(true, () => this.usePollPreset(preset, true));
      return;
    }
    this.applyPollPreset(preset);
    this.studioView.set('setup');
  }

  writeOwnPrompt(): void {
    if (this.mode() === 'QUIZ_ROUND') {
      this.quizSource.set('browse');
      this.enableCustomQuiz();
    }
    if (this.mode() === 'WORD_CHALLENGE') this.showCustomWordSetup();
    this.studioView.set('setup');
  }

  openMicSettings(): void {
    this.activeTab.set('mic');
    this.studioView.set('setup');
  }

  private returnToSetupAfterPackSelection(): void {
    if (this.studioView() === 'packs') this.studioView.set('setup');
  }

  quickStartSuggestedActivity(): void {
    if (!this.canModerate() || this.hasActivityToReplace()) return;
    this.selectActivity(this.smart().recommendedMode);
    this.launchWarmup();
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

  selectQuizPack(packId: string): void {
    this.quizSource.set('packs');
    this.selectedQuizPackIdOverride.set(packId);
    this.resetQuizPackPreview();
    this.returnToSetupAfterPackSelection();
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
    this.hotSeatPackSelection.setSelectedPackId(nextHotPack?.id ?? null);
    this.wordCluePackSelection.setSelectedPackId(nextWordPack?.id ?? null);
    this.storyChainPackSelection.setSelectedPackId(nextStoryPack?.id ?? null);
    this.twoTruthsPackSelection.setSelectedPackId(nextTruthsPack?.id ?? null);
    this.pollPackSelection.setSelectedPackId(nextPollPack?.id ?? null);

    if (this.activeTab() === 'poll' && nextPollPack) {
      if (this.pollDraftEdited()) return;
      const firstPoll = filterGamePackItems(nextPollPack.items, this.selectedDifficulty())[0];
      if (firstPoll) {
        this.applyPollPreset(firstPoll);
      }
      return;
    }

    switch (this.mode()) {
      case 'HOT_SEAT': {
        if (this.hasEditedHotSeatPrompt()) break;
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
        if (this.storyDraftEdited()) break;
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
        if (this.truthsDraftEdited()) break;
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

  selectHotSeatPack(packId: string, confirmed = false): void {
    if (!confirmed && this.hotSeatDraftEdited()) {
      this.requestContentReplacement(true, () => this.selectHotSeatPack(packId, true));
      return;
    }
    this.gameSource.set('packs');
    this.hotSeatPackSelection.setSelectedPackId(packId);
    const pack = this.hotSeatPacks().find((item) => item.id === packId);
    const first = filterGamePackItems(pack?.items ?? [], this.selectedDifficulty())[0];
    if (first) {
      this.applyHotSeatPackPrompt(first);
    }
    this.returnToSetupAfterPackSelection();
  }

  applyHotSeatPackPrompt(item: HotSeatPackItem): void {
    this.hotSeatDraftEdited.set(false);
    this.selectedHotSeatPackItemId.set(item.id);
    this.hasEditedHotSeatPrompt.set(true);
    this.autoSuggestedHotSeatPrompt.set('');
    this.prompt.set(item.prompt);
  }

  selectWordCluePack(packId: string): void {
    this.gameSource.set('packs');
    this.wordCustomMode.set(false);
    this.selectedWordSuggestion.set(null);
    this.wordCluePackSelection.setSelectedPackId(packId);
    const pack = this.wordCluePacks().find((item) => item.id === packId);
    const first = filterGamePackItems(pack?.items ?? [], this.selectedDifficulty())[0];
    this.selectedWordPackItemId.set(first?.id ?? null);
    this.returnToSetupAfterPackSelection();
  }

  applyWordPackItem(item: WordCluePackItem): void {
    this.wordCustomMode.set(false);
    this.selectedWordSuggestion.set(null);
    this.selectedWordPackItemId.set(item.id);
  }

  selectStoryChainPack(packId: string, confirmed = false): void {
    if (!confirmed && this.storyDraftEdited()) {
      this.requestContentReplacement(true, () => this.selectStoryChainPack(packId, true));
      return;
    }
    this.gameSource.set('packs');
    this.storyChainPackSelection.setSelectedPackId(packId);
    const pack = this.storyChainPacks().find((item) => item.id === packId);
    const first = filterGamePackItems(pack?.items ?? [], this.selectedDifficulty())[0];
    if (first) {
      this.applyStoryPackItem(first);
    }
    this.returnToSetupAfterPackSelection();
  }

  applyStoryPackItem(item: StoryChainPackItem): void {
    this.storyDraftEdited.set(false);
    this.stem.set(item.stem);
  }

  selectTwoTruthsPack(packId: string, confirmed = false): void {
    if (!confirmed && this.truthsDraftEdited()) {
      this.requestContentReplacement(true, () => this.selectTwoTruthsPack(packId, true));
      return;
    }
    this.gameSource.set('packs');
    this.twoTruthsPackSelection.setSelectedPackId(packId);
    const pack = this.twoTruthsPacks().find((item) => item.id === packId);
    const first = filterGamePackItems(pack?.items ?? [], this.selectedDifficulty())[0];
    if (first) {
      this.applyTwoTruthsPackItem(first);
    }
    this.returnToSetupAfterPackSelection();
  }

  applyTwoTruthsPackItem(item: TwoTruthsPackItem): void {
    this.truthsDraftEdited.set(false);
    this.statementOne.set(item.statements[0]);
    this.statementTwo.set(item.statements[1]);
    this.statementThree.set(item.statements[2]);
    this.oddIndex.set(item.oddIndex);
    this.oddExplanation.set(item.explanation ?? '');
  }

  selectPollPack(packId: string, confirmed = false): void {
    if (!confirmed && this.pollDraftEdited()) {
      this.requestContentReplacement(true, () => this.selectPollPack(packId, true));
      return;
    }
    this.pollPackSelection.setSelectedPackId(packId);
    const pack = this.pollPacks().find((item) => item.id === packId);
    const first = filterGamePackItems(pack?.items ?? [], this.selectedDifficulty())[0];
    if (first) {
      this.applyPollPreset(first);
    }
    this.returnToSetupAfterPackSelection();
  }

  editHotSeatPrompt(text: string): void {
    this.hotSeatDraftEdited.set(true);
    this.selectedHotSeatPackItemId.set(null);
    this.hasEditedHotSeatPrompt.set(true);
    this.autoSuggestedHotSeatPrompt.set('');
    this.prompt.set(text);
  }

  onHotSeatPromptInput(event: Event): void {
    const value = readTextInputValue(event);
    if (value !== null) this.editHotSeatPrompt(value);
  }

  onTextInput(event: Event, target: WritableSignal<string>): void {
    const value = readTextInputValue(event);
    if (value !== null) target.set(value);
  }

  applyHotSeatSuggestion(suggestion: EngagementSuggestion): void {
    this.hotSeatDraftEdited.set(false);
    this.selectedHotSeatPackItemId.set(null);
    this.hasEditedHotSeatPrompt.set(true);
    this.autoSuggestedHotSeatPrompt.set('');
    this.prompt.set(suggestion.text);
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
    this.storyDraftEdited.set(false);
    this.stem.set(suggestion.text);
  }

  applyQuizSuggestion(suggestion: EngagementSuggestion): void {
    this.quizCustomMode.set(false);
    this.selectedQuizSuggestion.set(suggestion);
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
    this.customQuizAnswerIndex.set(normalizeQuizAnswerIndex(idx));
    this.quizCustomMode.set(true);
  }

  updateCustomQuizOption(index: number, value: string): void {
    this.customQuizOptions.update((options) =>
      options.map((option, optionIndex) => (optionIndex === index ? value : option)),
    );
  }

  onCustomQuizOptionInput(index: number, event: Event): void {
    const value = readTextInputValue(event);
    if (value !== null) this.updateCustomQuizOption(index, value);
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
    this.customQuizAnswerIndex.set(normalizeQuizAnswerIndex(shuffled.answerIndex));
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
      history: this.shuffleHistory.get(historyKey) ?? {
        itemKeys: [],
        groupKeys: [],
      },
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

  readonly twoTruthsIcebreakers = computed(() =>
    twoTruthsIcebreakersForLanguage(this.quizPackLanguageCode()),
  );

  /** Drop an icebreaker starter into the first empty statement field. */
  applyTwoTruthsIcebreaker(icebreaker: TwoTruthsIcebreaker): void {
    const fields = [this.statementOne, this.statementTwo, this.statementThree];
    const target = fields.find((field) => !field().trim());
    if (!target) {
      this.announceShuffle('Clear a statement before adding an idea');
      return;
    }
    this.truthsDraftEdited.set(true);
    target.set(icebreaker.starter);
    this.announceShuffle('Icebreaker added', icebreaker.prompt);
  }

  clearTruths(): void {
    this.truthsDraftEdited.set(false);
    this.statementOne.set('');
    this.statementTwo.set('');
    this.statementThree.set('');
    this.oddExplanation.set('');
  }

  applyTruthTemplate(template: SmartTruthsTemplate): void {
    this.truthsDraftEdited.set(false);
    this.statementOne.set(template.statements[0]);
    this.statementTwo.set(template.statements[1]);
    this.statementThree.set(template.statements[2]);
    this.oddIndex.set(template.oddIndex);
    this.oddExplanation.set(template.explanation ?? '');
  }

  applyPollPreset(preset: SmartPollPreset): void {
    this.pollDraftEdited.set(false);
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

  private beginSetupSubmit(): void {
    this.setupSubmitting.set(true);
    this.setupSubmitError.set(false);
  }

  private readonly completeSetupSubmit = (confirmed: boolean): void => {
    if (this.destroyRef.destroyed) return;
    this.setupSubmitting.set(false);
    if (confirmed) {
      this.dialogRef.close();
    } else {
      this.setupSubmitError.set(true);
    }
  };

  launchWarmup(confirmedReplacement = false): void {
    if (!this.canLaunchWarmup()) return;

    const explanation = this.oddExplanation().trim();
    const pendingId = this.data.pendingSubmitActivityId;
    if (this.isSubmittingPendingTruths() && pendingId) {
      this.beginSetupSubmit();
      this.data.onSubmitStatements({
        onComplete: this.completeSetupSubmit,
        activityId: pendingId,
        statements: [this.statementOne(), this.statementTwo(), this.statementThree()].map((s) =>
          s.trim(),
        ),
        oddIndex: this.oddIndex(),
        ...(explanation ? { oddExplanation: explanation } : {}),
      });

      return;
    }

    if (!confirmedReplacement) {
      this.confirmActiveGameReplacement(() => this.launchWarmup(true));
      return;
    }

    if (!this.canModerate() || this.mode() === 'TWO_TRUTHS') {
      this.beginSetupSubmit();
      this.data.onStartActivity({
        onComplete: this.completeSetupSubmit,
        type: 'TWO_TRUTHS',
        statements: [this.statementOne(), this.statementTwo(), this.statementThree()].map((s) =>
          s.trim(),
        ),
        oddIndex: this.oddIndex(),
        ...(explanation ? { oddExplanation: explanation } : {}),
      });

      return;
    }

    if (this.mode() === 'HOT_SEAT') {
      const pack = this.selectedHotSeatPack();
      const item = this.selectedHotSeatPackItem();
      this.beginSetupSubmit();
      this.data.onStartActivity({
        onComplete: this.completeSetupSubmit,
        type: 'HOT_SEAT',
        prompt: this.prompt().trim(),
        ...(item
          ? {
              difficulty: item.difficulty,
              ...(pack ? { categoryLabel: pack.categoryLabel, packLabel: pack.title } : {}),
              ...(item.followUps?.length ? { followUps: item.followUps } : {}),
              ...(item.vocabHint ? { vocabHint: item.vocabHint } : {}),
            }
          : {}),
        ...(this.isHost() ? { durationSeconds: this.durationMinutes() * 60 } : {}),
      });

      return;
    }

    if (this.mode() === 'QUIZ_ROUND') {
      if (this.quizSource() === 'packs') {
        const pack = this.selectedQuizPack();
        const preparedItems = this.randomizedQuizPackItems();
        const difficulty = this.selectedDifficulty();
        const userId = this.currentUserId();
        const items = pack
          ? preparedItems?.length === this.quizChainCount()
            ? preparedItems
            : this.quizPackRotationStorage.preview(userId, pack, this.quizChainCount(), difficulty)
          : [];
        if (!pack || items.length !== this.quizChainCount() || !this.data.onStartQuizChain) return;
        this.randomizedQuizPackItems.set(items);
        this.beginSetupSubmit();
        this.data.onStartQuizChain({
          items,
          onComplete: (confirmed) => {
            try {
              if (confirmed) {
                this.quizPackRotationStorage.commitSelection(userId, pack, items, difficulty);
              }
            } finally {
              this.completeSetupSubmit(confirmed);
            }
          },
          categoryLabel: pack.title,
          packId: pack.id,
          ...(this.isHost() ? { durationSeconds: this.quizDurationSeconds() } : {}),
        });
        return;
      }

      if (this.quizCustomMode()) {
        this.beginSetupSubmit();
        this.data.onStartActivity({
          onComplete: this.completeSetupSubmit,
          type: 'QUIZ_ROUND',
          prompt: this.customQuizQuestion().trim(),
          options: this.customQuizOptions().map((opt) => opt.trim()),
          answerIndex: this.customQuizAnswerIndex(),
          ...(this.isHost() ? { durationSeconds: this.quizDurationSeconds() } : {}),
        });
        return;
      }

      if (this.quizChainCount() > 1 && this.data.onStartQuizChain) {
        const chainItems = this.queuedQuizItems();
        if (chainItems.length > 1) {
          this.beginSetupSubmit();
          this.data.onStartQuizChain({
            items: chainItems,
            onComplete: this.completeSetupSubmit,
            categoryLabel: this.selectedCategoryLabel(),
            ...(this.isHost() ? { durationSeconds: this.quizDurationSeconds() } : {}),
          });
          return;
        }
      }

      const selectedSuggestion = this.activeQuizSuggestion();
      if (selectedSuggestion?.options && selectedSuggestion.answerIndex !== undefined) {
        this.beginSetupSubmit();
        this.data.onStartActivity({
          onComplete: this.completeSetupSubmit,
          type: 'QUIZ_ROUND',
          prompt: selectedSuggestion.text,
          options: selectedSuggestion.options,
          answerIndex: selectedSuggestion.answerIndex,
          ...(this.isHost() ? { durationSeconds: this.quizDurationSeconds() } : {}),
        });
        return;
      }

      const fallbackQuiz = this.queuedQuizItems()[0];
      if (!fallbackQuiz) return;
      this.beginSetupSubmit();
      this.data.onStartActivity({
        onComplete: this.completeSetupSubmit,
        type: 'QUIZ_ROUND',
        prompt: fallbackQuiz.prompt,
        options: fallbackQuiz.options,
        answerIndex: fallbackQuiz.answerIndex,
        ...(this.isHost() ? { durationSeconds: this.quizDurationSeconds() } : {}),
      });
      return;
    }

    if (this.mode() === 'WORD_CHALLENGE') {
      if (this.gameSource() === 'suggestions' && this.wordCustomMode()) {
        this.beginSetupSubmit();
        this.data.onStartActivity({
          onComplete: this.completeSetupSubmit,
          type: 'WORD_CHALLENGE',
          prompt: this.customWordClue().trim(),
          answerText: this.customWordAnswer().trim(),
          ...(this.isHost() ? { durationSeconds: this.wordDurationSeconds() } : {}),
        });

        return;
      }

      if (this.wordChainCount() > 1 && this.data.onStartWordChain) {
        const wordItems = this.queuedWordItems();
        if (wordItems.length > 1) {
          const selectedPack = this.gameSource() === 'packs' ? this.selectedWordCluePack() : null;
          this.beginSetupSubmit();
          this.data.onStartWordChain({
            onComplete: this.completeSetupSubmit,
            items: wordItems,
            categoryLabel: selectedPack?.title ?? this.selectedCategoryLabel(),
            ...(this.isHost() ? { durationSeconds: this.wordDurationSeconds() } : {}),
          });

          return;
        }
      }

      const selectedSuggestion =
        this.gameSource() === 'suggestions' ? this.selectedWordSuggestion() : null;
      if (selectedSuggestion?.answerText) {
        this.beginSetupSubmit();
        this.data.onStartActivity({
          onComplete: this.completeSetupSubmit,
          type: 'WORD_CHALLENGE',
          prompt: selectedSuggestion.text,
          answerText: selectedSuggestion.answerText,
          ...(this.isHost() ? { durationSeconds: this.wordDurationSeconds() } : {}),
        });

        return;
      }

      const packItem = this.selectedWordPackItem();
      if (this.gameSource() === 'packs' && packItem) {
        this.beginSetupSubmit();
        this.data.onStartActivity({
          onComplete: this.completeSetupSubmit,
          type: 'WORD_CHALLENGE',
          prompt: packItem.clue,
          answerText: packItem.answerText,
          ...(this.isHost() ? { durationSeconds: this.wordDurationSeconds() } : {}),
        });

        return;
      }

      const fallbackRemote =
        this.gameSource() === 'suggestions' ? this.wordSuggestionsFiltered()[0] : null;
      if (fallbackRemote?.answerText) {
        this.beginSetupSubmit();
        this.data.onStartActivity({
          onComplete: this.completeSetupSubmit,
          type: 'WORD_CHALLENGE',
          prompt: fallbackRemote.text,
          answerText: fallbackRemote.answerText,
          ...(this.isHost() ? { durationSeconds: this.wordDurationSeconds() } : {}),
        });

        return;
      }

      if (this.gameSource() !== 'packs' || !packItem) return;
      this.beginSetupSubmit();
      this.data.onStartActivity({
        onComplete: this.completeSetupSubmit,
        type: 'WORD_CHALLENGE',
        prompt: packItem.clue,
        answerText: packItem.answerText,
        ...(this.isHost() ? { durationSeconds: this.wordDurationSeconds() } : {}),
      });

      return;
    }

    this.beginSetupSubmit();
    this.data.onStartActivity({
      onComplete: this.completeSetupSubmit,
      type: 'FINISH_SENTENCE',
      stem: this.stem().trim(),
    });
  }

  launchPoll(): void {
    if (!this.canOpenPoll()) return;
    this.beginSetupSubmit();
    this.data.onOpenPoll({
      onComplete: this.completeSetupSubmit,
      question: this.pollQuestion().trim(),
      optionA: this.pollOptionA().trim(),
      optionB: this.pollOptionB().trim(),
      anonymous: this.pollAnonymous(),
      hideResultsUntilClose: this.pollHideResults(),
      ...(this.pollDurationSeconds() !== null
        ? { durationSeconds: this.pollDurationSeconds() ?? undefined }
        : {}),
    });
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
