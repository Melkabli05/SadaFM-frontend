import { BreakpointObserver } from '@angular/cdk/layout';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  Injector,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import type {
  EngagementMode,
  EngagementSnapshot,
  PollChoice,
  RoomActivity,
  RoomMicInvite,
  WordChainProgress,
} from '../../../../shared/models/voice-room.model';
import type {
  DiscussionMessage,
  MicroMicIntent,
  RoomListener,
  RoomSpeaker,
} from '../../models/live-room.model';
import type {
  EngagementSuggestion,
  EngagementSuggestionMode,
} from '../../models/engagement-suggestion.model';
import { quizChainItemFromSuggestion } from '../../utils/engagement-categories';
import { getQuizDiscussionPrompt } from '../../utils/quiz-discussion-prompts';
import {
  formatQuizChainSummaryMessage,
  type PersonalGameHudState,
  type QuizRoundOutcome,
  type TwoTruthsOutcome,
} from '../../utils/engagement-gamification.utils';
import {
  applyStoryTwist,
  extractTruthsRevealExplanation,
  getSmartEngagementSuggestions,
  getSmartStoryContinuations,
  pickNextChainSpeaker,
  STORY_TWIST_STARTERS,
} from '../../utils/room-engagement-suggestions';
import {
  buildWordTileGroups,
  sortWordLeaderboard,
  type WordClueSolverEntry,
  type WordLeaderboardEntry,
} from '../../utils/word-clue-game.utils';
import type {
  HotSeatPeekMeta,
  QuizPeekMeta,
  StoryPeekMeta,
  TruthsPeekMeta,
  WordPeekMeta,
} from '../../utils/room-engagement-peek.utils';
import type { EngagementContentFetchOptions } from '../../data-access/engagement-content-catalog';
import {
  type EngagementStudioTab,
  openEngagementStudio,
  type StartActivityRequest,
  type StartQuizChainRequest,
  type StartWordChainRequest,
} from '../room-engagement-dialog/room-engagement-dialog';
import { EngagementIcon } from '../engagement-icon/engagement-icon';
import {
  RoomLeaderboardDialog,
  type RoomLeaderboardPresentation,
  type RoomLeaderboardDialogData,
} from '../room-leaderboard-dialog/room-leaderboard-dialog';
import { RoomEngagementPeek } from '../room-engagement-peek/room-engagement-peek';

const MICRO_MIC_INTENTS: readonly {
  readonly id: MicroMicIntent;
  readonly label: string;
}[] = [
  { id: 'question', label: 'Question' },
  { id: 'pronunciation', label: 'Pronunciation' },
  { id: 'one-liner', label: 'Quick take' },
];

type PendingSuggestionStart =
  | {
      readonly mode: 'QUIZ_ROUND';
      readonly count: number;
      readonly categoryLabel: string;
      readonly durationSeconds?: number;
    }
  | {
      readonly mode: 'HOT_SEAT' | 'FINISH_SENTENCE';
      readonly durationSeconds?: number;
    };

@Component({
  selector: 'app-room-engagement-panel',
  imports: [
    EngagementIcon,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatTooltipModule,
    RoomEngagementPeek,
  ],
  templateUrl: './room-engagement-panel.html',
  styleUrl: './room-engagement-panel.scss',
})
export class RoomEngagementPanel {
  private readonly dialog = inject(MatDialog);
  private readonly breakpoints = inject(BreakpointObserver);
  private readonly injector = inject(Injector);
  private readonly hostElement = inject(ElementRef<HTMLElement>);

  readonly snapshot = input<EngagementSnapshot | null>(null);
  readonly micInvite = input<RoomMicInvite | null>(null);
  readonly listeners = input<readonly RoomListener[]>([]);
  readonly speakers = input<readonly RoomSpeaker[]>([]);
  readonly messages = input<readonly DiscussionMessage[]>([]);
  readonly canSendChat = input(true);
  readonly canModerate = input(false);
  readonly isHost = input(false);
  readonly currentUserId = input('');
  readonly isStageFull = input(false);
  readonly canJoinMicroMic = input(false);
  readonly selfMicroMicIntent = input<MicroMicIntent | null>(null);
  readonly roomTitle = input('');
  readonly contentSuggestions = input<readonly EngagementSuggestion[]>([]);
  readonly contentLoading = input(false);
  readonly roomTopic = input('');
  readonly practiseLang = input('');
  readonly keyboardOpen = input(false);
  readonly chatScrolled = input(false);
  readonly externalPeekHost = input(false);
  readonly quietSparkDelayMs = input(16_000);
  readonly quizAutoRevealMs = input(30_000);
  readonly quizChainAdvanceDelayMs = input(4_000);
  readonly truthsAutoRevealMs = input(22_000);
  readonly pollAutoCloseMs = input(45_000);
  readonly wordHintDelayMs = input(14_000);
  readonly wordAutoRevealAfterSolveMs = input(3_500);
  readonly wordChainAdvanceDelayMs = input(4_500);
  readonly storyTurnAutoAdvanceMs = input(20_000);
  readonly autopilotDefault = input(true);
  readonly quizChainProgress = input<{
    readonly currentNumber: number;
    readonly totalCount: number;
    readonly remainingCount: number;
    readonly categoryLabel: string;
  } | null>(null);
  readonly wordChainProgress = input<WordChainProgress | null>(null);

  readonly startActivity = output<StartActivityRequest>();
  readonly startQuizChain = output<StartQuizChainRequest>();
  readonly advanceQuizChain = output<void>();
  readonly endQuizChain = output<void>();
  readonly startWordChain = output<StartWordChainRequest>();
  readonly advanceWordChain = output<void>();
  readonly endWordChain = output<void>();
  readonly requestContent = output<EngagementContentFetchOptions | undefined>();
  readonly revealActivity = output<string>();
  readonly nextTurn = output<{ readonly activityId: string; readonly speakerUserId?: string }>();
  readonly submitStatements = output<{
    readonly activityId: string;
    readonly statements: readonly string[];
    readonly oddIndex: number;
  }>();
  readonly guess = output<{ readonly activityId: string; readonly choice: number }>();
  readonly clearActivity = output<void>();
  readonly openPoll = output<{
    readonly question: string;
    readonly optionA: string;
    readonly optionB: string;
  }>();
  readonly votePoll = output<{ readonly pollId: string; readonly choice: PollChoice }>();
  readonly closePoll = output<string>();
  readonly toggleMicroMic = output<boolean>();
  readonly joinMicroMic = output<void>();
  readonly microMicIntentChange = output<MicroMicIntent | null>();
  readonly inviteToMic = output<{ readonly userId: string; readonly note: string }>();
  readonly respondToMicInvite = output<{ readonly inviteId: string; readonly accept: boolean }>();
  readonly promoteMicroMic = output<string>();
  readonly extendMicroMic = output<string>();
  readonly leaveStage = output<void>();
  readonly appendStoryLine = output<string>();
  readonly shareOddExplanation = output<{
    readonly activityId: string;
    readonly oddIndex: number;
    readonly note: string;
  }>();
  readonly submitWordGuess = output<string>();
  readonly revealWordHint = output<string>();
  readonly practiceWord = output<string>();
  readonly nominateSpeaker = output<RoomSpeaker>();
  readonly activeTurnChange = output<{
    readonly activeId: string | null;
    readonly nextId: string | null;
  }>();
  readonly cardsCollapsedChange = output<boolean>();
  readonly mobileFocusChange = output<'activity' | 'poll'>();
  readonly pollDismissed = output<string>();

  readonly now = signal(Date.now());
  readonly cardsCollapsed = signal(false);
  readonly sparkDismissed = signal(false);
  readonly sparkIndex = signal(0);
  readonly mobileCardFocus = signal<'activity' | 'poll'>('activity');
  readonly storyDraft = signal('');
  readonly wordGuessDraft = signal('');
  readonly showWordLeaderboard = signal(false);
  readonly showStoryContributors = signal(false);
  readonly liveAnnouncement = signal('');
  readonly autopilotEnabled = signal<boolean | null>(null);
  readonly autopilotActive = computed(() => this.autopilotEnabled() ?? this.autopilotDefault());

  private readonly dismissedPollId = signal<string | null>(null);
  private readonly serverOffset = signal(0);
  private readonly activityServerOffset = signal(0);
  private readonly quizChainReview = signal<{
    readonly activityId: string;
    readonly startedAtServer: number;
  } | null>(null);
  private readonly quietSince = signal<number | null>(null);
  private readonly lastSpeechAt = signal<number | null>(null);
  private readonly autoActedKeys = new Set<string>();
  private readonly stateObservedAt = new Map<string, number>();
  private readonly preRoundMessageIdsByActivity = new Map<string, ReadonlySet<string>>();
  private readonly storedExplanations = signal<ReadonlyMap<string, string>>(new Map());
  private readonly pendingStartExplanation = signal<string | null>(null);
  private readonly pendingRevealActivityId = signal<string | null>(null);
  private readonly pendingSuggestionStart = signal<PendingSuggestionStart | null>(null);
  private lastResultsActivityId: string | null = null;

