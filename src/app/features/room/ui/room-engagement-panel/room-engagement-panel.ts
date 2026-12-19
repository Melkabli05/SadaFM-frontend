import { BreakpointObserver } from '@angular/cdk/layout';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import type {
  EngagementMode,
  EngagementSnapshot,
  PollChoice,
  RoomActivity,
  RoomMicInvite,
  StoryConsent,
  WordChainProgress,
} from '../../../../shared/models/voice-room.model';
import type {
  ConfirmActionDialogData,
  DiscussionMessage,
  MicroMicIntent,
  QueueJoinPayload,
  RoomListener,
  RoomSpeaker,
} from '../../models/live-room.model';
import type {
  EngagementSuggestion,
  EngagementSuggestionMode,
} from '../../models/engagement-suggestion.model';
import type { EngagementContentFetchOptions } from '../../data-access/engagement-content-catalog';
import { EngagementAutopilot } from '../../services/engagement-autopilot';
import { RoomSoundEffects } from '../../services/room-sound-effects.service';
import { CLOSED_POLL_AUTO_DISMISS_MS } from '../../utils/engagement-autopilot.utils';
import { quizChainItemFromSuggestion } from '../../utils/engagement-categories';
import {
  formatQuizChainSummaryMessage,
  type ChoiceRoundStats,
  type PersonalGameHudState,
  type QuizRoundOutcome,
  type TwoTruthsOutcome,
} from '../../utils/engagement-gamification.utils';
import {
  extractTruthsRevealExplanation,
  getSmartEngagementSuggestions,
  getSmartStoryContinuations,
  pickNextChainSpeaker,
} from '../../utils/room-engagement-suggestions';
import type {
  HotSeatPeekMeta,
  QuizPeekMeta,
  StoryPeekMeta,
  TruthsPeekMeta,
  WordPeekMeta,
} from '../../utils/room-engagement-peek.utils';
import { buildWordTileGroups, type WordClueSolverEntry } from '../../utils/word-clue-game.utils';
import { deriveActivityStatusCue } from '../../utils/engagement-status.utils';
import { textDirection } from '../../data-access/quiz-packs/quiz-pack-locale';
import { ConfirmActionDialog } from '../confirm-action-dialog/confirm-action-dialog';
import { EngagementChoiceCard } from '../engagement-choice-card/engagement-choice-card';
import { EngagementHotSeatView } from '../engagement-hot-seat-view/engagement-hot-seat-view';
import { EngagementIcon } from '../engagement-icon/engagement-icon';
import { EngagementPollCard } from '../engagement-poll-card/engagement-poll-card';
import { EngagementStoryCard } from '../engagement-story-card/engagement-story-card';
import { EngagementWordCard } from '../engagement-word-card/engagement-word-card';
import { openEngagementStudio } from '../room-engagement-dialog/room-engagement-dialog';
import type {
  EngagementStudioTab,
  OpenPollRequest,
  SubmitTruthsRequest,
  StartActivityRequest,
  StartQuizChainRequest,
  StartWordChainRequest,
} from '../room-engagement-dialog/room-engagement-dialog.model';
import { RoomEngagementPeek } from '../room-engagement-peek/room-engagement-peek';
import {
  RoomLeaderboardDialog,
  type RoomLeaderboardDialogData,
  type RoomLeaderboardPresentation,
} from '../room-leaderboard-dialog/room-leaderboard-dialog';

const MICRO_MIC_INTENTS: readonly {
  readonly id: MicroMicIntent;
  readonly label: string;
}[] = [
  { id: 'question', label: 'Question' },
  { id: 'pronunciation', label: 'Pronunciation' },
  { id: 'one-liner', label: 'Quick take' },
];

const EMPTY_ROUND_STATS: ChoiceRoundStats = {
  totalVotes: 0,
  correctCount: 0,
  wrongCount: 0,
  accuracyPercent: 0,
};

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
  providers: [EngagementAutopilot],
  imports: [
    EngagementChoiceCard,
    EngagementHotSeatView,
    EngagementIcon,
    EngagementPollCard,
    EngagementStoryCard,
    EngagementWordCard,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatProgressBarModule,
    MatTooltipModule,
    RoomEngagementPeek,
  ],
  templateUrl: './room-engagement-panel.html',
  styleUrls: [
    './room-engagement-panel.scss',
    './room-engagement-panel-overlays.scss',
    './room-engagement-panel-responsive.scss',
  ],
})
export class RoomEngagementPanel {
  private readonly dialog = inject(MatDialog);
  private readonly bottomSheet = inject(MatBottomSheet);
  private readonly breakpoints = inject(BreakpointObserver);
  private readonly injector = inject(Injector);
  private readonly hostElement = inject(ElementRef<HTMLElement>);
  private readonly destroyRef = inject(DestroyRef);
  private readonly autopilot = inject(EngagementAutopilot);
  private readonly soundEffects = inject(RoomSoundEffects);

