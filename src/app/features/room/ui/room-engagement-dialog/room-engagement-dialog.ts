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
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import type {
  EngagementMode,
  EngagementSnapshot,
  EngagementContentSourceReference,
} from '../../../../shared/models/voice-room.model';
import type { EngagementSuggestionFetchOptions } from '../../data-access/engagement-suggestions-api';
import type { RoomListener, RoomSpeaker } from '../../models/live-room.model';
import {
  sourceReferenceForSuggestion,
  type EngagementSuggestion,
} from '../../models/engagement-suggestion.model';
import {
  buildQuizChainQueue,
  buildWordChainQueue,
  ENGAGEMENT_CATEGORIES,
  filterSuggestionsByCategoryAndQuery,
  getEngagementCategoryOption,
  matchesCategoryAndSearch,
  QUIZ_CHAIN_COUNT_OPTIONS,
  quizChainItemFromPreset,
  quizChainItemFromSuggestion,
  WORD_CHAIN_COUNT_OPTIONS,
  wordChainItemFromPreset,
  wordChainItemFromSuggestion,
  type EngagementCategoryId,
  type QuizChainItem,
  type WordChainItem,
} from '../../utils/engagement-categories';
import {
  formatWordMask,
  getSmartEngagementSuggestions,
  hasDuplicateEntries,
  type SmartPollPreset,
  type SmartQuizPreset,
  type SmartTruthsTemplate,
  type SmartWordCluePreset,
  sortListenersForMicInvite,
} from '../../utils/room-engagement-suggestions';
import { buildHotSeatPrompt } from '../../utils/hot-seat-prompt-builder';

import { EngagementIcon } from '../engagement-icon/engagement-icon';

export type EngagementStudioTab = 'warmup' | 'poll' | 'mic' | 'submit-truths';

export interface StudioGameOption {
  readonly mode: EngagementMode;
  readonly icon: string;
  readonly title: string;
  readonly tagline: string;
}

const STUDIO_GAME_OPTIONS: readonly StudioGameOption[] = [
  {
    mode: 'HOT_SEAT',
    icon: 'local_fire_department',
    title: 'Hot seat',
    tagline: 'One prompt, pass the mic',
  },
  {
    mode: 'TWO_TRUTHS',
    icon: 'psychology',
    title: 'Two truths',
    tagline: '2 true, 1 bluff',
  },
  {
    mode: 'QUIZ_ROUND',
    icon: 'quiz',
    title: 'Quick quiz',
    tagline: 'Trivia & quiz chains',
  },
  {
    mode: 'WORD_CHALLENGE',
    icon: 'lightbulb',
    title: 'Word clue',
    tagline: 'Guess from the clue',
  },
  {
    mode: 'FINISH_SENTENCE',
    icon: 'edit_note',
    title: 'Story chain',
    tagline: 'One line at a time',
  },
];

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
  readonly source?: EngagementContentSourceReference;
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

export interface RoomEngagementDialogData {
  readonly initialTab: EngagementStudioTab;
  readonly canModerate: SignalInput<boolean>;
  readonly isHost: SignalInput<boolean>;
  readonly isStageFull: SignalInput<boolean>;
  readonly remoteSuggestions: Signal<readonly EngagementSuggestion[]>;
  readonly remoteSuggestionsLoading: Signal<boolean>;
  readonly onLoadSuggestions: (options?: EngagementSuggestionFetchOptions) => void;
  readonly roomTitle?: SignalInput<string>;
  readonly roomTopic?: SignalInput<string>;
  readonly practiseLang?: SignalInput<string>;
  readonly snapshot: SignalInput<EngagementSnapshot | null>;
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
    maxWidth: isMobile ? '100vw' : '580px',
    width: isMobile ? '100vw' : '580px',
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
    MatSlideToggleModule,
  ],
  templateUrl: './room-engagement-dialog.html',
  styleUrl: './room-engagement-dialog.scss',
})
export class RoomEngagementDialog implements OnInit {
  private readonly dialogRef = inject(MatDialogRef<RoomEngagementDialog, void>);
  private readonly destroyRef = inject(DestroyRef);
  readonly data = inject<RoomEngagementDialogData>(MAT_DIALOG_DATA);