  readonly microMicIntents = MICRO_MIC_INTENTS;
  readonly storyTwistStarters = STORY_TWIST_STARTERS;
  readonly rawActivity = computed(() => this.snapshot()?.activity ?? null);
  readonly activity = this.rawActivity;
  readonly poll = computed(() => this.snapshot()?.poll ?? null);
  readonly visiblePoll = computed(() => {
    const activePoll = this.poll();
    return activePoll?.status === 'CLOSED' && this.dismissedPollId() === activePoll.id
      ? null
      : activePoll;
  });
  readonly peekSnapshot = this.snapshot;

  private readonly failedAvatarKeys = signal<ReadonlySet<string>>(new Set());

  readonly microMicEnabled = computed(() => this.snapshot()?.microMicEnabled ?? false);
  readonly hasActiveCards = computed(() => Boolean(this.activity() || this.visiblePoll()));
  readonly hasTwoActiveCards = computed(() => Boolean(this.activity() && this.visiblePoll()));
  readonly effectiveCardsCollapsed = computed(
    () => this.cardsCollapsed() || this.keyboardOpen() || this.chatScrolled(),
  );
  readonly effectiveMobileCardFocus = computed<'activity' | 'poll'>(() => {
    if (!this.activity()) return 'poll';
    if (!this.visiblePoll()) return 'activity';
    return this.mobileCardFocus();
  });

  readonly smartSuggestions = computed(() =>
    getSmartEngagementSuggestions({
      roomTitle: this.roomTitle(),
      roomTopic: this.roomTopic(),
      practiseLang: this.practiseLang(),
      speakerCount: this.speakers().length,
      listenerCount: this.listeners().length,
      microMicEnabled: this.microMicEnabled(),
    }),
  );

  readonly activeSmartSpark = computed(() => {
    const smart = this.smartSuggestions();
    const deck = smart.sparkDeck;
    if (deck.length === 0) return smart.smartSpark;
    return deck[this.sparkIndex() % deck.length] ?? smart.smartSpark;
  });

  readonly isCurrentUserOnStage = computed(() => {
    const myId = this.currentUserId();
    return Boolean(myId && this.speakers().some((speaker) => speaker.id === myId));
  });

  readonly isCurrentUserStoryTurn = computed(() => {
    const active = this.activity();
    return Boolean(
      active?.type === 'FINISH_SENTENCE' &&
        active.speakerUserId === this.currentUserId() &&
        !active.storyLineSubmitted &&
        this.isCurrentUserOnStage(),
    );
  });
  readonly canContributeStory = computed(
    () => this.canSendChat() && this.isCurrentUserStoryTurn(),
  );

  readonly someoneSpeaking = computed(() => this.speakers().some((speaker) => speaker.speaking));
  readonly totalPeopleInRoom = computed(() => this.speakers().length + this.listeners().length);

  readonly isLivelyConversation = computed(() => {
    if (this.activity() || this.visiblePoll() || this.microMicEnabled()) return false;
    if (this.someoneSpeaking()) return true;
    const lastSpeech = this.lastSpeechAt();
    const delay = Math.max(0, this.quietSparkDelayMs());
    return lastSpeech !== null && delay > 0 && this.now() - lastSpeech < delay;
  });

  readonly showQuietSpark = computed(() => {
    if (!this.canModerate() || this.sparkDismissed()) return false;
    if (
      this.activity() ||
      this.visiblePoll() ||
      this.keyboardOpen() ||
      this.isLivelyConversation()
    ) {
      return false;
    }
    if (this.totalPeopleInRoom() < 2) return false;
    const since = this.quietSince();
    if (since === null) return false;
    const delay = this.quietSparkDelayMs();
    return delay <= 0 || this.now() - since >= delay;
  });

  readonly activityDeadline = computed(() => {
    const active = this.activity();
    if (!active) return null;
    if (active.endsAt != null) return active.endsAt;
    return active.type === 'QUIZ_ROUND' ? active.startedAt + this.quizAutoRevealMs() : null;
  });
  readonly activitySeconds = computed(() => {
    const deadline = this.activityDeadline();
    if (deadline === null) return null;
    return Math.max(
      0,
      Math.ceil((deadline - (this.now() + this.activityServerOffset())) / 1000),
    );
  });
  readonly quizChainReviewSeconds = computed<number | null>(() => {
    const active = this.activity();
    const chain = this.quizChainProgress();
    const review = this.quizChainReview();
    if (
      active?.type !== 'QUIZ_ROUND' ||
      !this.isQuizRevealed() ||
      !chain ||
      chain.remainingCount === 0 ||
      review?.activityId !== active.id
    ) {
      return null;
    }

    const deadline = review.startedAtServer + this.quizChainAdvanceDelayMs();
    return Math.max(0, Math.ceil((deadline - (this.now() + this.serverOffset())) / 1000));
  });
  readonly activityProgressPercent = computed(() => {
    const active = this.activity();
    const deadline = this.activityDeadline();
    if (!active || deadline === null) return null;
    const totalMs = Math.max(1000, deadline - active.startedAt);
    const remainingMs = Math.max(0, deadline - (this.now() + this.activityServerOffset()));
    return Math.max(0, Math.min(100, Math.round((remainingMs / totalMs) * 100)));
  });
  readonly isActivityWrapUp = computed(() => {
    return this.activityDeadline() !== null && this.activitySeconds() === 0;
  });
  readonly isActivityEndingSoon = computed(() => {
    const secs = this.activitySeconds();
    return secs !== null && secs > 0 && secs <= 10;
  });

  readonly inviteSeconds = computed(() => this.remaining(this.micInvite()?.expiresAt));
  readonly visibleMicInvite = computed(() =>
    this.inviteSeconds() === 0 ? null : this.micInvite(),
  );
  readonly inviteProgressPercent = computed(() => {
    const secs = this.inviteSeconds();
    if (secs === null) return 0;
    return Math.max(0, Math.min(100, (secs / 45) * 100));
  });
  readonly micInviteSender = computed(() => {
    const inviterId = this.visibleMicInvite()?.inviterId;
    return this.resolvePersonName(inviterId) ?? 'A host or moderator';
  });

  readonly myMicroMic = computed(
    () =>
      this.speakers().find((speaker) => speaker.isYou && speaker.seatMode === 'MICRO_MIC') ?? null,
  );
  readonly microMicSeconds = computed(() => this.remaining(this.myMicroMic()?.softExpiresAt));

  readonly activityAuthorName = computed(() => this.resolvePersonName(this.activity()?.authorId));

  readonly activeTurnSpeaker = computed<RoomSpeaker | null>(() => {
    const active = this.activity();
    if (!active || (active.type !== 'HOT_SEAT' && active.type !== 'FINISH_SENTENCE')) return null;

    const list = this.speakers();
    const explicitId = active.speakerUserId ?? active.authorId;
    if (explicitId) {
      const explicit = list.find((s) => s.id === explicitId);
      if (explicit) return explicit;
    }

    return null;
  });
  readonly isMyHotSeatTurn = computed(
    () =>
      this.activity()?.type === 'HOT_SEAT' && this.activeTurnSpeaker()?.id === this.currentUserId(),
  );

  readonly chainSpeaker = computed(() => {
    const speakerId = this.activity()?.speakerUserId;
    if (!speakerId) return null;
    return (
      this.speakers().find((s) => s.id === speakerId) ??
      this.listeners().find((l) => l.id === speakerId) ??
      null
    );
  });

  readonly nextChainSpeaker = computed(() =>
    pickNextChainSpeaker(
      this.speakers(),
      this.activeTurnSpeaker()?.id ?? this.activity()?.speakerUserId,
    ),
  );

  readonly storyEntries = computed(() => {
    const active = this.activity();
    if (!active || active.type !== 'FINISH_SENTENCE') return [];
    return (active.storyLines ?? []).map((line) => ({
      id: line.id,
      authorId: line.userId,
      author: this.participantName(line.userId),
      text: line.text,
      isYou: line.userId === this.currentUserId(),
      points: line.points,
      usedTwist: line.usedTwist,
    }));
  });