  readonly snapshot = input<EngagementSnapshot | null>(null);
  readonly micInvite = input<RoomMicInvite | null>(null);
  readonly listeners = input<readonly RoomListener[]>([]);
  readonly speakers = input<readonly RoomSpeaker[]>([]);
  readonly messages = input<readonly DiscussionMessage[]>([]);
  readonly canSendChat = input(true);
  readonly canModerate = input(false);
  readonly isHost = input(false);
  readonly showActivityLauncher = input(true);
  readonly currentUserId = input('');
  readonly isStageFull = input(false);
  readonly canJoinMicroMic = input(false);
  readonly selfMicroMicIntent = input<MicroMicIntent | null>(null);
  readonly roomTitle = input('');
  readonly contentSuggestions = input<readonly EngagementSuggestion[]>([]);
  readonly contentLoading = input(false);
  readonly roomTopic = input('');
  readonly practiseLang = input('');
  readonly targetLanguageCode = input('en');
  readonly keyboardOpen = input(false);
  readonly chatScrolled = input(false);
  readonly hideBarStandings = input(false);
  readonly quietSparkDelayMs = input(16_000);
  readonly truthsAutoRevealMs = input(22_000);
  readonly pollAutoCloseMs = input(45_000);
  readonly closedPollAutoDismissMs = input(CLOSED_POLL_AUTO_DISMISS_MS);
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
  readonly startWordChain = output<StartWordChainRequest>();
  readonly advanceWordChain = output<void>();
  readonly endWordChain = output<void>();
  readonly requestContent = output<EngagementContentFetchOptions | undefined>();
  readonly revealActivity = output<string>();
  readonly nextTurn = output<{
    readonly activityId: string;
    readonly expectedTurn: number;
    readonly speakerUserId?: string;
  }>();
  readonly submitStatements = output<SubmitTruthsRequest>();
  readonly guess = output<{
    readonly activityId: string;
    readonly choice: number;
  }>();
  readonly clearActivity = output<void>();
  readonly openPoll = output<OpenPollRequest>();
  readonly votePoll = output<{
    readonly pollId: string;
    readonly choice: PollChoice;
  }>();
  readonly closePoll = output<string>();
  readonly toggleMicroMic = output<boolean>();
  readonly joinMicroMic = output<QueueJoinPayload>();
  readonly microMicIntentChange = output<MicroMicIntent | null>();
  readonly inviteToMic = output<{
    readonly userId: string;
    readonly note: string;
  }>();
  readonly respondToMicInvite = output<{
    readonly inviteId: string;
    readonly accept: boolean;
  }>();
  readonly promoteMicroMic = output<string>();
  readonly extendMicroMic = output<string>();
  readonly leaveStage = output<void>();
  readonly appendStoryLine = output<string>();
  readonly completeStory = output<string>();
  readonly storyConsent = output<{
    readonly activityId: string;
    readonly consent: StoryConsent;
  }>();
  readonly suggestStoryTwist = output<string>();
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
  readonly liveAnnouncement = signal('');
  readonly autopilotEnabled = signal<boolean | null>(null);
  readonly autopilotActive = computed(() => this.autopilotEnabled() ?? this.autopilotDefault());

  private readonly dismissedPollId = signal<string | null>(null);
  private readonly serverOffset = signal(0);
  private readonly activityServerOffset = signal(0);
  private readonly quietSince = signal<number | null>(null);
  private readonly lastSpeechAt = signal<number | null>(null);
  private readonly pendingSuggestionStart = signal<PendingSuggestionStart | null>(null);
  private readonly failedAvatarKeys = signal<ReadonlySet<string>>(new Set());
  private lastResultsActivityId: string | null = null;

  readonly microMicIntents = MICRO_MIC_INTENTS;
  /** Opt-in: only then is my intent broadcast to the room. Default off. */
  readonly shareQueueIntent = signal(false);

  intentLabel(intent: MicroMicIntent | null | undefined): string | null {
    return MICRO_MIC_INTENTS.find((item) => item.id === intent)?.label ?? null;
  }

  joinQueue(): void {
    this.joinMicroMic.emit({
      intent: this.selfMicroMicIntent(),
      requestedMode: 'MICRO_MIC',
      shareIntent: this.shareQueueIntent(),
    });
  }
  readonly rawActivity = computed(() => this.snapshot()?.activity ?? null);
  readonly activity = this.rawActivity;
  private readonly activityDraftState = signal<{
    key: string;
    value: string;
  } | null>(null);
  private readonly activityDraftKey = computed(() => {
    const activity = this.activity();
    if (activity?.type !== 'WORD_CHALLENGE' && activity?.type !== 'FINISH_SENTENCE') return null;
    return JSON.stringify([
      this.currentUserId(),
      activity.id,
      activity.type,
      activity.startedAt,
      activity.turn ?? 0,
    ]);
  });
  readonly activityDraft = computed(() => {
    const draft = this.activityDraftState();
    return draft && draft.key === this.activityDraftKey() ? draft.value : '';
  });

  saveActivityDraft(value: string): void {
    const key = this.activityDraftKey();
    if (key !== null) this.activityDraftState.set({ key, value });
  }

