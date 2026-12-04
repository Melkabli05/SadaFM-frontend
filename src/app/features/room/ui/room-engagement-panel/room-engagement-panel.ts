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
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import type {
  BackendReaction,
  EngagementMode,
  EngagementSnapshot,
  PollChoice,
  RoomMicInvite,
} from '../../../../shared/models/voice-room.model';
import { AnimatedEmoji } from '../../../../shared/ui/animated-emoji/animated-emoji';
import type {
  DiscussionMessage,
  MicroMicIntent,
  RoomListener,
  RoomSpeaker,
} from '../../models/live-room.model';
import type { EngagementSuggestion } from '../../models/engagement-suggestion.model';
import {
  applyStoryTwist,
  extractStoryChainEntries,
  extractTruthsRevealExplanation,
  getSmartEngagementSuggestions,
  pickNextChainSpeaker,
  STORY_TWIST_STARTERS,
} from '../../utils/room-engagement-suggestions';
import type { EngagementSuggestionFetchOptions } from '../../data-access/engagement-suggestions-api';
import {
  type EngagementStudioTab,
  openEngagementStudio,
  type StartActivityRequest,
  type StartQuizChainRequest,
} from '../room-engagement-dialog/room-engagement-dialog';
import { EngagementIcon } from '../engagement-icon/engagement-icon';
import { RoomEngagementPeek } from '../room-engagement-peek/room-engagement-peek';

const QUICK_REACTIONS: readonly {
  readonly code: BackendReaction;
  readonly emoji: string;
  readonly label: string;
}[] = [
  { code: 'FIRE', emoji: '🔥', label: 'Fire!' },
  { code: 'CLAP', emoji: '👏', label: 'Love it' },
  { code: 'WOW', emoji: '😮', label: 'Whoa' },
  { code: 'LAUGH', emoji: '😂', label: 'Haha' },
];

const MICRO_MIC_INTENTS: readonly {
  readonly id: MicroMicIntent;
  readonly label: string;
}[] = [
  { id: 'question', label: 'Question' },
  { id: 'pronunciation', label: 'Pronunciation' },
  { id: 'one-liner', label: 'Quick take' },
];