  readonly storySummary = computed(() => {
    const active = this.activity();
    const source = active?.type === 'FINISH_SENTENCE' ? active.storySummary : null;
    const contributors = (source?.contributors ?? []).map((contributor) => ({
      key: contributor.userId,
      author: this.participantName(contributor.userId),
      lineCount: contributor.lineCount,
      twistCount: contributor.twistCount,
      points: contributor.points,
      isYou: contributor.userId === this.currentUserId(),
    }));
    return {
      lineCount: source?.lineCount ?? 0,
      targetBeats: source?.targetBeats ?? 0,
      progressPercent: source?.progressPercent ?? 0,
      goalReached: source?.goalReached ?? false,
      contributorCount: source?.contributorCount ?? 0,
      totalPoints: source?.totalPoints ?? 0,
      contributors,
    };
  });

  readonly storyContinuations = computed(() => {
    const active = this.activity();
    if (!active || active.type !== 'FINISH_SENTENCE') return [];
    return getSmartStoryContinuations({
      roomTitle: this.roomTitle(),
      roomTopic: this.roomTopic(),
      prompt: active.prompt,
      existingLines: this.storyEntries().map((entry) => entry.text),
    });
  });

  readonly hotSeatQueuePosition = computed<{
    readonly index: number;
    readonly total: number;
  } | null>(() => {
    const active = this.activity();
    const speaker = this.activeTurnSpeaker();
    if (!active || active.type !== 'HOT_SEAT' || !speaker) return null;
    const list = this.speakers();
    const idx = list.findIndex((s) => s.id === speaker.id);
    if (idx < 0 || list.length <= 1) return null;
    return { index: idx + 1, total: list.length };
  });

  readonly activityTotalVotes = computed(() => {
    const counts = this.activity()?.counts;
    if (!counts) return 0;
    return counts.reduce((sum, n) => sum + (Number.isFinite(n) ? n : 0), 0);
  });

  readonly isTruthsRevealed = computed(() => {
    const odd = this.activity()?.oddIndex;
    return odd !== null && odd !== undefined;
  });
  readonly isQuizRevealed = computed(() => {
    const answerIndex = this.activity()?.answerIndex;
    return answerIndex !== null && answerIndex !== undefined;
  });
  readonly quizDiscussionPrompt = computed(() => {
    const active = this.activity();
    if (active?.type !== 'QUIZ_ROUND') return '';
    const categoryLabel =
      active.quizChain?.categoryLabel ?? this.quizChainProgress()?.categoryLabel ?? '';
    return getQuizDiscussionPrompt(active.id, categoryLabel);
  });
  readonly isWordChallengeRevealed = computed(() => {
    const answerText = this.activity()?.answerText;
    return answerText !== null && answerText !== undefined;
  });
  readonly isUnrevealedGuessGame = computed(() => {
    const active = this.activity();
    if (!active) return false;
    return (
      (active.type === 'TWO_TRUTHS' && Boolean(active.statements) && !this.isTruthsRevealed()) ||
      (active.type === 'QUIZ_ROUND' && Boolean(active.options) && !this.isQuizRevealed()) ||
      (active.type === 'WORD_CHALLENGE' && !this.isWordChallengeRevealed())
    );
  });
  readonly resolvedTruthExplanation = computed(() => {
    const active = this.activity();
    if (!active || active.type !== 'TWO_TRUTHS' || !this.isTruthsRevealed()) return null;
    return (
      extractTruthsRevealExplanation(this.messages(), active.oddIndex) ??
      this.storedExplanations().get(active.id) ??
      this.pendingStartExplanation()
    );
  });

  readonly quizOutcome = computed<QuizRoundOutcome | null>(() => {
    const active = this.activity();
    if (!active || active.type !== 'QUIZ_ROUND' || !this.isQuizRevealed()) return null;
    const outcome = active.outcomes?.find((item) => item.userId === this.currentUserId());
    const summary = active.roundSummary;
    if (!summary) return null;
    const answerIndex = active.answerIndex ?? 0;
    return {
      answerIndex,
      answerText: active.options?.[answerIndex] ?? '',
      stats: summary,
      myGuess: this.snapshot()?.myGuess ?? null,
      isCorrect: outcome?.correct ?? null,
      elapsedSec: outcome?.elapsedSeconds ?? null,
      basePoints: outcome?.basePoints ?? outcome?.points ?? 0,
      streakBonus: outcome?.streakBonus ?? 0,
      points: outcome?.points ?? 0,
    };
  });

  readonly quizChainCompletionMessage = computed(() => {
    const active = this.activity();
    const chain = this.quizChainProgress();
    if (
      active?.type !== 'QUIZ_ROUND' ||
      !this.isQuizRevealed() ||
      !chain ||
      chain.remainingCount > 0
    ) {
      return null;
    }
    return formatQuizChainSummaryMessage({
      totalRounds: chain.totalCount,
      categoryLabel: chain.categoryLabel,
    });
  });

  readonly truthsOutcome = computed<TwoTruthsOutcome | null>(() => {
    const active = this.activity();
    if (!active || active.type !== 'TWO_TRUTHS' || !this.isTruthsRevealed()) return null;
    const playerOutcome = active.outcomes?.find((item) => item.userId === this.currentUserId());
    const summary = active.roundSummary;
    if (!summary) return null;
    const isAuthor = active.authorId === this.currentUserId();
    const oddIndex = active.oddIndex ?? 0;
    return {
      role: isAuthor ? 'author' : 'guesser',
      oddIndex,
      oddStatement: active.statements?.[oddIndex] ?? '',
      totalVotes: summary.totalVotes,
      spottedCount: summary.correctCount,
      fooledCount: summary.wrongCount,
      accuracyPercent: summary.accuracyPercent,
      bluffWin: playerOutcome?.bluffWin ?? false,
      isCorrect: isAuthor ? null : playerOutcome?.correct ?? null,
      elapsedSec: playerOutcome?.elapsedSeconds ?? null,
      points: playerOutcome?.points ?? 0,
    };
  });

  readonly personalHud = computed<PersonalGameHudState>(() => {
    const players = this.snapshot()?.gamification?.players ?? [];
    const player = players.find((item) => item.userId === this.currentUserId());
    return {
      quizPoints: player?.quizPoints ?? 0,
      quizStreak: player?.quizStreak ?? 0,
      quizBestStreak: player?.quizBestStreak ?? 0,
      quizAnsweredCount: player?.quizCorrectCount ?? 0,
      quizCorrectCount: player?.quizCorrectCount ?? 0,
      truthsPoints: player?.truthsPoints ?? 0,
      truthsStreak: player?.truthsStreak ?? 0,
      truthsSpottedCount: player?.truthsSpottedCount ?? 0,
      truthsBluffWinsCount: player?.truthsBluffWinsCount ?? 0,
      scoredActivityIds: new Set<string>(),
    };
  });

  readonly wordHintPattern = computed<string | null>(() => {
    const active = this.activity();
    if (!active || active.type !== 'WORD_CHALLENGE') return null;
    if (this.isWordChallengeRevealed()) return active.answerText ?? null;
    return active.wordMask ?? null;
  });

  readonly wordTileGroups = computed(() => {
    const active = this.activity();
    if (!active || active.type !== 'WORD_CHALLENGE') return [];
    const pattern = this.wordHintPattern();
    if (pattern) {
      return buildWordTileGroups({ hintPattern: pattern });
    }
    return [];
  });

  readonly wordLetterCount = computed<number | null>(() => {
    const active = this.activity();
    if (!active || active.type !== 'WORD_CHALLENGE') return null;
    const groups = this.wordTileGroups();
    if (groups.length === 0) return null;
    return groups.reduce((sum, g) => sum + g.tiles.filter((t) => !t.isPunctuation).length, 0);
  });

  readonly wordChainCompletionMessage = computed(() => {
    const active = this.activity();
    const chain = this.wordChainProgress();
    if (
      active?.type !== 'WORD_CHALLENGE' ||
      !this.isWordChallengeRevealed() ||
      !chain ||
      chain.remainingCount > 0
    ) {
      return null;
    }
    return `Chain complete · ${chain.totalCount} clues`;
  });

  readonly canRevealAnotherWordLetter = computed(() => {
    const active = this.activity();
    return Boolean(
      active?.type === 'WORD_CHALLENGE' &&
        !this.isWordChallengeRevealed() &&
        active.canRevealWordHint,
    );
  });

  readonly wordGuessEval = computed(() => {
    const active = this.activity();
    if (!active || active.type !== 'WORD_CHALLENGE') return null;
    const guesses = active.wordGuesses ?? [];
    const solvers = guesses
      .filter((guess) => guess.result === 'solved')
      .map((guess) => ({
        userId: guess.userId,
        name: this.participantName(guess.userId),
        rank: guess.rank ?? 0,
        points: guess.points ?? 0,
        elapsedSec: guess.elapsedSeconds ?? 0,
        isYou: guess.userId === this.currentUserId(),
      }));
    const myGuess = [...guesses].reverse().find((guess) => guess.userId === this.currentUserId());
    return {
      solvers,
      totalAttemptCount: guesses.length,
      myFeedback: myGuess
        ? {
            messageId: myGuess.id,
            outcome: myGuess.result === 'solved' ? ('exact' as const) : ('miss' as const),
            guessText: myGuess.text,
          }
        : null,
    };
  });

