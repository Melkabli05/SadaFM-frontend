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
  EngagementSuggestion,
  EngagementSuggestionMode,
} from '../../models/engagement-suggestion.model';
import type { SavedQuizDeck } from '../../models/saved-quiz-deck.model';
import {
  buildQuizChainQueue,
  buildWordChainQueue,
  classifyCategoryFromLabel,
  ENGAGEMENT_CATEGORIES,
  filterSuggestionsByCategoryAndQuery,
  getEngagementCategoryOption,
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
  shuffleQuizOptions,
  type SmartPollPreset,
  type SmartTruthsTemplate,
  sortListenersForMicInvite,
} from '../../utils/room-engagement-suggestions';
import {
  buildQuizPackPreview,
  buildStudioActivitySummary,
} from '../../utils/engagement-studio.utils';

import { EngagementIcon } from '../engagement-icon/engagement-icon';
import { ConfirmActionDialog } from '../confirm-action-dialog/confirm-action-dialog';
import {
  EngagementStudioGamePicker,
  STUDIO_GAME_OPTIONS,
} from './studio-sections/engagement-studio-game-picker';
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
    EngagementStudioGamePicker,
    EngagementStudioQuizPacks,
    EngagementStudioMicSection,
    EngagementStudioPollSection,
  ],
  templateUrl: './room-engagement-dialog.html',
  styleUrl: './room-engagement-dialog.scss',
})
export class RoomEngagementDialog implements OnInit {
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

  readonly smart = computed(() =>
    getSmartEngagementSuggestions({
      roomTitle: this.roomTitle(),
      roomTopic: this.roomTopic(),
      practiseLang: this.practiseLang(),
      categoryId: this.selectedCategoryId(),
      speakerCount: this.speakers().length,
      listenerCount: this.listeners().length,
    }),
  );