@Component({
  selector: 'app-room-engagement-panel',
  imports: [
    AnimatedEmoji,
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
  readonly remoteSuggestions = input<readonly EngagementSuggestion[]>([]);
  readonly remoteSuggestionsLoading = input(false);
  readonly roomTopic = input('');
  readonly practiseLang = input('');
  readonly keyboardOpen = input(false);
  readonly chatScrolled = input(false);
  readonly externalPeekHost = input(false);
  readonly quietSparkDelayMs = input(4_000);
  readonly quizChainProgress = input<{
    readonly currentNumber: number;
    readonly totalCount: number;
    readonly remainingCount: number;
    readonly categoryLabel: string;
  } | null>(null);

  readonly startActivity = output<StartActivityRequest>();
  readonly startQuizChain = output<StartQuizChainRequest>();
  readonly advanceQuizChain = output<void>();
  readonly endQuizChain = output<void>();
  readonly requestSuggestions = output<EngagementSuggestionFetchOptions | undefined>();
  readonly revealActivity = output<string>();
  readonly nextTurn = output<string>();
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
  readonly nominateSpeaker = output<RoomSpeaker>();
  readonly sendQuickReaction = output<BackendReaction>();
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
  readonly liveAnnouncement = signal('');

  private readonly dismissedPollId = signal<string | null>(null);
  private readonly serverOffset = signal(0);
  private readonly quietSince = signal<number | null>(null);
  private readonly hotSeatSpeakerOverride = signal<{
    readonly activityId: string;
    readonly speakerId: string;
  } | null>(null);
  private readonly storedExplanations = signal<ReadonlyMap<string, string>>(new Map());
  private readonly pendingStartExplanation = signal<string | null>(null);
  private readonly pendingRevealActivityId = signal<string | null>(null);

  readonly quickReactions = QUICK_REACTIONS;
  readonly microMicIntents = MICRO_MIC_INTENTS;
  readonly storyTwistStarters = STORY_TWIST_STARTERS;
  readonly activity = computed(() => this.snapshot()?.activity ?? null);
  readonly poll = computed(() => this.snapshot()?.poll ?? null);
  readonly visiblePoll = computed(() => {
    const activePoll = this.poll();
    return activePoll?.status === 'CLOSED' && this.dismissedPollId() === activePoll.id
      ? null
      : activePoll;
  });

  readonly localReactionCounts = linkedSignal<
    string,
    Partial<Record<BackendReaction, number>>
  >({
    source: () => `${this.activity()?.id ?? ''}:${this.visiblePoll()?.id ?? ''}`,
    computation: () => ({}),
  });
  readonly activePulseReaction = linkedSignal<string, BackendReaction | null>({
    source: () => `${this.activity()?.id ?? ''}:${this.visiblePoll()?.id ?? ''}`,
    computation: () => null,
  });
  private reactionPulseTimer: ReturnType<typeof setTimeout> | null = null;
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

  readonly someoneSpeaking = computed(() => this.speakers().some((speaker) => speaker.speaking));
  readonly totalPeopleInRoom = computed(() => this.speakers().length + this.listeners().length);

  readonly showQuietSpark = computed(() => {
    if (!this.canModerate() || this.sparkDismissed()) return false;
    if (this.activity() || this.poll() || this.keyboardOpen()) return false;
    if (this.totalPeopleInRoom() < 2) return false;
    const since = this.quietSince();
    if (since === null) return false;
    const delay = this.quietSparkDelayMs();
    return delay <= 0 || this.now() - since >= delay;
  });

  readonly activitySeconds = computed(() => this.remaining(this.activity()?.endsAt));
  readonly activityProgressPercent = computed(() => {
    const active = this.activity();
    if (!active?.endsAt) return null;
    const totalMs = Math.max(1000, active.endsAt - active.startedAt);
    const remainingMs = Math.max(0, active.endsAt - (this.now() + this.serverOffset()));
    return Math.max(0, Math.min(100, Math.round((remainingMs / totalMs) * 100)));
  });
  readonly isActivityWrapUp = computed(() => {
    const active = this.activity();
    return Boolean(active?.endsAt && this.activitySeconds() === 0);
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
    const explicitId = active.speakerUserId;
    if (explicitId) {
      const explicit = list.find((s) => s.id === explicitId);
      if (explicit) return explicit;
    }

    if (active.type === 'HOT_SEAT') {
      const override = this.hotSeatSpeakerOverride();
      if (override && override.activityId === active.id) {
        const overridden = list.find((s) => s.id === override.speakerId);
        if (overridden) return overridden;
      }
      const speakingNow = list.find((s) => s.speaking && !s.muted && !s.reconnecting);
      if (speakingNow) return speakingNow;
      if (active.authorId) {
        const author = list.find((s) => s.id === active.authorId);
        if (author) return author;
      }
      return list[0] ?? null;
    }

    return null;
  });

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

  readonly storyEntries = computed(() => extractStoryChainEntries(this.messages()));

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
      extractTruthsRevealExplanation(this.messages(), active.oddIndex) ??
      this.storedExplanations().get(active.id) ??
      this.pendingStartExplanation()
    );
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

  readonly showLauncherBar = computed(
    () =>
      this.canModerate() ||
      (!this.canModerate() && this.isCurrentUserOnStage() && !this.activity()) ||
      (this.canJoinMicroMic() && !this.isCurrentUserOnStage()),
  );

  constructor() {
    effect(() => {
      const state = this.snapshot();
      if (state) this.serverOffset.set(state.serverNow - Date.now());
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

    // Track quiet stage periods cleanly for optional 1-tap Spark suggestion.
    effect(() => {
      const isQuietCandidate =
        this.canModerate() &&
        !this.activity() &&
        !this.poll() &&
        !this.someoneSpeaking() &&
        this.totalPeopleInRoom() >= 2;
      if (!isQuietCandidate) {
        this.quietSince.set(null);
        if (this.activity() || this.poll()) {
          this.sparkDismissed.set(false);
        }
        return;
      }
      if (this.quietSince() === null) {
        this.quietSince.set(Date.now());
        this.now.set(Date.now());
      }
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
          announcements.push('10 seconds left on the current turn.');
        } else if (secs === 0 && prevWrapUpForId !== active.id) {
          prevWrapUpForId = active.id;
          announcements.push('Time is up — wrap up your thought.');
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
      if (this.reactionPulseTimer) clearTimeout(this.reactionPulseTimer);
    });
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
      remoteSuggestions: this.remoteSuggestions,
      remoteSuggestionsLoading: this.remoteSuggestionsLoading,
      onLoadSuggestions: (options) => this.requestSuggestions.emit(options),
      roomTitle: this.roomTitle,
      roomTopic: this.roomTopic,
      practiseLang: this.practiseLang,
      snapshot: this.snapshot,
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

  rerollSmartSpark(): void {
    const deck = this.smartSuggestions().sparkDeck;
    if (deck.length > 1) {
      this.sparkIndex.update((idx) => (idx + 1) % deck.length);
    }
  }

  launchSmartSpark(): void {
    const spark = this.activeSmartSpark();
    this.sparkDismissed.set(true);
    if (spark.mode === 'POLL' && spark.poll) {
      this.openPoll.emit({
        question: spark.poll.question,
        optionA: spark.poll.optionA,
        optionB: spark.poll.optionB,
      });
      return;
    }
    if (spark.mode === 'FINISH_SENTENCE') {
      this.startActivity.emit({
        type: 'FINISH_SENTENCE',
        stem: spark.stem ?? spark.preview,
      });
      return;
    }
    this.startActivity.emit({
      type: 'HOT_SEAT',
      prompt: spark.prompt ?? spark.preview,
      ...(this.isHost() && spark.durationSeconds ? { durationSeconds: spark.durationSeconds } : {}),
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
    this.hotSeatSpeakerOverride.set({ activityId: active.id, speakerId: speaker.id });
    const durationMs = active.endsAt ? active.endsAt - active.startedAt : 120_000;
    const durationSeconds = Math.max(30, Math.round(durationMs / 1000));
    this.startActivity.emit({
      type: 'HOT_SEAT',
      prompt: active.prompt ?? '',
      speakerUserId: speaker.id,
      ...(this.isHost() ? { durationSeconds } : {}),
    });
  }

  onRevealTruths(activityId: string): void {
    this.pendingRevealActivityId.set(activityId);
    this.revealActivity.emit(activityId);
  }

  useStoryTwist(twist: string): void {
    this.storyDraft.set(applyStoryTwist(this.storyDraft(), twist));
    const inputEl = this.hostElement.nativeElement.querySelector(
      '#storyChainInput',
    ) as HTMLInputElement | null;
    inputEl?.focus();
  }

  submitStoryLine(event?: Event): void {
    event?.preventDefault();
    const cleaned = this.storyDraft().trim();
    if (!cleaned || !this.canSendChat()) return;
    this.appendStoryLine.emit(cleaned);
    this.storyDraft.set('');
  }

  triggerQuickReaction(code: BackendReaction): void {
    this.localReactionCounts.update((counts) => ({
      ...counts,
      [code]: (counts[code] ?? 0) + 1,
    }));
    this.activePulseReaction.set(code);
    if (this.reactionPulseTimer) clearTimeout(this.reactionPulseTimer);
    this.reactionPulseTimer = setTimeout(() => {
      if (this.activePulseReaction() === code) {
        this.activePulseReaction.set(null);
      }
    }, 1200);
    this.sendQuickReaction.emit(code);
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