  readonly wordSolvers = computed<readonly WordClueSolverEntry[]>(() => {
    return this.wordGuessEval()?.solvers ?? [];
  });

  readonly isWordAuthor = computed(() => {
    const active = this.activity();
    const uid = this.currentUserId();
    return Boolean(active?.type === 'WORD_CHALLENGE' && uid && active.authorId === uid);
  });

  readonly hasCurrentUserSolvedWord = computed(() => {
    const active = this.activity();
    if (!active || active.type !== 'WORD_CHALLENGE') return false;
    return this.wordSolvers().some((solver) => solver.isYou);
  });

  readonly myWordGuessFeedback = computed(() => {
    const active = this.activity();
    if (!active || active.type !== 'WORD_CHALLENGE') return null;
    const evaluated = this.wordGuessEval()?.myFeedback;
    if (evaluated) return evaluated;
    if (this.wordSolvers().some((s) => s.isYou)) {
      return { messageId: 'solved', outcome: 'exact' as const, guessText: '' };
    }
    return null;
  });

  readonly wordLeaderboard = computed<readonly WordLeaderboardEntry[]>(() => {
    const players = this.snapshot()?.gamification?.players ?? [];
    return sortWordLeaderboard(players.filter((player) => player.wordSolvesCount > 0).map((player) => ({
      userId: player.userId,
      name: this.participantName(player.userId),
      points: player.wordPoints,
      solvedCount: player.wordSolvesCount,
      streak: player.wordStreak,
      fastestSec: player.wordFastestSolveSec ?? null,
      isYou: player.userId === this.currentUserId(),
    })));
  });

  readonly wordPeekMeta = computed<WordPeekMeta | null>(() => {
    const active = this.activity();
    if (!active || active.type !== 'WORD_CHALLENGE') return null;
    const chain = this.wordChainProgress();
    return {
      pattern: this.wordHintPattern(),
      letterCount: this.wordLetterCount(),
      solverCount: this.wordSolvers().length,
      chainNumber: chain?.currentNumber ?? null,
      chainTotal: chain?.totalCount ?? null,
    };
  });

  readonly quizPeekMeta = computed<QuizPeekMeta | null>(() => {
    const active = this.activity();
    if (!active || active.type !== 'QUIZ_ROUND') return null;
    const hud = this.personalHud();
    const outcome = this.quizOutcome();
    return {
      sessionPoints: hud.quizPoints,
      streak: hud.quizStreak,
      isCorrect: outcome?.isCorrect ?? null,
      roundPoints: outcome?.points,
      correctCount: outcome?.stats.correctCount,
      totalVotes: outcome?.stats.totalVotes,
    };
  });

  readonly truthsPeekMeta = computed<TruthsPeekMeta | null>(() => {
    const active = this.activity();
    if (!active || active.type !== 'TWO_TRUTHS') return null;
    const hud = this.personalHud();
    const outcome = this.truthsOutcome();
    return {
      isAuthor: Boolean(
        outcome?.role === 'author' ||
          (this.currentUserId() && active.authorId === this.currentUserId()),
      ),
      sessionPoints: hud.truthsPoints,
      streak: hud.truthsStreak,
      isCorrect: outcome?.isCorrect ?? null,
      roundPoints: outcome?.points,
      fooledCount: outcome?.fooledCount,
      totalVotes: outcome?.totalVotes,
    };
  });

  readonly storyPeekMeta = computed<StoryPeekMeta | null>(() => {
    const active = this.activity();
    if (!active || active.type !== 'FINISH_SENTENCE') return null;
    const summary = this.storySummary();
    const entries = this.storyEntries();
    const latest = entries[entries.length - 1];
    return {
      lineCount: summary.lineCount,
      targetBeats: summary.targetBeats,
      contributorCount: summary.contributorCount,
      latestLine: latest ? `${latest.author}: ${latest.text}` : null,
    };
  });

  readonly hotSeatPeekMeta = computed<HotSeatPeekMeta | null>(() => {
    const active = this.activity();
    if (!active || active.type !== 'HOT_SEAT') return null;
    const speaker = this.activeTurnSpeaker();
    return {
      speakerName: speaker ? (speaker.isYou ? 'You' : speaker.name) : null,
    };
  });

  readonly pollTotalVotes = computed(() => {
    const activePoll = this.poll();
    return activePoll ? activePoll.countA + activePoll.countB : 0;
  });

  readonly pollAPercent = computed(() => {
    const activePoll = this.poll();
    if (!activePoll) return 50;
    const total = activePoll.countA + activePoll.countB;
    return total === 0 ? 0 : Math.round((activePoll.countA / total) * 100);
  });

  readonly pollBPercent = computed(() => {
    const activePoll = this.poll();
    if (!activePoll) return 50;
    const total = activePoll.countA + activePoll.countB;
    return total === 0 ? 0 : Math.max(0, 100 - this.pollAPercent());
  });

  readonly collapsedSummary = computed(() => {
    const parts: string[] = [];
    const active = this.activity();
    if (active) {
      const label = this.activityLabel(active.type);
      const secs = this.activitySeconds();
      parts.push(secs !== null ? `${label} · ${this.formatTimer(secs)}` : label);
    }
    const activePoll = this.visiblePoll();
    if (activePoll) {
      parts.push(`Poll · ${this.pollTotalVotes()} votes`);
    }
    return parts.join('  •  ');
  });

  readonly showLauncherBar = computed(() => {
    if (this.canModerate()) {
      return true;
    }
    return (
      (this.isCurrentUserOnStage() && !this.activity()) ||
      (this.canJoinMicroMic() && !this.isCurrentUserOnStage())
    );
  });