  onAppendStoryDraft(activityId: string, turn: number, line: string): void {
    const active = this.activity();
    if (
      active?.id === activityId &&
      (active.turn ?? 0) === turn &&
      this.canContributeStory() &&
      line.trim()
    ) {
      this.appendStoryLine.emit(line);
    }
  }
  readonly poll = computed(() => this.snapshot()?.poll ?? null);
  readonly visiblePoll = computed(() => {
    const activePoll = this.poll();
    return activePoll?.status === 'CLOSED' && this.dismissedPollId() === activePoll.id
      ? null
      : activePoll;
  });
  readonly peekSnapshot = this.snapshot;
  /** Display names for named-poll voter lists (speakers + listeners). */
  readonly pollVoterNames = computed<ReadonlyMap<string, string>>(() => {
    const names = new Map<string, string>();
    for (const person of [...this.speakers(), ...this.listeners()]) {
      names.set(person.id, person.name);
    }
    return names;
  });
  /** Ticking server clock for the poll deadline countdown. */
  readonly pollServerNowMs = computed(() => this.now() + this.activityServerOffset());

  readonly microMicEnabled = computed(() => this.snapshot()?.microMicEnabled ?? false);
  readonly hasActiveCards = computed(() => Boolean(this.activity() || this.visiblePoll()));
  readonly hasTwoActiveCards = computed(() => Boolean(this.activity() && this.visiblePoll()));
  readonly hasGamificationData = computed(() => this.snapshot()?.gamification != null);
  readonly showStandingsButton = computed(() => {
    const type = this.activity()?.type;
    return (
      this.hasGamificationData() ||
      type === 'QUIZ_ROUND' ||
      type === 'WORD_CHALLENGE' ||
      type === 'TWO_TRUTHS' ||
      type === 'FINISH_SENTENCE'
    );
  });
  readonly effectiveCardsCollapsed = computed(() => {
    if (this.cardsCollapsed()) return true;
    const keepWordBoard =
      this.activity()?.type === 'WORD_CHALLENGE' &&
      this.effectiveMobileCardFocus() === 'activity';
    return !keepWordBoard && (this.keyboardOpen() || this.chatScrolled());
  });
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
    () =>
      this.canSendChat() &&
      this.isCurrentUserStoryTurn() &&
      this.activity()?.status !== 'COMPLETED',
  );
  readonly storyStatus = computed(() =>
    this.activity()?.type === 'FINISH_SENTENCE' ? (this.activity()?.status ?? 'ACTIVE') : 'ACTIVE',
  );
  readonly canFinishStory = computed(() => {
    const active = this.activity();
    return Boolean(
      this.isHost() &&
      active?.type === 'FINISH_SENTENCE' &&
      active.status !== 'COMPLETED' &&
      (active.storyLines?.length ?? 0) > 0,
    );
  });
  readonly isStoryContributor = computed(() => {
    const active = this.activity();
    const myId = this.currentUserId();
    return Boolean(
      active?.type === 'FINISH_SENTENCE' &&
      myId &&
      (active.authorId === myId || (active.storyLines ?? []).some((line) => line.userId === myId)),
    );
  });
  readonly myStoryConsent = computed<StoryConsent | null>(() => {
    const active = this.activity();
    if (active?.type !== 'FINISH_SENTENCE') return null;
    return active.storyConsents?.[this.currentUserId()] ?? null;
  });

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
    return active.type === 'QUIZ_ROUND' ? active.startedAt + 15_000 : null;
  });
  readonly showActivityTimer = computed(() => {
    const active = this.activity();
    if (!active || this.activityDeadline() === null) return false;
    if (active.type === 'QUIZ_ROUND' && this.isQuizRevealed()) return false;
    if (active.type === 'TWO_TRUTHS' && this.isTruthsRevealed()) return false;
    if (active.type === 'WORD_CHALLENGE' && this.isWordChallengeRevealed()) return false;
    return true;
  });
  readonly activitySeconds = computed(() => {
    const deadline = this.activityDeadline();
    if (deadline === null) return null;
    return Math.max(0, Math.ceil((deadline - (this.now() + this.activityServerOffset())) / 1000));
  });
  readonly activityProgressPercent = computed(() => {
    const active = this.activity();
    const deadline = this.activityDeadline();
    if (!active || deadline === null) return null;
    const totalMs = Math.max(1000, deadline - active.startedAt);
    const remainingMs = Math.max(0, deadline - (this.now() + this.activityServerOffset()));
    return Math.max(0, Math.min(100, Math.round((remainingMs / totalMs) * 100)));
  });
  readonly isActivityWrapUp = computed(
    () => this.activityDeadline() !== null && this.activitySeconds() === 0,
  );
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
    return this.resolvePersonName(inviterId) ?? 'A moderator';
  });

  readonly myMicroMic = computed(
    () =>
      this.speakers().find((speaker) => speaker.isYou && speaker.seatMode === 'MICRO_MIC') ?? null,
  );
  readonly microMicSeconds = computed(() => this.remaining(this.myMicroMic()?.softExpiresAt));

  /** My place in the hand-raise queue, if I am waiting for a turn. */
  readonly myQueuePosition = computed<number | null>(() => {
    const myId = this.currentUserId();
    if (!myId || this.isCurrentUserOnStage()) return null;
    const me = this.listeners().find((listener) => listener.id === myId);
    const request = me?.stageRequest;
    return request?.kind === 'handRaised' || request?.kind === 'handRaisedAndInvited'
      ? request.queuePosition
      : null;
  });

  /** Who is on a 30s mic right now (not me), with their countdown. */
  readonly nowSpeakingMicroMic = computed(() => {
    const speaker = this.speakers().find((s) => s.seatMode === 'MICRO_MIC' && !s.isYou) ?? null;
    return speaker ? { speaker, secondsLeft: this.remaining(speaker.softExpiresAt) } : null;
  });

  /** My server-side queue entry (intent/mode), if I am waiting. */
  readonly myQueueInfo = computed(() => {
    const myId = this.currentUserId();
    const request = this.listeners().find((l) => l.id === myId)?.stageRequest;
    return request?.kind === 'handRaised' || request?.kind === 'handRaisedAndInvited'
      ? (request.queue ?? null)
      : null;
  });

  /** First person waiting in the hand-raise queue (not me), with shared intent/mode. */
  readonly upNextInQueue = computed(() => {
    const myId = this.currentUserId();
    let best: {
      name: string;
      position: number;
      intentLabel: string | null;
      requestedMode: 'STANDARD' | 'MICRO_MIC' | null;
    } | null = null;
    for (const listener of this.listeners()) {
      if (listener.id === myId) continue;
      const request = listener.stageRequest;
      if (request?.kind !== 'handRaised' && request?.kind !== 'handRaisedAndInvited') continue;
      if (!best || request.queuePosition < best.position) {
        best = {
          name: listener.name,
          position: request.queuePosition,
          // Server only sends intent when that user opted in (or to moderators).
          intentLabel: this.intentLabel(request.queue?.intent),
          requestedMode: request.queue?.requestedMode ?? null,
        };
      }
    }
    return best;
  });

  readonly showTurnStatusStrip = computed(
    () => this.myQueuePosition() !== null || this.nowSpeakingMicroMic() !== null,
  );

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

  readonly nextChainSpeaker = computed(() => {
    const active = this.activity();
    if (!active || (active.type !== 'HOT_SEAT' && active.type !== 'FINISH_SENTENCE')) return null;
    return pickNextChainSpeaker(
      this.speakers(),
      this.activeTurnSpeaker()?.id ?? active.speakerUserId,
    );
  });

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
    return {
      lineCount: source?.lineCount ?? 0,
      targetBeats: source?.targetBeats ?? 0,
      progressPercent: source?.progressPercent ?? 0,
      goalReached: source?.goalReached ?? false,
      contributorCount: source?.contributorCount ?? 0,
      contributors: (source?.contributors ?? []).map((person) => ({
        key: person.userId,
        author: this.participantName(person.userId),
        lineCount: person.lineCount,
        twistCount: person.twistCount,
        points: person.points,
        isYou: person.userId === this.currentUserId(),
      })),
      totalPoints: source?.totalPoints ?? 0,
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
      active.oddExplanation ?? extractTruthsRevealExplanation(this.messages(), active.oddIndex)
    );
  });

  readonly quizOutcome = computed<QuizRoundOutcome | null>(() => {
    const active = this.activity();
    if (!active || active.type !== 'QUIZ_ROUND' || active.answerIndex == null) return null;
    const answerIndex = active.answerIndex;
    const outcome = active.outcomes?.find((item) => item.userId === this.currentUserId());
    return {
      answerIndex,
      answerText: active.options?.[answerIndex] ?? '',
      stats: active.roundSummary ?? EMPTY_ROUND_STATS,
      myGuess: this.snapshot()?.myGuess ?? null,
      isCorrect: outcome?.correct ?? null,
      elapsedSec: outcome?.elapsedSeconds ?? null,
      basePoints: outcome?.basePoints ?? 0,
      streakBonus: outcome?.streakBonus ?? 0,
      points: outcome?.points ?? 0,
      streak: outcome?.streak ?? 0,
    };
  });

  readonly quizChainCompletionMessage = computed(() => {
    const active = this.activity();
    const chain = active?.quizChain ?? this.quizChainProgress();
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
    if (!active || active.type !== 'TWO_TRUTHS' || active.oddIndex == null) return null;
    const oddIndex = active.oddIndex;
    const playerOutcome = active.outcomes?.find((item) => item.userId === this.currentUserId());
    const isAuthor = active.authorId === this.currentUserId();
    const summary = active.roundSummary ?? EMPTY_ROUND_STATS;
    return {
      role: isAuthor ? 'author' : 'guesser',
      oddIndex,
      oddStatement: active.statements?.[oddIndex] ?? '',
      totalVotes: summary.totalVotes,
      spottedCount: summary.correctCount,
      fooledCount: summary.wrongCount,
      accuracyPercent: summary.accuracyPercent,
      bluffWin: playerOutcome?.bluffWin ?? false,
      isCorrect: isAuthor ? null : (playerOutcome?.correct ?? null),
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
      quizAnsweredCount: player?.quizRoundsPlayed ?? player?.quizCorrectCount ?? 0,
      truthsPoints: player?.truthsPoints ?? 0,
      truthsStreak: player?.truthsStreak ?? 0,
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
    if (this.isWordChallengeRevealed() && active.answerText) {
      return buildWordTileGroups({
        answerText: active.answerText,
        revealAll: true,
      });
    }
    const pattern = active.wordMask;
    return pattern ? buildWordTileGroups({ hintPattern: pattern }) : [];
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
    const chain = active?.wordChain ?? this.wordChainProgress();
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
          }
        : null,
    };
  });

  readonly wordSolvers = computed<readonly WordClueSolverEntry[]>(
    () => this.wordGuessEval()?.solvers ?? [],
  );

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
      return { messageId: 'solved', outcome: 'exact' as const };
    }
    return null;
  });

  readonly wordPeekMeta = computed<WordPeekMeta | null>(() => {
    const active = this.activity();
    if (!active || active.type !== 'WORD_CHALLENGE') return null;
    const chain = active.wordChain ?? this.wordChainProgress();
    return {
      pattern: this.wordHintPattern(),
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

  readonly wordBoardDirection = computed<'ltr' | 'rtl'>(() => {
    const active = this.activity();
    if (!active || active.type !== 'WORD_CHALLENGE') return 'ltr';
    return textDirection(
      `${active.answerText ?? ''} ${active.wordMask ?? ''} ${active.prompt ?? ''}`,
    );
  });

  readonly activityStatusCue = computed(() => {
    const active = this.activity();
    if (!active) return null;
    const chain = active.quizChain ?? this.quizChainProgress();
    const wordChain = active.wordChain ?? this.wordChainProgress();
    const isRevealed =
      active.type === 'QUIZ_ROUND'
        ? this.isQuizRevealed()
        : active.type === 'WORD_CHALLENGE'
          ? this.isWordChallengeRevealed()
          : active.type === 'TWO_TRUTHS'
            ? this.isTruthsRevealed()
            : false;
    const activeSpeaker = this.activeTurnSpeaker() ?? this.chainSpeaker();
    const nextSpeaker = this.nextChainSpeaker();
    const isAuthor = Boolean(this.currentUserId() && active.authorId === this.currentUserId());
    return deriveActivityStatusCue({
      activity: active,
      isHostOrModerator: this.canModerate(),
      isRevealed,
      autopilotActive: this.autopilotActive(),
      myGuess: this.snapshot()?.myGuess ?? null,
      totalVotes: this.activityTotalVotes(),
      chainRemainingCount:
        active.type === 'QUIZ_ROUND'
          ? (chain?.remainingCount ?? 0)
          : active.type === 'WORD_CHALLENGE'
            ? (wordChain?.remainingCount ?? 0)
            : 0,
      chainTotalCount:
        active.type === 'QUIZ_ROUND'
          ? (chain?.totalCount ?? 1)
          : active.type === 'WORD_CHALLENGE'
            ? (wordChain?.totalCount ?? 1)
            : 1,
      isAuthor,
      hasSolvedWord: this.hasCurrentUserSolvedWord(),
      wordSolversCount: this.wordSolvers().length,
      canContributeStory: this.canContributeStory(),
      storyLineSubmitted: Boolean(active.storyLineSubmitted),
      storyLineCount: this.storySummary().lineCount,
      storyTargetBeats: this.storySummary().targetBeats || 5,
      isMyTurn: this.isMyHotSeatTurn(),
      activeSpeakerName: activeSpeaker
        ? activeSpeaker.id === this.currentUserId()
          ? 'You'
          : activeSpeaker.name
        : null,
      nextSpeakerName:
        nextSpeaker && nextSpeaker.id !== activeSpeaker?.id
          ? nextSpeaker.id === this.currentUserId()
            ? 'You'
            : nextSpeaker.name
          : null,
      canSubmitTruths: this.canModerate() || this.isCurrentUserOnStage(),
    });
  });

  readonly showBarActions = computed(() => this.canModerate());

  readonly showLauncherBar = computed(() => {
    if (this.showBarActions()) {
      return true;
    }
    return (
      (this.isCurrentUserOnStage() && !this.activity()) ||
      (this.canJoinMicroMic() && !this.isCurrentUserOnStage())
    );
  });

  readonly hasVisibleEngagementContent = computed(
    () => this.showLauncherBar() || this.hasActiveCards(),
  );

  constructor() {
    let synchronizedTimerKey: string | null | undefined;
    let previousActivity: RoomActivity | null | undefined;
    let previousSoundState: {
      readonly id: string | null;
      readonly type: RoomActivity['type'] | null;
      readonly speakerId: string | null;
      readonly revealed: boolean;
      readonly wordSolved: boolean;
    } | null = null;
    const pendingResults = new Map<string, RoomActivity>();
    let requestedRecommendedMode: EngagementSuggestionMode | null = null;

    this.autopilot.bind({
      snapshot: this.snapshot,
      activity: this.activity,
      visiblePoll: this.visiblePoll,
      canModerate: this.canModerate,
      isHost: this.isHost,
      autopilotActive: this.autopilotActive,
      totalPeopleInRoom: this.totalPeopleInRoom,
      activityTotalVotes: this.activityTotalVotes,
      speakers: this.speakers,
      activeTurnSpeaker: this.activeTurnSpeaker,
      chainSpeaker: this.chainSpeaker,
      nextChainSpeaker: this.nextChainSpeaker,
      storyEntriesCount: computed(() => this.storyEntries().length),
      wordSolversCount: computed(() => this.wordSolvers().length),
      isTruthsRevealed: this.isTruthsRevealed,
      isWordChallengeRevealed: this.isWordChallengeRevealed,
      wordChainRemaining: computed(
        () => (this.activity()?.wordChain ?? this.wordChainProgress())?.remainingCount ?? 0,
      ),
      activityServerOffset: this.activityServerOffset,
      pollAutoCloseMs: this.pollAutoCloseMs,
      truthsAutoRevealMs: this.truthsAutoRevealMs,
      wordHintDelayMs: this.wordHintDelayMs,
      wordAutoRevealAfterSolveMs: this.wordAutoRevealAfterSolveMs,
      wordChainAdvanceDelayMs: this.wordChainAdvanceDelayMs,
      storyTurnAutoAdvanceMs: this.storyTurnAutoAdvanceMs,
      closedPollAutoDismissMs: this.closedPollAutoDismissMs,
      onClosePoll: (pollId) => this.closePoll.emit(pollId),
      onDismissClosedPoll: (pollId) => this.dismissPoll(pollId),
      onNextTurn: (activityId, expectedTurn, speakerUserId) =>
        this.nextTurn.emit({
          activityId,
          expectedTurn,
          ...(speakerUserId ? { speakerUserId } : {}),
        }),
      onRevealChoiceGame: (activityId) => this.onRevealTruths(activityId),
      onRevealWordChallenge: (activityId) => this.revealActivity.emit(activityId),
      onRevealNextWordLetter: () => this.revealNextWordLetter(),
      onAdvanceWordChain: () => this.advanceWordChain.emit(),
    });

    effect(() => {
      if (!this.snapshot()) return;

      const active = this.activity();
      const isQuiz = active?.type === 'QUIZ_ROUND';
      const isTruths = active?.type === 'TWO_TRUTHS';
      const isWordChallenge = active?.type === 'WORD_CHALLENGE';
      const revealed = isQuiz
        ? this.isQuizRevealed()
        : isTruths
          ? this.isTruthsRevealed()
          : isWordChallenge
            ? this.isWordChallengeRevealed()
            : false;
      const wordSolved = isWordChallenge && this.hasCurrentUserSolvedWord();
      const current: NonNullable<typeof previousSoundState> = {
        id: active?.id ?? null,
        type: active?.type ?? null,
        speakerId: active?.type === 'FINISH_SENTENCE' ? (active.speakerUserId ?? null) : null,
        revealed,
        wordSolved,
      };

      const previous = previousSoundState;
      previousSoundState = current;
      if (!previous || !active) return;

      if (current.id !== previous.id) return;

      if (
        active.type === 'FINISH_SENTENCE' &&
        previous.type === 'FINISH_SENTENCE' &&
        current.speakerId &&
        previous.speakerId &&
        current.speakerId !== previous.speakerId
      ) {
        untracked(() => this.soundEffects.playStoryTurnPassed());
      }

      if (isQuiz && revealed && !previous.revealed) {
        untracked(() => this.soundEffects.playAnswerReveal(this.quizOutcome()?.isCorrect ?? null));
      } else if (isTruths && revealed && !previous.revealed) {
        untracked(() =>
          this.soundEffects.playAnswerReveal(this.truthsOutcome()?.isCorrect ?? null),
        );
      } else if (isWordChallenge && wordSolved && !previous.wordSolved) {
        untracked(() => this.soundEffects.playAnswerReveal(true));
      } else if (
        isWordChallenge &&
        revealed &&
        !previous.revealed &&
        !wordSolved &&
        !previous.wordSolved
      ) {
        untracked(() => this.soundEffects.playAnswerReveal(null));
      }
    });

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
      const timerKey = active ? `${active.id}:${active.startedAt}:${active.endsAt ?? ''}` : null;
      if (timerKey === synchronizedTimerKey) return;
      synchronizedTimerKey = timerKey;
      this.activityServerOffset.set(state.serverNow - receivedAt);
    });

    effect(() => {
      const state = this.snapshot();
      if (!state) return;
      const active = state.activity ?? null;
      if (previousActivity === undefined) {
        previousActivity = active;
        return;
      }

      const previous = previousActivity;
      previousActivity = active;
      if (active !== null) {
        pendingResults.clear();
        return;
      }

      if (previous) {
        const continuedQuizChain =
          previous.type === 'QUIZ_ROUND' && (previous.quizChain?.remainingCount ?? 0) > 0;
        const continuedWordChain =
          previous.type === 'WORD_CHALLENGE' && (previous.wordChain?.remainingCount ?? 0) > 0;
        if (
          !continuedQuizChain &&
          !continuedWordChain &&
          previous.id !== this.lastResultsActivityId
        ) {
          pendingResults.set(previous.id, previous);
        }
      }

      const latestPendingResult = [...pendingResults.entries()].at(-1);
      if (latestPendingResult && state.gamification) {
        const [activityId, endedActivity] = latestPendingResult;
        pendingResults.clear();
        const presentation = endedActivity.type === 'QUIZ_ROUND' ? 'QUIZ_RESULTS' : 'GAME_RESULTS';
        untracked(() => this.openLeaderboard(presentation, activityId, endedActivity));
      }
    });

    effect(() => {
      if (!this.hasActiveCards() && this.cardsCollapsed()) {
        this.cardsCollapsed.set(false);
        this.cardsCollapsedChange.emit(false);
      }
    });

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

    let prevActivityKey = '';
    let prevTruthsReady = false;
    let prevTruthsRevealed = false;
    let prevQuizRevealed = false;
    let prevWordChallengeRevealed = false;
    let prevPollKey = '';
    let prevInviteId = '';
    let prevMicroExpired = false;
    let prevSpeakingMicroMicId: string | undefined;
    let prevTenSecWarnedForId = '';
    let prevWrapUpForId = '';

    effect(() => {
      const announcements: string[] = [];
      const active = this.activity();
      const activeKey = active ? `${active.id}:${active.type}:${active.prompt ?? ''}` : '';
      if (active && activeKey !== prevActivityKey) {
        prevActivityKey = activeKey;
        prevTenSecWarnedForId = '';
        prevWrapUpForId = '';
        announcements.push(
          active.prompt
            ? `${this.activityLabel(active.type)}: ${active.prompt}`
            : `${this.activityLabel(active.type)} started`,
        );
      } else if (!active) {
        prevActivityKey = '';
      }

      const truthsReady = Boolean(active?.type === 'TWO_TRUTHS' && active.statements?.length);
      if (truthsReady && !prevTruthsReady) {
        announcements.push('Three statements are ready to guess.');
      }
      prevTruthsReady = truthsReady;

      const revealed = this.isTruthsRevealed();
      if (revealed && !prevTruthsRevealed && active) {
        announcements.push(`The lie was statement ${(active.oddIndex ?? 0) + 1}.`);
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
      if (activePoll && pollKey !== prevPollKey) {
        prevPollKey = pollKey;
        announcements.push(
          activePoll.status === 'CLOSED'
            ? `Poll closed: ${activePoll.question}`
            : `New poll: ${activePoll.question} Tap an option to vote.`,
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

      const speaking =
        this.showTurnStatusStrip() && !this.myMicroMic()
          ? this.nowSpeakingMicroMic()?.speaker
          : undefined;
      if (speaking && speaking.id !== prevSpeakingMicroMicId) {
        announcements.push(`${speaking.name} has the mic.`);
      }
      prevSpeakingMicroMicId = speaking?.id;

      const microExpired = Boolean(this.myMicroMic() && this.microMicSeconds() === 0);
      if (microExpired && !prevMicroExpired) {
        announcements.push('Your 30-second turn is up. Finish your thought, or add 30 seconds.');
      }
      prevMicroExpired = microExpired;

      if (announcements.length > 0) {
        this.liveAnnouncement.set(announcements.join(' '));
      }
    });

    const timer = setInterval(() => this.now.set(Date.now()), 1000);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  openStandings(): void {
    this.openLeaderboard('LIVE');
  }

  private openLeaderboard(
    presentation: RoomLeaderboardPresentation,
    activityId?: string,
    completedActivity?: RoomActivity,
  ): void {
    if (activityId && this.lastResultsActivityId === activityId) return;
    if (activityId) this.lastResultsActivityId = activityId;

    for (const dialogRef of this.dialog.openDialogs) {
      if (dialogRef.componentInstance instanceof RoomLeaderboardDialog) dialogRef.close();
    }

    const data: RoomLeaderboardDialogData = {
      snapshot: this.snapshot,
      currentUserId: this.currentUserId,
      speakers: this.speakers,
      listeners: this.listeners,
      presentation,
      ...(completedActivity ? { completedActivity } : {}),
      canChooseNextGame: this.canModerate,
      onChooseNextGame: () => this.openStudio('warmup'),
    };

    if (this.breakpoints.isMatched('(max-width: 47.99rem)')) {
      this.bottomSheet.open<RoomLeaderboardDialog, RoomLeaderboardDialogData, void>(
        RoomLeaderboardDialog,
        {
          data,
          ariaLabel: presentation === 'QUIZ_RESULTS' ? 'Quiz standings' : 'Room standings',
          autoFocus: 'dialog',
          panelClass: 'sada-room-leaderboard-sheet',
        },
      );
      return;
    }

    this.dialog.open<RoomLeaderboardDialog, RoomLeaderboardDialogData, void>(
      RoomLeaderboardDialog,
      {
        data,
        ariaLabelledBy: 'roomLeaderboardHeading',
        autoFocus: 'dialog',
        maxHeight: 'min(760px, calc(100dvh - 48px))',
        maxWidth: 'calc(100vw - 32px)',
        width: 'min(660px, calc(100vw - 32px))',
        panelClass: 'leaderboard-dialog-panel',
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

    const dialogRef = openEngagementStudio(this.dialog, this.breakpoints, {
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
      targetLanguageCode: this.targetLanguageCode,
      snapshot: this.snapshot,
      currentUserId: this.currentUserId,
      listeners: this.listeners,
      speakers: this.speakers,
      ...(preselectedListenerId ? { preselectedListenerId } : {}),
      ...(preselectedNote ? { preselectedNote } : {}),
      ...(pendingSubmitActivityId ? { pendingSubmitActivityId } : {}),
      onStartActivity: (payload) => {
        this.startActivity.emit(payload);
      },
      onStartQuizChain: (payload) => this.startQuizChain.emit(payload),
      onStartWordChain: (payload) => this.startWordChain.emit(payload),
      onSubmitStatements: (payload) => this.submitStatements.emit(payload),
      onOpenPoll: (payload) => this.openPoll.emit(payload),
      onToggleMicroMic: (enabled) => this.toggleMicroMic.emit(enabled),
      onInviteToMic: (payload) => this.inviteToMic.emit(payload),
      onPromoteMicroMic: (userId) => this.promoteMicroMic.emit(userId),
      onExtendMicroMic: (userId) => this.extendMicroMic.emit(userId),
    });
    const unregister = this.destroyRef.onDestroy(() => dialogRef.close());
    dialogRef.afterClosed().subscribe(() => unregister());
  }

  toggleAutopilot(): void {
    this.autopilotEnabled.set(!this.autopilotActive());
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
      this.startActivity.emit({
        type: 'FINISH_SENTENCE',
        stem: suggestion.text,
      });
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
      () => {
        const shell = this.hostElement.nativeElement.querySelector('.engagement-shell');
        if (shell instanceof HTMLElement) shell.focus();
      },
      { injector: this.injector },
    );
  }

  passHotSeatTo(speaker: RoomSpeaker): void {
    const active = this.activity();
    if (!active || active.type !== 'HOT_SEAT' || !this.canModerate()) return;
    this.nextTurn.emit({
      activityId: active.id,
      expectedTurn: active.turn ?? 0,
      speakerUserId: speaker.id,
    });
  }

  onSelectActivityOption(activityId: string, choice: number): void {
    const active = this.activity();
    const revealed =
      active?.type === 'QUIZ_ROUND'
        ? this.isQuizRevealed()
        : active?.type === 'TWO_TRUTHS'
          ? this.isTruthsRevealed()
          : true;
    if (
      active?.id === activityId &&
      (active.type === 'QUIZ_ROUND' || active.type === 'TWO_TRUTHS') &&
      !revealed &&
      this.snapshot()?.myGuess !== choice
    ) {
      untracked(() => this.soundEffects.playAnswerSubmitted());
    }
    this.guess.emit({ activityId, choice });
  }

  onSubmitWordGuess(guess: string, activityId: string, startedAt: number): void {
    const active = this.activity();
    if (
      guess.trim() &&
      active?.type === 'WORD_CHALLENGE' &&
      active.id === activityId &&
      active.startedAt === startedAt &&
      !this.isWordChallengeRevealed() &&
      this.canSendChat() &&
      !this.isWordAuthor() &&
      !this.hasCurrentUserSolvedWord()
    ) {
      untracked(() => this.soundEffects.playAnswerSubmitted());
      this.submitWordGuess.emit(guess);
    }
  }

  onRevealTruths(activityId: string): void {
    this.revealActivity.emit(activityId);
  }

  confirmWordReveal(): void {
    const active = this.activity();
    const dialogId = 'reveal-word-answer';
    if (
      active?.type !== 'WORD_CHALLENGE' ||
      !this.canModerate() ||
      this.isWordChallengeRevealed() ||
      this.dialog.getDialogById(dialogId)
    ) return;

    this.dialog
      .open<ConfirmActionDialog, ConfirmActionDialogData, boolean>(ConfirmActionDialog, {
        id: dialogId,
        autoFocus: 'first-tabbable',
        data: {
          title: 'Reveal the answer?',
          message: 'This shows the word to everyone and ends guessing for this round.',
          confirmLabel: 'Reveal answer',
        },
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmed) => {
        const current = this.activity();
        if (
          confirmed &&
          current?.type === 'WORD_CHALLENGE' &&
          current.id === active.id &&
          current.startedAt === active.startedAt &&
          this.canModerate() &&
          !this.isWordChallengeRevealed()
        ) this.revealActivity.emit(active.id);
      });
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

  private participantName(userId: string): string {
    if (userId === this.currentUserId()) return 'You';
    return this.resolvePersonName(userId) ?? 'Player';
  }

  private resolvePersonName(userId: string | null | undefined): string | null {
    if (!userId) return null;
    return (
      this.speakers().find((s) => s.id === userId)?.name ??
      this.listeners().find((l) => l.id === userId)?.name ??
      null
    );
  }

  private remaining(expiresAt: number | null | undefined): number | null {
    if (expiresAt == null) return null;
    return Math.max(0, Math.ceil((expiresAt - (this.now() + this.serverOffset())) / 1000));
  }
}