  readonly canModerate = computed(() => readSignalInput(this.data.canModerate));
  readonly isHost = computed(() => readSignalInput(this.data.isHost));
  readonly isStageFull = computed(() => readSignalInput(this.data.isStageFull));
  readonly roomTitle = computed(() => readSignalInput(this.data.roomTitle ?? ''));
  readonly roomTopic = computed(() => readSignalInput(this.data.roomTopic ?? ''));
  readonly practiseLang = computed(() => readSignalInput(this.data.practiseLang ?? ''));
  readonly snapshot = computed(() => readSignalInput(this.data.snapshot));
  readonly listeners = computed(() => readSignalInput(this.data.listeners));
  readonly speakers = computed(() => readSignalInput(this.data.speakers));

  readonly smart = computed(() =>
    getSmartEngagementSuggestions({
      roomTitle: this.roomTitle(),
      roomTopic: this.roomTopic(),
      practiseLang: this.practiseLang(),
      speakerCount: this.speakers().length,
      listenerCount: this.listeners().length,
    }),
  );

  readonly categories = ENGAGEMENT_CATEGORIES;
  readonly quizChainCounts = QUIZ_CHAIN_COUNT_OPTIONS;
  readonly wordChainCounts = WORD_CHAIN_COUNT_OPTIONS;
  readonly durationChoices = [1, 2, 3, 5] as const;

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
    untracked(() => this.canModerate()) ? 'HOT_SEAT' : 'TWO_TRUTHS',
  );
  private readonly recentHotSeatPrompts: string[] = [];
  readonly prompt = signal(untracked(() => this.createHotSeatPrompt()));
  readonly stem = signal(untracked(() => this.smart().finishSentenceStems[0] ?? ''));

  // Shared category + search across Trivia & Topic Explorer modes
  readonly selectedCategoryId = signal<EngagementCategoryId>('all');
  readonly topicSearchDraft = signal('');
  readonly quizChainCount = signal<number>(1);
  readonly wordChainCount = signal<number>(1);
  readonly selectedCategoryLabel = computed(
    () => getEngagementCategoryOption(this.selectedCategoryId()).label,
  );
  readonly hasActiveTopicFilter = computed(
    () => this.selectedCategoryId() !== 'all' || this.topicSearchDraft().trim().length > 0,
  );
  readonly showTopicSearchBar = computed(
    () => this.canModerate() && this.activeTab() === 'warmup' && this.mode() !== 'TWO_TRUTHS',
  );

  // Quiz state: supports local presets, remote trivia, quiz chains, and custom authoring
  readonly quizCustomMode = signal(false);
  readonly selectedQuizPreset = signal<SmartQuizPreset | null>(
    untracked(() => this.smart().quizPresets[0] ?? null),
  );
  readonly selectedQuizSuggestion = signal<EngagementSuggestion | null>(null);
  readonly customQuizQuestion = signal('');
  readonly customQuizOption1 = signal('');
  readonly customQuizOption2 = signal('');
  readonly customQuizOption3 = signal('');
  readonly customQuizOption4 = signal('');
  readonly customQuizAnswerIndex = signal<0 | 1 | 2 | 3>(0);

  // Word clue state: supports local themed packs, remote topic clues, and custom authoring
  readonly wordCustomMode = signal(false);
  readonly selectedWordPreset = signal<SmartWordCluePreset | null>(
    untracked(() => this.smart().wordCluePresets[0] ?? null),
  );
  readonly selectedWordSuggestion = signal<EngagementSuggestion | null>(null);
  readonly customWordClue = signal('');
  readonly customWordAnswer = signal('');

  readonly durationMinutes = signal<number>(
    untracked(() => this.smart().recommendedDurationMinutes),
  );
  readonly truthsCategory = signal<'all' | 'language' | 'facts'>('all');
  private readonly initialTruthsTemplate = untracked(
    () => this.smart().twoTruthsTemplates[0] ?? null,
  );
  readonly statementOne = signal(this.initialTruthsTemplate?.statements[0] ?? '');
  readonly statementTwo = signal(this.initialTruthsTemplate?.statements[1] ?? '');
  readonly statementThree = signal(this.initialTruthsTemplate?.statements[2] ?? '');
  readonly oddIndex = signal<number>(this.initialTruthsTemplate?.oddIndex ?? 2);
  readonly oddExplanation = signal(this.initialTruthsTemplate?.explanation ?? '');

  readonly pollQuestion = signal(untracked(() => this.smart().pollPresets[0]?.question ?? ''));
  readonly pollOptionA = signal(untracked(() => this.smart().pollPresets[0]?.optionA ?? ''));
  readonly pollOptionB = signal(untracked(() => this.smart().pollPresets[0]?.optionB ?? ''));

  readonly now = signal(Date.now());
  private readonly serverOffset = signal(0);
  private readonly failedAvatarKeys = signal<ReadonlySet<string>>(new Set());
  private readonly optimisticInvitedIds = signal<ReadonlySet<string>>(new Set());
  readonly microMicEnabled = linkedSignal(() => this.snapshot()?.microMicEnabled ?? false);
  readonly inviteNote = signal(
    this.data.preselectedNote || untracked(() => this.smart().inviteNotes[0] || ''),
  );
  readonly listenerQuery = signal('');
  readonly remoteSuggestions = this.data.remoteSuggestions;
  readonly remoteSuggestionsLoading = this.data.remoteSuggestionsLoading;
  readonly selectedHotSeatSuggestion = signal<EngagementSuggestion | null>(null);
  readonly selectedStorySuggestion = signal<EngagementSuggestion | null>(null);

  readonly hotSeatSuggestions = computed(() =>
    filterSuggestionsByCategoryAndQuery(
      this.remoteSuggestions().filter((suggestion) => suggestion.mode === 'HOT_SEAT'),
      this.selectedCategoryId(),
      this.topicSearchDraft(),
    ),
  );
  readonly storySuggestions = computed(() =>
    filterSuggestionsByCategoryAndQuery(
      this.remoteSuggestions().filter((suggestion) => suggestion.mode === 'FINISH_SENTENCE'),
      this.selectedCategoryId(),
      this.topicSearchDraft(),
    ),
  );
  readonly quizSuggestions = computed(() =>
    filterSuggestionsByCategoryAndQuery(
      this.remoteSuggestions().filter((suggestion) => suggestion.mode === 'QUIZ_ROUND'),
      this.selectedCategoryId(),
      this.topicSearchDraft(),
    ),
  );
  readonly wordSuggestions = computed(() =>
    filterSuggestionsByCategoryAndQuery(
      this.remoteSuggestions().filter((suggestion) => suggestion.mode === 'WORD_CHALLENGE'),
      this.selectedCategoryId(),
      this.topicSearchDraft(),
    ),
  );

  readonly filteredQuizPresets = computed(() => {
    const categoryId = this.selectedCategoryId();
    const query = this.topicSearchDraft();
    return this.smart().quizPresets.filter((preset) =>
      matchesCategoryAndSearch(
        {
          text: preset.question,
          options: preset.options,
          categoryLabel: preset.label,
        },
        categoryId,
        query,
      ),
    );
  });

  readonly activeQuizPreset = computed(() => {
    const list = this.filteredQuizPresets();
    const explicit = this.selectedQuizPreset();
    if (explicit && list.some((item) => item.id === explicit.id)) return explicit;
    return list[0] ?? null;
  });

  readonly filteredWordPresets = computed(() => {
    const categoryId = this.selectedCategoryId();
    const query = this.topicSearchDraft();
    return this.smart().wordCluePresets.filter((preset) =>
      matchesCategoryAndSearch(
        {
          text: preset.clue,
          answerText: preset.answerText,
          categoryLabel: preset.category,
        },
        categoryId,
        query,
      ),
    );
  });

  readonly activeWordPreset = computed(() => {
    const list = this.filteredWordPresets();
    const explicit = this.selectedWordPreset();
    if (explicit && list.some((item) => item.id === explicit.id)) return explicit;
    return list[0] ?? null;
  });

  readonly preferredFirstChainItem = computed<QuizChainItem | null>(() => {
    const selectedSug = this.selectedQuizSuggestion();
    if (selectedSug) {
      const converted = quizChainItemFromSuggestion(selectedSug);
      if (converted) return converted;
    }
    const preset = this.activeQuizPreset();
    return preset ? quizChainItemFromPreset(preset) : null;
  });

  readonly queuedQuizItems = computed(() =>
    buildQuizChainQueue({
      categoryId: this.selectedCategoryId(),
      query: this.topicSearchDraft(),
      remoteSuggestions: this.remoteSuggestions(),
      localPresets: this.smart().quizPresets,
      preferredFirst: this.preferredFirstChainItem(),
      count: this.quizChainCount(),
    }),
  );

  readonly preferredFirstWordItem = computed<WordChainItem | null>(() => {
    const selectedSug = this.selectedWordSuggestion();
    if (selectedSug) {
      const converted = wordChainItemFromSuggestion(selectedSug);
      if (converted) return converted;
    }
    const preset = this.activeWordPreset();
    return preset ? wordChainItemFromPreset(preset) : null;
  });

  readonly queuedWordItems = computed(() =>
    buildWordChainQueue({
      categoryId: this.selectedCategoryId(),
      query: this.topicSearchDraft(),
      remoteSuggestions: this.remoteSuggestions(),
      localPresets: this.smart().wordCluePresets,
      preferredFirst: this.preferredFirstWordItem(),
      count: this.wordChainCount(),
    }),
  );

  readonly filteredTruthsTemplates = computed(() => {
    const category = this.truthsCategory();
    const templates = this.smart().twoTruthsTemplates;
    if (category === 'all') return templates;
    return templates.filter((tpl) => tpl.category === category);
  });

  private finishLineIndex = 0;
  private pollPresetIndex = 0;
  private suggestionsRequested = false;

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

  readonly customQuizOptions = computed(() => [
    this.customQuizOption1(),
    this.customQuizOption2(),
    this.customQuizOption3(),
    this.customQuizOption4(),
  ]);

  readonly customQuizHasDuplicate = computed(() => hasDuplicateEntries(this.customQuizOptions()));

  readonly hasValidCustomQuiz = computed(
    () =>
      this.customQuizQuestion().trim().length > 0 &&
      this.customQuizOptions().every((opt) => opt.trim().length > 0) &&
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
      if (this.quizCustomMode()) return this.hasValidCustomQuiz();
      return (
        this.selectedQuizSuggestion() !== null ||
        this.activeQuizPreset() !== null ||
        this.queuedQuizItems().length > 0
      );
    }
    if (this.mode() === 'WORD_CHALLENGE') {
      if (this.wordCustomMode()) return this.hasValidCustomWord();
      return (
        this.selectedWordSuggestion() !== null ||
        this.activeWordPreset() !== null ||
        this.wordSuggestions().length > 0
      );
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
        if (!this.quizCustomMode() && this.quizChainCount() > 1) {
          const total = this.queuedQuizItems().length;
          if (total > 1) return `Start ${total}-quiz chain`;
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

  constructor() {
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
    if (this.activeTab() === 'warmup') this.requestSuggestions();
  }

  private requestSuggestions(): void {
    if (!this.canModerate() || this.suggestionsRequested) return;
    this.suggestionsRequested = true;
    this.fetchSuggestionsForControls(false);
  }

  private fetchSuggestionsForControls(refresh: boolean): void {
    if (!this.canModerate()) return;
    const categoryId = this.selectedCategoryId();
    const typedQuery = this.topicSearchDraft().trim();
    const query = typedQuery || (categoryId === 'all' ? this.roomTopic().trim() : '');
    const quizCount = Math.max(8, this.quizChainCount());
    this.data.onLoadSuggestions({ categoryId, query, quizCount, refresh });
  }

  onCategoryChange(categoryId: EngagementCategoryId): void {
    this.selectedCategoryId.set(categoryId);
    this.selectedQuizSuggestion.set(null);
    this.selectedWordSuggestion.set(null);
    this.fetchSuggestionsForControls(false);
  }

  onQuizChainCountChange(count: number): void {
    this.quizChainCount.set(count);
    if (count > 1) {
      this.quizCustomMode.set(false);
    }
    this.fetchSuggestionsForControls(false);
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
    this.selectedQuizSuggestion.set(null);
    this.selectedWordSuggestion.set(null);
    this.fetchSuggestionsForControls(true);
  }

  clearTopicSearch(): void {
    this.topicSearchDraft.set('');
    this.selectedQuizSuggestion.set(null);
    this.selectedWordSuggestion.set(null);
    this.fetchSuggestionsForControls(false);
  }

  resetTopicFilters(): void {
    this.selectedCategoryId.set('all');
    this.topicSearchDraft.set('');
    this.selectedQuizSuggestion.set(null);
    this.selectedWordSuggestion.set(null);
    this.fetchSuggestionsForControls(false);
  }

  selectTab(tab: EngagementStudioTab): void {
    this.activeTab.set(tab);
    if (tab === 'warmup') this.requestSuggestions();
  }

  selectMode(mode: EngagementMode): void {
    this.mode.set(mode);
  }

  applyHotSeatPreset(text: string): void {
    this.prompt.set(text);
    this.selectedHotSeatSuggestion.set(null);
  }

  editHotSeatPrompt(text: string): void {
    this.prompt.set(text);
    this.selectedHotSeatSuggestion.set(null);
  }

  applyHotSeatSuggestion(suggestion: EngagementSuggestion): void {
    this.prompt.set(suggestion.text);
    this.selectedHotSeatSuggestion.set(suggestion);
  }

  clearHotSeatPrompt(): void {
    this.prompt.set('');
    this.selectedHotSeatSuggestion.set(null);
  }

  shuffleHotSeatPrompt(): void {
    this.rememberHotSeatPrompt(this.prompt());
    this.prompt.set(this.createHotSeatPrompt());
    this.selectedHotSeatSuggestion.set(null);
  }

  applyFinishLinePreset(text: string): void {
    this.stem.set(text);
    this.selectedStorySuggestion.set(null);
  }

  applyStorySuggestion(suggestion: EngagementSuggestion): void {
    this.stem.set(suggestion.text);
    this.selectedStorySuggestion.set(suggestion);
  }

  applyQuizPreset(preset: SmartQuizPreset): void {
    this.quizCustomMode.set(false);
    this.selectedQuizSuggestion.set(null);
    this.selectedQuizPreset.set(preset);
  }

  launchQuizPreset(preset: SmartQuizPreset): void {
    this.applyQuizPreset(preset);
    this.launchWarmup();
  }

  applyQuizSuggestion(suggestion: EngagementSuggestion): void {
    this.quizCustomMode.set(false);
    this.selectedQuizPreset.set(null);
    this.selectedQuizSuggestion.set(suggestion);
  }

  launchQuizSuggestion(suggestion: EngagementSuggestion): void {
    this.applyQuizSuggestion(suggestion);
    this.launchWarmup();
  }

  enableCustomQuiz(): void {
    this.quizCustomMode.set(true);
  }

  applyWordPreset(preset: SmartWordCluePreset): void {
    this.wordCustomMode.set(false);
    this.selectedWordSuggestion.set(null);
    this.selectedWordPreset.set(preset);
  }

  launchWordPreset(preset: SmartWordCluePreset): void {
    this.applyWordPreset(preset);
    this.launchWarmup();
  }

  applyWordSuggestion(suggestion: EngagementSuggestion): void {
    this.wordCustomMode.set(false);
    this.selectedWordPreset.set(null);
    this.selectedWordSuggestion.set(suggestion);
  }

  launchWordSuggestion(suggestion: EngagementSuggestion): void {
    this.applyWordSuggestion(suggestion);
    this.launchWarmup();
  }

  enableCustomWord(): void {
    this.wordCustomMode.set(true);
  }

  wordMaskHint(answerText: string): string {
    const clean = answerText.trim();
    if (!clean) return '';
    const letterCount = clean.replace(/\s+/g, '').length;
    return `${formatWordMask(clean)} · ${letterCount} letters`;
  }

  clearStoryStem(): void {
    this.stem.set('');
    this.selectedStorySuggestion.set(null);
  }

  private createHotSeatPrompt(): string {
    return buildHotSeatPrompt(
      {
        roomTitle: this.roomTitle(),
        roomTopic: this.roomTopic(),
        practiseLang: this.practiseLang(),
      },
      this.recentHotSeatPrompts,
    );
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
    const remote = this.storySuggestions();
    if (remote.length > 0) {
      this.finishLineIndex = (this.finishLineIndex + 1) % remote.length;
      const suggestion = remote[this.finishLineIndex];
      if (suggestion) this.applyStorySuggestion(suggestion);
      return;
    }
    const list = this.smart().finishSentenceStems;
    if (list.length === 0) return;
    this.finishLineIndex = (this.finishLineIndex + 1) % list.length;
    this.stem.set(list[this.finishLineIndex] ?? '');
  }

  applyTruthsTemplate(template: SmartTruthsTemplate): void {
    this.statementOne.set(template.statements[0]);
    this.statementTwo.set(template.statements[1]);
    this.statementThree.set(template.statements[2]);
    this.oddIndex.set(template.oddIndex);
    this.oddExplanation.set(template.explanation ?? '');
  }

  clearTruths(): void {
    this.statementOne.set('');
    this.statementTwo.set('');
    this.statementThree.set('');
    this.oddExplanation.set('');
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

  applyInviteNotePreset(note: string): void {
    this.inviteNote.set(note);
  }

  onMicroMicToggle(enabled: boolean): void {
    this.microMicEnabled.set(enabled);
    this.data.onToggleMicroMic(enabled);
  }

  avatarSrc(person: { readonly id: string; readonly avatarUrl?: string | null }): string | null {
    const url = person.avatarUrl?.trim();
    if (!url) return null;
    return this.failedAvatarKeys().has(`${person.id}:${url}`) ? null : url;
  }

  markAvatarFailed(personId: string, url: string): void {
    const key = `${personId}:${url}`;
    if (this.failedAvatarKeys().has(key)) return;
    this.failedAvatarKeys.update((prev) => new Set(prev).add(key));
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

  launchWarmup(): void {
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
      const selectedSuggestion = this.selectedHotSeatSuggestion();
      this.data.onStartActivity({
        type: 'HOT_SEAT',
        prompt: this.prompt().trim(),
        ...(this.isHost() ? { durationSeconds: this.durationMinutes() * 60 } : {}),
        ...(selectedSuggestion ? { source: sourceReferenceForSuggestion(selectedSuggestion) } : {}),
      });
      this.dialogRef.close();
      return;
    }

    if (this.mode() === 'QUIZ_ROUND') {
      if (this.quizCustomMode()) {
        this.data.onStartActivity({
          type: 'QUIZ_ROUND',
          prompt: this.customQuizQuestion().trim(),
          options: this.customQuizOptions().map((opt) => opt.trim()),
          answerIndex: this.customQuizAnswerIndex(),
          ...(this.isHost() ? { durationSeconds: this.durationMinutes() * 60 } : {}),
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
            ...(this.isHost() ? { durationSeconds: this.durationMinutes() * 60 } : {}),
          });
          this.dialogRef.close();
          return;
        }
      }

      const selectedSuggestion = this.selectedQuizSuggestion();
      if (selectedSuggestion?.options && selectedSuggestion.answerIndex !== undefined) {
        this.data.onStartActivity({
          type: 'QUIZ_ROUND',
          prompt: selectedSuggestion.text,
          options: selectedSuggestion.options,
          answerIndex: selectedSuggestion.answerIndex,
          ...(this.isHost() ? { durationSeconds: this.durationMinutes() * 60 } : {}),
          source: sourceReferenceForSuggestion(selectedSuggestion),
        });
        this.dialogRef.close();
        return;
      }

      const preset = this.activeQuizPreset();
      if (preset) {
        this.data.onStartActivity({
          type: 'QUIZ_ROUND',
          prompt: preset.question,
          options: preset.options,
          answerIndex: preset.answerIndex,
          ...(this.isHost() ? { durationSeconds: this.durationMinutes() * 60 } : {}),
        });
        this.dialogRef.close();
        return;
      }

      const fallbackQuiz = this.quizSuggestions()[0];
      if (!fallbackQuiz?.options || fallbackQuiz.answerIndex === undefined) return;
      this.data.onStartActivity({
        type: 'QUIZ_ROUND',
        prompt: fallbackQuiz.text,
        options: fallbackQuiz.options,
        answerIndex: fallbackQuiz.answerIndex,
        ...(this.isHost() ? { durationSeconds: this.durationMinutes() * 60 } : {}),
        source: sourceReferenceForSuggestion(fallbackQuiz),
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
            ...(this.isHost() ? { durationSeconds: this.durationMinutes() * 60 } : {}),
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
          source: sourceReferenceForSuggestion(selectedSuggestion),
        });
        this.dialogRef.close();
        return;
      }

      const preset = this.activeWordPreset();
      if (preset) {
        this.data.onStartActivity({
          type: 'WORD_CHALLENGE',
          prompt: preset.clue,
          answerText: preset.answerText,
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
        source: sourceReferenceForSuggestion(fallbackWord),
      });
      this.dialogRef.close();
      return;
    }

    const selectedSuggestion = this.selectedStorySuggestion();
    this.data.onStartActivity({
      type: 'FINISH_SENTENCE',
      stem: this.stem().trim(),
      ...(selectedSuggestion ? { source: sourceReferenceForSuggestion(selectedSuggestion) } : {}),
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