  constructor() {
    let synchronizedTimerKey: string | null | undefined;
    let lastKnownActivity: RoomActivity | null = null;

    effect(() => {
      if (!this.isCurrentUserStoryTurn()) this.storyDraft.set('');
    });

    let requestedRecommendedMode: EngagementSuggestionMode | null = null;

    effect(() => {
      if (!this.canModerate() || this.contentLoading()) return;
      const mode = this.smartSuggestions().recommendedMode;
      if (mode === 'TWO_TRUTHS') return;
      if (this.contentForMode(mode).length > 0 || requestedRecommendedMode === mode) return;
      requestedRecommendedMode = mode;
      this.requestContent.emit({ mode, categoryId: 'all' });
    });

    effect(() => {
      const pending = this.pendingSuggestionStart();
      if (!pending || this.contentLoading()) return;
      const suggestions = this.contentForMode(pending.mode);
      if (suggestions.length === 0) return;
      this.pendingSuggestionStart.set(null);
      this.startSuggestedActivity(pending, suggestions);
    });

    effect(() => {
      const state = this.snapshot();
      if (!state) return;
      const receivedAt = Date.now();
      this.serverOffset.set(state.serverNow - receivedAt);
      const active = state.activity;
      const timerKey = active
        ? `${active.id}:${active.startedAt}:${active.endsAt ?? ''}`
        : null;
      if (timerKey === synchronizedTimerKey) return;
      synchronizedTimerKey = timerKey;
      this.activityServerOffset.set(state.serverNow - receivedAt);
    });

    effect(() => {
      const active = this.activity();
      const chain = this.quizChainProgress();
      const hasSynchronizedScores = this.snapshot()?.gamification != null;
      const canReviewAndAdvance =
        active?.type === 'QUIZ_ROUND' &&
        this.isQuizRevealed() &&
        Boolean(chain?.remainingCount) &&
        hasSynchronizedScores;

      if (!canReviewAndAdvance || !active) {
        if (this.quizChainReview()) this.quizChainReview.set(null);
        return;
      }

      if (this.quizChainReview()?.activityId === active.id) return;
      this.quizChainReview.set({
        activityId: active.id,
        startedAtServer: this.snapshot()?.serverNow ?? Date.now(),
      });
    });

    let shownQuizResultsActivityId: string | null = null;
    effect(() => {
      const active = this.activity();
      const chain = active?.quizChain ?? this.quizChainProgress();
      const hasSynchronizedScores = this.snapshot()?.gamification != null;
      const quizHasFinished =
        active?.type === 'QUIZ_ROUND' &&
        this.isQuizRevealed() &&
        chain?.remainingCount === 0 &&
        hasSynchronizedScores;

      if (!quizHasFinished || active?.type !== 'QUIZ_ROUND') return;
      if (shownQuizResultsActivityId === active.id) return;

      shownQuizResultsActivityId = active.id;
      this.openLeaderboard('QUIZ_RESULTS', active.id);
    });

    effect(() => {
      const active = this.activity();
      if (active) {
        lastKnownActivity = active;
        return;
      }

      const endedActivity = lastKnownActivity;
      lastKnownActivity = null;
      if (endedActivity) this.openLeaderboard('GAME_RESULTS', endedActivity.id);
    });

    effect(() => {
      if (!this.hasActiveCards() && this.cardsCollapsed()) {
        this.cardsCollapsed.set(false);
        this.cardsCollapsedChange.emit(false);
      }
    });

    // Emit turn spotlight IDs cleanly for stage tiles without redundant noise.
    let lastTurnPayloadKey = ':';
    effect(() => {
      const activeId = this.activeTurnSpeaker()?.id ?? null;
      const next = this.nextChainSpeaker();
      const nextId = next && next.id !== activeId ? next.id : null;
      const key = `${activeId ?? ''}:${nextId ?? ''}`;
      if (key !== lastTurnPayloadKey) {
        lastTurnPayloadKey = key;
        this.activeTurnChange.emit({ activeId, nextId });
      }
    });

    // Bind newly launched Two Truths activity to any pending private explanation note, and share post-reveal.
    effect(() => {
      const active = this.activity();
      const pendingNote = this.pendingStartExplanation();
      if (
        active?.type === 'TWO_TRUTHS' &&
        pendingNote &&
        !this.storedExplanations().has(active.id)
      ) {
        this.storedExplanations.update((map) => new Map(map).set(active.id, pendingNote));
        this.pendingStartExplanation.set(null);
      }

      if (
        active?.type === 'TWO_TRUTHS' &&
        active.id === this.pendingRevealActivityId() &&
        active.oddIndex !== null &&
        active.oddIndex !== undefined
      ) {
        const note = this.storedExplanations().get(active.id);
        this.pendingRevealActivityId.set(null);
        if (note && !extractTruthsRevealExplanation(this.messages(), active.oddIndex)) {
          this.shareOddExplanation.emit({
            activityId: active.id,
            oddIndex: active.oddIndex,
            note,
          });
        }
      }
    });

    // Bind Word Clue secret answers, capture pre-round message IDs, announce top solvers, and update session leaderboard.
    effect(() => {
      const active = this.activity();
      if (!active || active.type !== 'WORD_CHALLENGE') return;

      if (!this.preRoundMessageIdsByActivity.has(active.id)) {
        const msgs = untracked(() => this.messages());
        const preIds = new Set<string>();
        for (const m of msgs) {
          if (m.createdAtMs === undefined || m.createdAtMs < active.startedAt - 1_500) {
            preIds.add(m.id);
          }
        }
        this.preRoundMessageIdsByActivity.set(active.id, preIds);
        untracked(() => {
          this.wordGuessDraft.set('');
        });
      }

    });

    // Enforce single-card focus on mobile when a new card opens alongside an existing card.
    let prevVisibleActivityId: string | null | undefined = undefined;
    let prevVisiblePollId: string | null | undefined = undefined;
    effect(() => {
      const actId = this.activity()?.id ?? null;
      const pollId = this.visiblePoll()?.id ?? null;
      if (prevVisibleActivityId === undefined && prevVisiblePollId === undefined) {
        prevVisibleActivityId = actId;
        prevVisiblePollId = pollId;
        return;
      }
      const actChanged = actId !== prevVisibleActivityId;
      const pollChanged = pollId !== prevVisiblePollId;
      prevVisibleActivityId = actId;
      prevVisiblePollId = pollId;

      if (pollId && pollChanged && actId && !actChanged) {
        untracked(() => this.selectMobileCard('poll'));
      } else if (actId && actChanged && pollId && !pollChanged) {
        untracked(() => this.selectMobileCard('activity'));
      }
    });

    // Track lively speech vs quiet stage periods for hiding/resurfacing quiet-stage Smart Spark nudges.
    effect(() => {
      const activeCard = Boolean(this.activity() || this.visiblePoll());
      const speaking = this.someoneSpeaking();
      if (!activeCard && !this.microMicEnabled() && speaking) {
        untracked(() => {
          this.lastSpeechAt.set(Date.now());
          this.quietSince.set(null);
        });
      }

      const isQuietCandidate =
        this.canModerate() && !activeCard && !speaking && this.totalPeopleInRoom() >= 2;
      if (!isQuietCandidate) {
        untracked(() => {
          if (this.quietSince() !== null) this.quietSince.set(null);
          if (activeCard) this.sparkDismissed.set(false);
        });
        return;
      }
      untracked(() => {
        if (this.quietSince() === null) {
          this.quietSince.set(Date.now());
          this.now.set(Date.now());
        }
      });
    });

    // Autopilot 1: Poll auto-close (all voted or timeout). Closed results stay until dismissed.
    effect((onCleanup) => {
      const activePoll = this.visiblePoll();
      if (!activePoll || activePoll.status !== 'OPEN') return;
      if (!this.autopilotActive()) return;

      const observedAt = this.observeStateTimestamp(`poll:${activePoll.id}:${activePoll.status}`);
      if (!this.canModerate()) return;
      const actionKey = `closePoll:${activePoll.id}`;
      if (this.autoActedKeys.has(actionKey)) return;

      const people = this.totalPeopleInRoom();
      const totalVotes = activePoll.countA + activePoll.countB;
      const allVoted = people >= 2 && totalVotes >= people;
      const elapsed = Date.now() - observedAt;
      const closeDelay = allVoted ? 1_500 : Math.max(1_000, this.pollAutoCloseMs() - elapsed);
      const stagger = this.isHost() ? 0 : 1_500;

      const closeTimer = setTimeout(() => {
        if (this.autoActedKeys.has(actionKey)) return;
        this.autoActedKeys.add(actionKey);
        this.closePoll.emit(activePoll.id);
      }, closeDelay + stagger);
      onCleanup(() => clearTimeout(closeTimer));
    });

    // Autopilot 2: Hot Seat & Story Chain automatic turn rotation.
    effect((onCleanup) => {
      const active = this.activity();
      if (!active || !this.canModerate() || !this.autopilotActive()) return;

      const stagger = this.isHost() ? 0 : 1_500;
      if (active.type === 'HOT_SEAT' && active.endsAt != null) {
        const currentSpotId = this.activeTurnSpeaker()?.id ?? null;
        const next = this.nextChainSpeaker();
        if (!next || next.id === currentSpotId) return;
        const actionKey = `hotseat:${active.id}:${currentSpotId ?? ''}`;
        if (this.autoActedKeys.has(actionKey)) return;

        const targetClientMs = active.endsAt - untracked(() => this.activityServerOffset()) + 1_500;
        const delay = Math.max(1_500, targetClientMs - Date.now()) + stagger;
        const turnTimer = setTimeout(() => {
          if (this.autoActedKeys.has(actionKey)) return;
          this.autoActedKeys.add(actionKey);
          this.nextTurn.emit({ activityId: active.id });
        }, delay);
        onCleanup(() => clearTimeout(turnTimer));
        return;
      }

      if (active.type === 'FINISH_SENTENCE') {
        const currentId = active.speakerUserId ?? null;
        const next = this.nextChainSpeaker();
        if (this.speakers().length <= 1 || !next || next.id === currentId) return;
        const activeChain = this.chainSpeaker();
        if (activeChain && 'speaking' in activeChain && activeChain.speaking) return;

        const storyCount = this.storyEntries().length;
        const actionKey = `story:${active.id}:${active.turn ?? 0}:${currentId ?? ''}:${storyCount}`;
        if (this.autoActedKeys.has(actionKey)) return;

        const delay =
          active.endsAt != null
            ? Math.max(
                1_500,
                active.endsAt - untracked(() => this.activityServerOffset()) + 1_500 - Date.now(),
              )
            : Math.max(1_000, this.storyTurnAutoAdvanceMs());
        const storyTimer = setTimeout(() => {
          if (this.autoActedKeys.has(actionKey)) return;
          this.autoActedKeys.add(actionKey);
          this.nextTurn.emit({ activityId: active.id });
        }, delay + stagger);
        onCleanup(() => clearTimeout(storyTimer));
      }
    });

    // Let only the host's session drive quiz reveals so moderators cannot race.
    effect((onCleanup) => {
      const active = this.activity();
      if (!active || !this.autopilotActive()) return;

      const stagger = this.isHost() ? 0 : 1_500;
      const isUnrevealedQuiz =
        active.type === 'QUIZ_ROUND' && Boolean(active.options?.length) && !this.isQuizRevealed();
      const isUnrevealedTruths =
        active.type === 'TWO_TRUTHS' &&
        Boolean(active.statements?.length) &&
        !this.isTruthsRevealed();

      if ((isUnrevealedQuiz && this.isHost()) || (isUnrevealedTruths && this.canModerate())) {
        const actionKey = `reveal:${active.id}`;
        if (this.autoActedKeys.has(actionKey)) return;

        const people = this.totalPeopleInRoom();
        const expectedVoters = isUnrevealedQuiz
          ? people
          : Math.max(0, people - (active.authorId ? 1 : 0));
        const allVoted =
          people >= 2 && expectedVoters >= 1 && this.activityTotalVotes() >= expectedVoters;
        const offset = untracked(() => this.activityServerOffset());
        const fallbackMs = isUnrevealedQuiz ? this.quizAutoRevealMs() : this.truthsAutoRevealMs();
        const deadlineMs =
          active.endsAt != null
            ? active.endsAt - offset + 1_000
            : active.startedAt - offset + fallbackMs;
        const delay =
          (allVoted ? 1_500 : Math.max(1_000, deadlineMs - Date.now())) +
          (isUnrevealedQuiz ? 0 : stagger);

        const revealTimer = setTimeout(() => {
          if (this.autoActedKeys.has(actionKey)) return;
          this.autoActedKeys.add(actionKey);
          this.onRevealTruths(active.id);
        }, delay);
        onCleanup(() => clearTimeout(revealTimer));
        return;
      }

      if (
        active.type === 'QUIZ_ROUND' &&
        this.isHost() &&
        this.isQuizRevealed() &&
        this.quizChainProgress()?.remainingCount &&
        this.snapshot()?.gamification
      ) {
        const review = this.quizChainReview();
        if (review?.activityId !== active.id) return;

        const actionKey = `advanceQuiz:${active.id}`;
        if (this.autoActedKeys.has(actionKey)) return;

        const deadline = review.startedAtServer + this.quizChainAdvanceDelayMs();
        const delay = Math.max(
          0,
          deadline - (Date.now() + untracked(() => this.serverOffset())),
        );
        const advanceTimer = setTimeout(() => {
          if (
            this.autoActedKeys.has(actionKey) ||
            this.activity()?.id !== active.id ||
            !this.isQuizRevealed() ||
            !this.quizChainProgress()?.remainingCount ||
            !this.snapshot()?.gamification
          ) {
            return;
          }
          this.advanceQuizChainNow();
        }, delay);
        onCleanup(() => clearTimeout(advanceTimer));
        return;
      }

      if (active.type === 'WORD_CHALLENGE' && this.canModerate()) {
        if (!this.isWordChallengeRevealed()) {
          const solvers = this.wordSolvers();
          if (solvers.length > 0) {
            const actionKey = `revealWord:${active.id}`;
            if (this.autoActedKeys.has(actionKey)) return;
            const observedAt = this.observeStateTimestamp(`wordSolved:${active.id}`);
            const delay =
              Math.max(500, this.wordAutoRevealAfterSolveMs() - (Date.now() - observedAt)) +
              stagger;
            const revealTimer = setTimeout(() => {
              if (this.autoActedKeys.has(actionKey)) return;
              this.autoActedKeys.add(actionKey);
              this.revealActivity.emit(active.id);
            }, delay);
            onCleanup(() => clearTimeout(revealTimer));
            return;
          }

          const currentHintCount = active.revealedLettersCount ?? 0;
          if (active.canRevealWordHint && this.wordHintDelayMs() > 0) {
            const actionKey = `wordHint:${active.id}:${currentHintCount}`;
            if (this.autoActedKeys.has(actionKey)) return;
            const observedAt = this.observeStateTimestamp(
              `wordHintWait:${active.id}:${currentHintCount}`,
            );
            const delay =
              Math.max(500, this.wordHintDelayMs() - (Date.now() - observedAt)) + stagger;
            const hintTimer = setTimeout(() => {
              if (this.autoActedKeys.has(actionKey)) return;
              this.autoActedKeys.add(actionKey);
              this.revealNextWordLetter();
            }, delay);
            onCleanup(() => clearTimeout(hintTimer));
            return;
          }
        } else {
          const wordRemaining = this.wordChainProgress()?.remainingCount ?? 0;
          if (wordRemaining > 0) {
            const actionKey = `advanceWord:${active.id}`;
            if (this.autoActedKeys.has(actionKey)) return;
            const observedAt = this.observeStateTimestamp(`wordRevealed:${active.id}`);
            const delay =
              Math.max(500, this.wordChainAdvanceDelayMs() - (Date.now() - observedAt)) + stagger;
            const advanceTimer = setTimeout(() => {
              if (this.autoActedKeys.has(actionKey)) return;
              this.autoActedKeys.add(actionKey);
              this.advanceWordChain.emit();
            }, delay);
            onCleanup(() => clearTimeout(advanceTimer));
          }
        }
      }
    });

    effect((onCleanup) => {
      const active = this.activity();
      if (
        active?.type !== 'WORD_CHALLENGE' ||
        !this.isHost() ||
        !this.autopilotActive() ||
        this.isWordChallengeRevealed() ||
        active.endsAt == null
      ) {
        return;
      }

      const actionKey = `revealWord:${active.id}`;
      if (this.autoActedKeys.has(actionKey)) return;

      const offset = this.activityServerOffset();
      const delay = Math.max(0, active.endsAt - offset - Date.now());
      const timer = setTimeout(() => {
        if (
          this.autoActedKeys.has(actionKey) ||
          this.activity()?.id !== active.id ||
          this.isWordChallengeRevealed()
        ) {
          return;
        }
        this.autoActedKeys.add(actionKey);
        this.revealActivity.emit(active.id);
      }, delay);
      onCleanup(() => clearTimeout(timer));
    });

    // Announce only meaningful room activity/poll/mic transitions to screen readers (never 1s ticks).
    let prevActivityKey = '';
    let prevTruthsReady = false;
    let prevTruthsRevealed = false;
    let prevQuizRevealed = false;
    let prevWordChallengeRevealed = false;
    let prevPollKey = '';
    let prevInviteId = '';
    let prevMicroExpired = false;
    let prevTenSecWarnedForId = '';
    let prevWrapUpForId = '';

    effect(() => {
      const announcements: string[] = [];
      const active = this.activity();
      const activeKey = active ? `${active.id}:${active.type}:${active.prompt ?? ''}` : '';
      if (activeKey && activeKey !== prevActivityKey) {
        prevActivityKey = activeKey;
        prevTenSecWarnedForId = '';
        prevWrapUpForId = '';
        announcements.push(
          active?.prompt
            ? `${this.activityLabel(active.type)}: ${active.prompt}`
            : `${this.activityLabel(active!.type)} started`,
        );
      } else if (!activeKey) {
        prevActivityKey = '';
      }

      const truthsReady = Boolean(active?.type === 'TWO_TRUTHS' && active.statements?.length);
      if (truthsReady && !prevTruthsReady) {
        announcements.push('Three statements are ready to guess.');
      }
      prevTruthsReady = truthsReady;

      const revealed = this.isTruthsRevealed();
      if (revealed && !prevTruthsRevealed && active) {
        const odd = (active.oddIndex ?? 0) + 1;
        announcements.push(`The lie was statement ${odd}.`);
      }
      prevTruthsRevealed = revealed;

      const quizRevealed = this.isQuizRevealed();
      if (quizRevealed && !prevQuizRevealed && active?.type === 'QUIZ_ROUND') {
        const answer = active.options?.[active.answerIndex ?? -1];
        announcements.push(
          answer ? `The correct answer is ${answer}.` : 'The quiz answer is revealed.',
        );
        const completionMessage = this.quizChainCompletionMessage();
        if (completionMessage) announcements.push(completionMessage);
      }
      prevQuizRevealed = quizRevealed;

      const wordChallengeRevealed = this.isWordChallengeRevealed();
      if (
        wordChallengeRevealed &&
        !prevWordChallengeRevealed &&
        active?.type === 'WORD_CHALLENGE'
      ) {
        announcements.push(
          active.answerText ? `The answer is ${active.answerText}.` : 'The answer is revealed.',
        );
      }
      prevWordChallengeRevealed = wordChallengeRevealed;

      const secs = this.activitySeconds();
      if (active && secs !== null) {
        if (secs === 10 && prevTenSecWarnedForId !== active.id) {
          prevTenSecWarnedForId = active.id;
          announcements.push(
            active.type === 'WORD_CHALLENGE'
              ? '10 seconds left on this clue.'
              : active.type === 'QUIZ_ROUND'
                ? '10 seconds left on this quiz.'
                : '10 seconds left in this turn.',
          );
        } else if (secs === 0 && prevWrapUpForId !== active.id) {
          prevWrapUpForId = active.id;
          announcements.push(
            active.type === 'WORD_CHALLENGE'
              ? 'Clue time is up.'
              : active.type === 'QUIZ_ROUND'
                ? 'Quiz time is up.'
                : 'Time is up — wrap up your thought.',
          );
        }
      }

      const activePoll = this.poll();
      const pollKey = activePoll ? `${activePoll.id}:${activePoll.status}` : '';
      if (pollKey && pollKey !== prevPollKey) {
        prevPollKey = pollKey;
        announcements.push(
          activePoll?.status === 'CLOSED'
            ? `Poll closed: ${activePoll.question}`
            : `New poll: ${activePoll!.question}`,
        );
      } else if (!pollKey) {
        prevPollKey = '';
      }

      const invite = this.visibleMicInvite();
      if (invite && invite.id !== prevInviteId) {
        prevInviteId = invite.id;
        announcements.push(`${this.micInviteSender()} invited you to speak.`);
      } else if (!invite) {
        prevInviteId = '';
      }

      const microExpired = Boolean(this.myMicroMic() && this.microMicSeconds() === 0);
      if (microExpired && !prevMicroExpired) {
        announcements.push('Your Micro-Mic turn is up.');
      }
      prevMicroExpired = microExpired;

      if (announcements.length > 0) {
        this.liveAnnouncement.set(announcements.join(' '));
      }
    });

    const timer = setInterval(() => this.now.set(Date.now()), 1000);
    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(() => {
      clearInterval(timer);
    });
  }