  readonly categories = ENGAGEMENT_CATEGORIES;
  readonly suggestionResultLimit = ENGAGEMENT_SUGGESTION_RESULT_LIMIT;
  readonly quizChainCounts = QUIZ_CHAIN_COUNT_OPTIONS;
  private readonly quizPackLanguageOverride = signal<QuizPackLanguageCode | null>(null);
  readonly quizPackLanguageCode = computed(
    () =>
      this.quizPackLanguageOverride() ??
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
  private readonly recentHotSeatPrompts: string[] = [];
  private readonly autoSuggestedHotSeatPrompt = signal('');
  private readonly hasEditedHotSeatPrompt = signal(false);
  readonly prompt = signal('');
  readonly stem = signal('');

  // Shared category + search across Trivia & Topic Explorer modes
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
  readonly showTopicSearchBar = computed(
    () =>
      this.canModerate() &&
      this.activeTab() === 'warmup' &&
      this.mode() !== 'TWO_TRUTHS' &&
      !(this.mode() === 'QUIZ_ROUND' && this.quizSource() === 'packs'),
  );

  // Quiz state supports API suggestions, quiz chains, spoiler-safe preview, and custom authoring.
  readonly quizCustomMode = signal(false);
  readonly quizShowAnswers = signal(false);
  readonly quizDeckOffset = signal(0);
  readonly quizGroupOverrides = signal<ReadonlyMap<string, boolean>>(new Map());
  readonly selectedQuizSuggestion = signal<EngagementSuggestion | null>(null);
  readonly customQuizQuestion = signal('');
  readonly customQuizOptions = signal<readonly string[]>(['', '']);
  readonly customQuizAnswerIndex = signal<0 | 1 | 2 | 3>(0);
  readonly quizDurationSeconds = signal(30);

  // Word clue state supports API suggestions and custom authoring.
  readonly wordCustomMode = signal(false);
  readonly selectedWordSuggestion = signal<EngagementSuggestion | null>(null);
  readonly customWordClue = signal('');
  readonly customWordAnswer = signal('');
  readonly wordDurationSeconds = signal(30);

  readonly durationMinutes = signal<number>(
    untracked(() => this.smart().recommendedDurationMinutes),
  );
  readonly statementOne = signal(
    untracked(() => this.smart().twoTruthsTemplates[0]?.statements[0] ?? ''),
  );
  readonly statementTwo = signal(
    untracked(() => this.smart().twoTruthsTemplates[0]?.statements[1] ?? ''),
  );
  readonly statementThree = signal(
    untracked(() => this.smart().twoTruthsTemplates[0]?.statements[2] ?? ''),
  );
  readonly oddIndex = signal<number>(
    untracked(() => this.smart().twoTruthsTemplates[0]?.oddIndex ?? 2),
  );
  readonly oddExplanation = signal(
    untracked(() => this.smart().twoTruthsTemplates[0]?.explanation ?? ''),
  );

  readonly pollQuestion = signal(untracked(() => this.smart().pollPresets[0]?.question ?? ''));
  readonly pollOptionA = signal(untracked(() => this.smart().pollPresets[0]?.optionA ?? ''));
  readonly pollOptionB = signal(untracked(() => this.smart().pollPresets[0]?.optionB ?? ''));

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
      this.contentSuggestions().filter((suggestion) => suggestion.mode === 'HOT_SEAT'),
      this.selectedCategoryId(),
      '',
    ),
  );
  readonly storySuggestions = computed(() =>
    suggestionPreview(
      this.contentSuggestions().filter((suggestion) => suggestion.mode === 'FINISH_SENTENCE'),
      this.selectedCategoryId(),
      '',
    ),
  );
  readonly storyStarterChoices = computed(() =>
    this.visibleSuggestionsForMode('FINISH_SENTENCE').map((suggestion) => suggestion.text),
  );
  readonly quizSuggestions = computed(() => {
    const base = suggestionPreview(
      this.contentSuggestions().filter((suggestion) => suggestion.mode === 'QUIZ_ROUND'),
      this.selectedCategoryId(),
      this.topicSearchDraft(),
      true,
    );
    const offset = base.length > 1 ? this.quizDeckOffset() % base.length : 0;
    if (offset === 0) return base;
    return [...base.slice(offset), ...base.slice(0, offset)];
  });
  readonly showPackSampleAnswers = signal(false);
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
    ),
  );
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
      selectedWordSuggestion: this.selectedWordSuggestion(),
      customWordClue: this.customWordClue(),
      hotSeatPrompt: this.prompt(),
      hotSeatMinutes: this.durationMinutes(),
      storyStem: this.stem(),
      truthStatementsCount: [this.statementOne(), this.statementTwo(), this.statementThree()].filter(
        (s) => s.trim().length > 0,
      ).length,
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
      this.contentSuggestions().filter((suggestion) => suggestion.mode === 'WORD_CHALLENGE'),
      this.selectedCategoryId(),
      '',
    ),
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
      contentSuggestions: this.contentSuggestions(),
      localPresets: this.smart().quizPresets,
      preferredFirst: this.preferredFirstChainItem(),
      count: this.quizChainCount(),
    }),
  );
  readonly exactQuizChainItems = computed(() =>
    buildQuizChainQueue({
      categoryId: this.selectedCategoryId(),
      query: this.topicSearchDraft(),
      contentSuggestions: this.contentSuggestions(),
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
    if (selectedSug) {
      const converted = wordChainItemFromSuggestion(selectedSug);
      if (converted) return converted;
    }
    return null;
  });

  readonly queuedWordItems = computed(() =>
    buildWordChainQueue({
      categoryId: this.selectedCategoryId(),
      query: this.topicSearchDraft(),
      contentSuggestions: this.contentSuggestions(),
      localPresets: [],
      preferredFirst: this.preferredFirstWordItem(),
      count: this.wordChainCount(),
    }),
  );

  private finishLineIndex = 0;
  private pollPresetIndex = 0;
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
        const pack = this.selectedQuizPack();
        return Boolean(
          this.data.onStartQuizChain &&
          this.currentUserId() &&
          pack &&
          pack.items.length >= this.quizChainCount(),
        );
      }
      if (this.quizCustomMode()) return this.hasValidCustomQuiz();
      return this.activeQuizSuggestion() !== null || this.queuedQuizItems().length > 0;
    }
    if (this.mode() === 'WORD_CHALLENGE') {
      if (this.wordCustomMode()) return this.hasValidCustomWord();
      return this.selectedWordSuggestion() !== null || this.wordSuggestions().length > 0;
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
    let seededStory = false;

    effect(() => {
      const hotSeat = this.hotSeatSuggestions();
      const currentPrompt = this.prompt().trim();
      if (
        hotSeat.length > 0 &&
        !this.hasEditedHotSeatPrompt() &&
        (!currentPrompt || currentPrompt === seededHotSeatPrompt)
      ) {
        seededHotSeatPrompt = hotSeat[0]?.text ?? '';
        this.autoSuggestedHotSeatPrompt.set(seededHotSeatPrompt);
        this.prompt.set(seededHotSeatPrompt);
      }

      const stories = this.storySuggestions();
      if (!seededStory && stories.length > 0) {
        seededStory = true;
        if (!this.stem().trim()) this.stem.set(stories[0]?.text ?? '');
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
    if (mode === 'TWO_TRUTHS' || (mode === 'QUIZ_ROUND' && this.quizSource() === 'packs')) return;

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
    this.mode.set(mode);
    this.fetchSuggestionsForControls(false);
  }

  selectQuizSource(source: 'packs' | 'browse'): void {
    this.quizSource.set(source);
    if (source === 'browse') {
      this.fetchSuggestionsForControls(false);
    }
  }

  selectQuizPack(packId: string): void {
    this.selectedQuizPackIdOverride.set(packId);
  }

  selectQuizPackLanguage(languageCode: QuizPackLanguageCode): void {
    const selectedSeriesId = this.selectedQuizPack()?.seriesId;
    const packs = selectQuizPacksForLanguage(PREBUILT_QUIZ_PACKS, languageCode);
    const nextPack = packs.find((pack) => pack.seriesId === selectedSeriesId) ?? packs[0] ?? null;

    this.quizPackLanguageOverride.set(languageCode);
    this.selectedQuizPackIdOverride.set(nextPack?.id ?? null);
  }

  private findLocalizedQuizPackId(seriesId: string | null): string | null {
    if (!seriesId) return null;
    return this.prebuiltQuizPacks().find((pack) => pack.seriesId === seriesId)?.id ?? null;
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
    this.rememberHotSeatPrompt(this.prompt());
    const prompts = this.hotSeatSuggestions();
    const freshPrompts = prompts.filter(
      (suggestion) => !this.recentHotSeatPrompts.includes(suggestion.text),
    );
    const choices = freshPrompts.length > 0 ? freshPrompts : prompts;
    this.prompt.set(choices[Math.floor(Math.random() * choices.length)]?.text ?? '');
  }

  applyFinishLinePreset(text: string): void {
    this.stem.set(text);
  }

  applyStorySuggestion(suggestion: EngagementSuggestion): void {
    this.stem.set(suggestion.text);
  }

  applyQuizSuggestion(suggestion: EngagementSuggestion): void {
    this.quizCustomMode.set(false);
    this.selectedQuizSuggestion.set(suggestion);
  }

  toggleQuizAnswersPreview(): void {
    this.quizShowAnswers.update((shown) => !shown);
  }

  togglePackSampleAnswers(): void {
    this.showPackSampleAnswers.update((shown) => !shown);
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
    this.quizDeckOffset.update((offset) => offset + 1);
    const list = this.quizSuggestions();
    if (list.length > 0) {
      this.selectedQuizSuggestion.set(list[0] ?? null);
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
    this.selectedWordSuggestion.set(suggestion);
  }

  enableCustomWord(): void {
    this.wordCustomMode.set(true);
  }

  clearStoryStem(): void {
    this.stem.set('');
  }

  private suggestionsForMode(mode: EngagementSuggestionMode) {
    return this.contentSuggestions().filter((suggestion) => suggestion.mode === mode);
  }

  private visibleSuggestionsForMode(
    mode: EngagementSuggestionMode,
  ): readonly EngagementSuggestion[] {
    return suggestionPreview(this.suggestionsForMode(mode), this.selectedCategoryId(), '');
  }

  private rememberHotSeatPrompt(prompt: string): void {
    const trimmed = prompt.trim();
    if (!trimmed) return;
    this.recentHotSeatPrompts.push(trimmed);
    if (this.recentHotSeatPrompts.length > 12) {
      this.recentHotSeatPrompts.splice(0, this.recentHotSeatPrompts.length - 12);
    }
  }

  shuffleFinishLineStem(): void {
    const suggestions = this.storySuggestions();
    if (suggestions.length > 0) {
      this.finishLineIndex = (this.finishLineIndex + 1) % suggestions.length;
      const suggestion = suggestions[this.finishLineIndex];
      if (suggestion) this.applyStorySuggestion(suggestion);
    }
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
    const list = this.smart().pollPresets;
    if (list.length === 0) return;
    this.pollPresetIndex = (this.pollPresetIndex + 1) % list.length;
    const preset = list[this.pollPresetIndex];
    if (preset) this.applyPollPreset(preset);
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
        const items = pack
          ? this.quizPackRotationStorage.pick(this.currentUserId(), pack, this.quizChainCount())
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
      if (this.wordCustomMode()) {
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
            categoryLabel: this.selectedCategoryLabel(),
            ...(this.isHost() ? { durationSeconds: this.wordDurationSeconds() } : {}),
          });
          this.dialogRef.close();
          return;
        }
      }

      const selectedSuggestion = this.selectedWordSuggestion();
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

      const fallbackWord = this.wordSuggestions()[0];
      if (!fallbackWord?.answerText) return;
      this.data.onStartActivity({
        type: 'WORD_CHALLENGE',
        prompt: fallbackWord.text,
        answerText: fallbackWord.answerText,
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