  private openLeaderboard(presentation: RoomLeaderboardPresentation, activityId: string): void {
    if (this.lastResultsActivityId === activityId) return;
    this.lastResultsActivityId = activityId;

    for (const dialogRef of this.dialog.openDialogs) {
      if (dialogRef.componentInstance instanceof RoomLeaderboardDialog) dialogRef.close();
    }

    const isMobile = this.breakpoints.isMatched('(max-width: 47.99rem)');
    const finalSnapshot = signal(this.snapshot());
    this.dialog.open<RoomLeaderboardDialog, RoomLeaderboardDialogData, void>(
      RoomLeaderboardDialog,
      {
        data: {
          snapshot: finalSnapshot,
          currentUserId: this.currentUserId,
          speakers: this.speakers,
          listeners: this.listeners,
          presentation,
        },
        autoFocus: 'first-tabbable',
        maxHeight: isMobile ? '88dvh' : 'min(720px, calc(100dvh - 48px))',
        maxWidth: isMobile ? '100vw' : 'calc(100vw - 32px)',
        width: isMobile ? '100vw' : '420px',
        ...(isMobile ? { panelClass: 'spd-sheet-panel' } : {}),
      },
    );
  }

  openStudio(
    initialTab: EngagementStudioTab = 'warmup',
    preselectedListenerId?: string,
    preselectedNote?: string,
  ): void {
    const active = this.activity();
    const pendingSubmitActivityId =
      initialTab === 'submit-truths' && active?.type === 'TWO_TRUTHS' && !active.statements
        ? active.id
        : undefined;

    openEngagementStudio(this.dialog, this.breakpoints, {
      initialTab,
      canModerate: this.canModerate,
      isHost: this.isHost,
      isStageFull: this.isStageFull,
      contentSuggestions: this.contentSuggestions,
      contentLoading: this.contentLoading,
      onLoadContent: (options) => this.requestContent.emit(options),
      roomTitle: this.roomTitle,
      roomTopic: this.roomTopic,
      practiseLang: this.practiseLang,
      snapshot: this.snapshot,
      currentUserId: this.currentUserId,
      listeners: this.listeners,
      speakers: this.speakers,
      ...(preselectedListenerId ? { preselectedListenerId } : {}),
      ...(preselectedNote ? { preselectedNote } : {}),
      ...(pendingSubmitActivityId ? { pendingSubmitActivityId } : {}),
      onStartActivity: (payload) => {
        if (payload.type === 'TWO_TRUTHS' && payload.oddExplanation) {
          this.pendingStartExplanation.set(payload.oddExplanation);
        }
        this.startActivity.emit(payload);
      },
      onStartQuizChain: (payload) => this.startQuizChain.emit(payload),
      onStartWordChain: (payload) => {
        this.startWordChain.emit(payload);
      },
      onSubmitStatements: (payload) => {
        if (payload.oddExplanation) {
          this.storedExplanations.update((map) =>
            new Map(map).set(payload.activityId, payload.oddExplanation!),
          );
        }
        this.submitStatements.emit({
          activityId: payload.activityId,
          statements: payload.statements,
          oddIndex: payload.oddIndex,
        });
      },
      onOpenPoll: (payload) => this.openPoll.emit(payload),
      onToggleMicroMic: (enabled) => this.toggleMicroMic.emit(enabled),
      onInviteToMic: (payload) => this.inviteToMic.emit(payload),
      onPromoteMicroMic: (userId) => this.promoteMicroMic.emit(userId),
      onExtendMicroMic: (userId) => this.extendMicroMic.emit(userId),
    });
  }

  toggleAutopilot(): void {
    this.autopilotEnabled.set(!this.autopilotActive());
  }

  advanceQuizChainNow(): void {
    const active = this.activity();
    const review = this.quizChainReview();
    const chain = this.quizChainProgress();
    if (
      active?.type !== 'QUIZ_ROUND' ||
      !this.isQuizRevealed() ||
      !chain?.remainingCount ||
      review?.activityId !== active.id ||
      review.startedAtServer + this.quizChainAdvanceDelayMs() > Date.now() + this.serverOffset()
    ) {
      return;
    }

    const actionKey = `advanceQuiz:${active.id}`;
    if (this.autoActedKeys.has(actionKey)) return;
    this.autoActedKeys.add(actionKey);
    this.advanceQuizChain.emit();
  }

  launchAutoPick(): void {
    const pick = this.smartSuggestions().autoPick;
    if (pick.kind === 'QUIZ_CHAIN') {
      this.queueSuggestionStart({
        mode: 'QUIZ_ROUND',
        count: pick.quizCount ?? 3,
        categoryLabel: pick.categoryLabel || 'Mixed topics',
        ...(pick.durationSeconds ? { durationSeconds: pick.durationSeconds } : {}),
      });
      return;
    }
    if (pick.kind === 'POLL' && pick.poll) {
      this.sparkDismissed.set(true);
      this.openPoll.emit({
        question: pick.poll.question,
        optionA: pick.poll.optionA,
        optionB: pick.poll.optionB,
      });
      return;
    }
    if (pick.kind === 'MICRO_MIC') {
      this.sparkDismissed.set(true);
      this.toggleMicroMic.emit(true);
      return;
    }
    if (pick.kind === 'FINISH_SENTENCE') {
      this.queueSuggestionStart({ mode: 'FINISH_SENTENCE' });
      return;
    }
    this.queueSuggestionStart({
      mode: 'HOT_SEAT',
      ...(this.isHost() && pick.durationSeconds ? { durationSeconds: pick.durationSeconds } : {}),
    });
  }

  rerollSmartSpark(): void {
    const deck = this.smartSuggestions().sparkDeck;
    if (deck.length > 1) {
      this.sparkIndex.update((idx) => (idx + 1) % deck.length);
    }
  }

  launchSmartSpark(): void {
    const spark = this.activeSmartSpark();
    if (spark.mode === 'POLL' && spark.poll) {
      this.sparkDismissed.set(true);
      this.openPoll.emit({
        question: spark.poll.question,
        optionA: spark.poll.optionA,
        optionB: spark.poll.optionB,
      });
      return;
    }
    if (spark.mode === 'QUIZ_ROUND') {
      this.queueSuggestionStart({
        mode: 'QUIZ_ROUND',
        count: 3,
        categoryLabel: spark.categoryLabel || 'Mixed topics',
        ...(spark.durationSeconds ? { durationSeconds: spark.durationSeconds } : {}),
      });
      return;
    }
    if (spark.mode === 'MICRO_MIC') {
      this.sparkDismissed.set(true);
      this.toggleMicroMic.emit(true);
      return;
    }
    if (spark.mode === 'FINISH_SENTENCE') {
      this.queueSuggestionStart({ mode: 'FINISH_SENTENCE' });
      return;
    }
    this.queueSuggestionStart({
      mode: 'HOT_SEAT',
      ...(this.isHost() && spark.durationSeconds ? { durationSeconds: spark.durationSeconds } : {}),
    });
  }

  private contentForMode(mode: EngagementSuggestionMode): readonly EngagementSuggestion[] {
    return this.contentSuggestions().filter((suggestion) => suggestion.mode === mode);
  }

  private queueSuggestionStart(action: PendingSuggestionStart): void {
    if (this.pendingSuggestionStart()) return;
    this.sparkDismissed.set(true);
    const suggestions = this.contentForMode(action.mode);
    if (suggestions.length > 0) {
      this.startSuggestedActivity(action, suggestions);
      return;
    }
    this.pendingSuggestionStart.set(action);
    this.requestContent.emit({ mode: action.mode, categoryId: 'all' });
  }

  private startSuggestedActivity(
    action: PendingSuggestionStart,
    suggestions: readonly EngagementSuggestion[],
  ): void {
    if (action.mode === 'QUIZ_ROUND') {
      const items = suggestions
        .slice(0, action.count)
        .map(quizChainItemFromSuggestion)
        .filter((item) => item !== null);
      if (items.length === 0) return;
      this.startQuizChain.emit({
        items,
        categoryLabel: action.categoryLabel,
        ...(action.durationSeconds ? { durationSeconds: action.durationSeconds } : {}),
      });
      return;
    }

    const suggestion = suggestions[Math.floor(Math.random() * suggestions.length)];
    if (!suggestion) return;
    if (action.mode === 'FINISH_SENTENCE') {
      this.startActivity.emit({ type: 'FINISH_SENTENCE', stem: suggestion.text });
      return;
    }
    this.startActivity.emit({
      type: 'HOT_SEAT',
      prompt: suggestion.text,
      ...(this.isHost() && action.durationSeconds
        ? { durationSeconds: action.durationSeconds }
        : {}),
    });
  }

  dismissQuietSpark(): void {
    this.sparkDismissed.set(true);
  }

  sendQuickStoryLine(line: string): void {
    const clean = line.trim();
    if (!clean || !this.canContributeStory()) return;
    this.appendStoryLine.emit(clean);
  }

  openInviteStudio(listenerId: string, preselectedNote?: string): void {
    this.openStudio('mic', listenerId, preselectedNote);
  }

  toggleCardsCollapsed(): void {
    this.cardsCollapsed.update((collapsed) => {
      const next = !collapsed;
      this.cardsCollapsedChange.emit(next);
      return next;
    });
  }

  expandCards(): void {
    if (this.cardsCollapsed()) {
      this.cardsCollapsed.set(false);
      this.cardsCollapsedChange.emit(false);
    }
  }

  selectMobileCard(focus: 'activity' | 'poll'): void {
    this.mobileCardFocus.set(focus);
    this.mobileFocusChange.emit(focus);
  }

  dismissPoll(pollId: string): void {
    const activePoll = this.poll();
    if (activePoll?.id !== pollId || activePoll.status !== 'CLOSED') return;
    this.dismissedPollId.set(pollId);
    this.pollDismissed.emit(pollId);
    this.liveAnnouncement.set('Poll dismissed.');
    afterNextRender(
      () =>
        (
          this.hostElement.nativeElement.querySelector('.engagement-shell') as HTMLElement | null
        )?.focus(),
      { injector: this.injector },
    );
  }

  passHotSeatTo(speaker: RoomSpeaker): void {
    const active = this.activity();
    if (!active || active.type !== 'HOT_SEAT' || !this.canModerate()) return;
    this.nextTurn.emit({ activityId: active.id, speakerUserId: speaker.id });
  }

  onSelectActivityOption(activityId: string, choice: number): void {
    this.guess.emit({ activityId, choice });
  }

  toggleStoryContributors(): void {
    this.showStoryContributors.update((v) => !v);
  }

  onRevealTruths(activityId: string): void {
    this.pendingRevealActivityId.set(activityId);
    this.revealActivity.emit(activityId);
  }

  useStoryTwist(twist: string): void {
    if (!this.canContributeStory()) return;
    this.storyDraft.set(applyStoryTwist(this.storyDraft(), twist));
    const inputEl = this.hostElement.nativeElement.querySelector(
      '#storyChainInput',
    ) as HTMLInputElement | null;
    inputEl?.focus();
  }

  submitStoryLine(event?: Event): void {
    event?.preventDefault();
    const cleaned = this.storyDraft().trim();
    if (!cleaned || !this.canContributeStory()) return;
    this.appendStoryLine.emit(cleaned);
  }

  submitWordGuessDraft(event?: Event): void {
    event?.preventDefault();
    const active = this.activity();
    if (!active || active.type !== 'WORD_CHALLENGE' || this.isWordChallengeRevealed()) return;
    const cleaned = this.wordGuessDraft().trim();
    if (!cleaned || !this.canSendChat()) return;

    this.submitWordGuess.emit(cleaned);
    this.wordGuessDraft.set('');
  }

  revealNextWordLetter(): void {
    const active = this.activity();
    if (!active || active.type !== 'WORD_CHALLENGE' || !this.canRevealAnotherWordLetter()) return;
    this.revealWordHint.emit(active.id);
  }

  triggerPracticeWord(): void {
    const answer = this.activity()?.answerText?.trim();
    if (!answer) return;
    this.practiceWord.emit(answer);
  }

  toggleWordLeaderboard(): void {
    this.showWordLeaderboard.update((shown) => !shown);
  }

  selectMicroMicIntent(intent: MicroMicIntent): void {
    this.microMicIntentChange.emit(this.selfMicroMicIntent() === intent ? null : intent);
  }

  vote(choice: PollChoice): void {
    const activePoll = this.poll();
    if (activePoll && activePoll.status === 'OPEN') {
      this.votePoll.emit({ pollId: activePoll.id, choice });
    }
  }

  respond(accept: boolean): void {
    const invite = this.visibleMicInvite();
    if (invite) this.respondToMicInvite.emit({ inviteId: invite.id, accept });
  }

  optionVotePercent(index: number): number {
    const total = this.activityTotalVotes();
    if (total === 0) return 0;
    const count = this.activity()?.counts?.[index] ?? 0;
    return Math.round((count / total) * 100);
  }

  formatTimer(seconds: number | null): string {
    if (seconds === null) return '';
    if (seconds <= 0) return 'Wrap up';
    if (seconds < 60) return `${seconds}s`;
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  activityLabel(type: EngagementMode): string {
    switch (type) {
      case 'HOT_SEAT':
        return 'Hot seat';
      case 'TWO_TRUTHS':
        return 'Two truths';
      case 'FINISH_SENTENCE':
        return 'Story chain';
      case 'QUIZ_ROUND':
        return 'Quick quiz';
      case 'WORD_CHALLENGE':
        return 'Word clue';
    }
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

  private participantName(userId: string): string {
    if (userId === this.currentUserId()) return 'You';
    return this.resolvePersonName(userId) ?? 'Player';
  }

  private observeStateTimestamp(key: string): number {
    const existing = this.stateObservedAt.get(key);
    if (existing !== undefined) return existing;
    const now = Date.now();
    if (this.stateObservedAt.size > 40) {
      const oldest = this.stateObservedAt.keys().next().value;
      if (oldest) this.stateObservedAt.delete(oldest);
    }
    this.stateObservedAt.set(key, now);
    return now;
  }

  private resolvePersonName(userId: string | null | undefined): string | null {
    if (!userId) return null;
    return (
      this.speakers().find((s) => s.id === userId)?.name ??
      this.listeners().find((l) => l.id === userId)?.name ??
      null
    );
  }

  private resolveParticipantByName(
    name: string,
  ): { readonly userId: string; readonly isYou: boolean } | null {
    const key = name.trim().toLowerCase();
    if (!key) return null;
    const uid = this.currentUserId();
    const speaker = this.speakers().find((s) => s.name.trim().toLowerCase() === key);
    if (speaker) {
      return { userId: speaker.id, isYou: Boolean(speaker.isYou || (uid && speaker.id === uid)) };
    }
    const listener = this.listeners().find((l) => l.name.trim().toLowerCase() === key);
    if (listener) {
      return { userId: listener.id, isYou: Boolean(uid && listener.id === uid) };
    }
    return null;
  }

  private hasRecentSystemMessagePrefix(prefix: string, startedAtMs: number): boolean {
    const lowerPrefix = prefix.trim().toLowerCase();
    return this.messages().some((m) => {
      if (m.createdAtMs !== undefined && m.createdAtMs < startedAtMs - 1_500) return false;
      return m.text.trim().toLowerCase().startsWith(lowerPrefix);
    });
  }

  private remaining(expiresAt: number | null | undefined): number | null {
    if (expiresAt == null) return null;
    return Math.max(0, Math.ceil((expiresAt - (this.now() + this.serverOffset())) / 1000));
  }
}
