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
  untracked,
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
import { quizChainItemFromPreset } from '../../utils/engagement-categories';
import {
  applyStoryTwist,
  extractStoryChainEntries,
  extractTruthsRevealExplanation,
  getSmartEngagementSuggestions,
  getSmartStoryContinuations,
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
  readonly quietSparkDelayMs = input(16_000);
  readonly quizAutoRevealMs = input(18_000);
  readonly truthsAutoRevealMs = input(22_000);
  readonly pollAutoCloseMs = input(45_000);
  readonly quizChainAdvanceDelayMs = input(4_500);
  readonly storyTurnAutoAdvanceMs = input(20_000);
  readonly autoArchiveDelayMs = input(9_000);
  readonly autopilotDefault = input(true);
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
  readonly activityArchived = output<string>();

  readonly now = signal(Date.now());
  readonly cardsCollapsed = signal(false);
  readonly sparkDismissed = signal(false);
  readonly sparkIndex = signal(0);
  readonly mobileCardFocus = signal<'activity' | 'poll'>('activity');
  readonly storyDraft = signal('');
  readonly liveAnnouncement = signal('');
  readonly autopilotPaused = signal(false);
  readonly autopilotActive = computed(() => this.autopilotDefault() && !this.autopilotPaused());

  private readonly dismissedPollId = signal<string | null>(null);
  private readonly autoArchivedActivityId = signal<string | null>(null);
  readonly archivingActivityId = signal<string | null>(null);
  readonly archivingPollId = signal<string | null>(null);
  private readonly serverOffset = signal(0);
  private readonly quietSince = signal<number | null>(null);
  private readonly lastSpeechAt = signal<number | null>(null);
  private readonly autoActedKeys = new Set<string>();
  private readonly stateObservedAt = new Map<string, number>();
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
  readonly rawActivity = computed(() => this.snapshot()?.activity ?? null);
  readonly activity = computed(() => {
    const active = this.rawActivity();
    if (!active) return null;
    return this.autoArchivedActivityId() === active.id ? null : active;
  });
  readonly poll = computed(() => this.snapshot()?.poll ?? null);
  readonly visiblePoll = computed(() => {
    const activePoll = this.poll();
    return activePoll?.status === 'CLOSED' && this.dismissedPollId() === activePoll.id
      ? null
      : activePoll;
  });
  readonly peekSnapshot = computed(() => {
    const snap = this.snapshot();
    if (!snap) return null;
    if (snap.activity?.id && this.autoArchivedActivityId() === snap.activity.id) {
      return { ...snap, activity: null };
    }
    return snap;
  });

  readonly localReactionCounts = linkedSignal<string, Partial<Record<BackendReaction, number>>>({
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
  readonly isFinishedRound = computed(() => {
    const active = this.activity();
    if (!active) return false;
    if (active.type === 'TWO_TRUTHS' && this.isTruthsRevealed()) return true;
    if (active.type === 'WORD_CHALLENGE' && this.isWordChallengeRevealed()) return true;
    if (
      active.type === 'QUIZ_ROUND' &&
      this.isQuizRevealed() &&
      (this.quizChainProgress()?.remainingCount ?? 0) === 0
    ) {
      return true;
    }
    return false;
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

  readonly showLauncherBar = computed(() => {
    if (this.canModerate()) {
      return !this.isLivelyConversation();
    }
    return (
      (this.isCurrentUserOnStage() && !this.activity()) ||
      (this.canJoinMicroMic() && !this.isCurrentUserOnStage())
    );
  });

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

    // Reset archive state when a brand new activity ID arrives or clears.
    effect(() => {
      const raw = this.rawActivity();
      const archivedId = untracked(() => this.autoArchivedActivityId());
      if (archivedId && (!raw || raw.id !== archivedId)) {
        untracked(() => this.autoArchivedActivityId.set(null));
      }
      const fadingId = untracked(() => this.archivingActivityId());
      if (fadingId && (!raw || raw.id !== fadingId)) {
        untracked(() => this.archivingActivityId.set(null));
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

    // Track lively speech vs quiet stage periods for hiding/resurfacing launch tools.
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

    // Autopilot 1: Poll auto-close (all voted or timeout) & closed poll ~9s auto-archive.
    effect((onCleanup) => {
      const activePoll = this.visiblePoll();
      if (!activePoll) {
        untracked(() => this.archivingPollId.set(null));
        return;
      }
      if (!this.autopilotActive()) return;

      const observedAt = this.observeStateTimestamp(`poll:${activePoll.id}:${activePoll.status}`);
      if (activePoll.status === 'OPEN') {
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
        return;
      }

      if (activePoll.status === 'CLOSED') {
        const elapsed = Date.now() - observedAt;
        const archiveDelay = Math.max(400, this.autoArchiveDelayMs() - elapsed);
        const fadeTimer = setTimeout(
          () => this.archivingPollId.set(activePoll.id),
          Math.max(0, archiveDelay - 350),
        );
        const archiveTimer = setTimeout(() => {
          this.archivingPollId.set(null);
          this.dismissedPollId.set(activePoll.id);
          this.pollDismissed.emit(activePoll.id);
          this.liveAnnouncement.set('Poll results moved to recap.');
        }, archiveDelay);
        onCleanup(() => {
          clearTimeout(fadeTimer);
          clearTimeout(archiveTimer);
        });
      }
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

        const targetClientMs = active.endsAt - untracked(() => this.serverOffset()) + 1_500;
        const delay = Math.max(1_500, targetClientMs - Date.now()) + stagger;
        const turnTimer = setTimeout(() => {
          if (this.autoActedKeys.has(actionKey)) return;
          this.autoActedKeys.add(actionKey);
          this.passHotSeatTo(next);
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
                active.endsAt - untracked(() => this.serverOffset()) + 1_500 - Date.now(),
              )
            : Math.max(1_000, this.storyTurnAutoAdvanceMs());
        const storyTimer = setTimeout(() => {
          if (this.autoActedKeys.has(actionKey)) return;
          this.autoActedKeys.add(actionKey);
          this.nextTurn.emit(active.id);
        }, delay + stagger);
        onCleanup(() => clearTimeout(storyTimer));
      }
    });

    // Autopilot 3: Quiz/Two-Truths auto-reveal, Quiz chain auto-advance, and finished-round ~9s archive.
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

      if ((isUnrevealedQuiz || isUnrevealedTruths) && this.canModerate()) {
        const actionKey = `reveal:${active.id}`;
        if (this.autoActedKeys.has(actionKey)) return;

        const people = this.totalPeopleInRoom();
        const expectedVoters = isUnrevealedQuiz
          ? people
          : Math.max(0, people - (active.authorId ? 1 : 0));
        const allVoted =
          people >= 2 && expectedVoters >= 1 && this.activityTotalVotes() >= expectedVoters;
        const offset = untracked(() => this.serverOffset());
        const fallbackMs = isUnrevealedQuiz ? this.quizAutoRevealMs() : this.truthsAutoRevealMs();
        const deadlineMs =
          active.endsAt != null
            ? active.endsAt - offset + 1_000
            : active.startedAt - offset + fallbackMs;
        const delay = (allVoted ? 1_500 : Math.max(1_000, deadlineMs - Date.now())) + stagger;

        const revealTimer = setTimeout(() => {
          if (this.autoActedKeys.has(actionKey)) return;
          this.autoActedKeys.add(actionKey);
          this.onRevealTruths(active.id);
        }, delay);
        onCleanup(() => clearTimeout(revealTimer));
        return;
      }

      const chainRemaining = this.quizChainProgress()?.remainingCount ?? 0;
      if (active.type === 'QUIZ_ROUND' && this.isQuizRevealed() && chainRemaining > 0) {
        if (!this.canModerate()) return;
        const actionKey = `advance:${active.id}`;
        if (this.autoActedKeys.has(actionKey)) return;

        const observedAt = this.observeStateTimestamp(`quizRevealed:${active.id}`);
        const delay =
          Math.max(500, this.quizChainAdvanceDelayMs() - (Date.now() - observedAt)) + stagger;
        const advanceTimer = setTimeout(() => {
          if (this.autoActedKeys.has(actionKey)) return;
          this.autoActedKeys.add(actionKey);
          this.advanceQuizChain.emit();
        }, delay);
        onCleanup(() => clearTimeout(advanceTimer));
        return;
      }

      if (this.isFinishedRound()) {
        const observedAt = this.observeStateTimestamp(`finished:${active.id}`);
        const archiveDelay = Math.max(400, this.autoArchiveDelayMs() - (Date.now() - observedAt));
        const fadeTimer = setTimeout(
          () => this.archivingActivityId.set(active.id),
          Math.max(0, archiveDelay - 350),
        );
        const archiveTimer = setTimeout(() => {
          this.archivingActivityId.set(null);
          this.autoArchivedActivityId.set(active.id);
          this.activityArchived.emit(active.id);
          this.liveAnnouncement.set(`${this.activityLabel(active.type)} moved to recap.`);
          const clearKey = `clear:${active.id}`;
          if (this.canModerate() && !this.autoActedKeys.has(clearKey)) {
            this.autoActedKeys.add(clearKey);
            this.clearActivity.emit();
          }
        }, archiveDelay);
        onCleanup(() => {
          clearTimeout(fadeTimer);
          clearTimeout(archiveTimer);
        });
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

  toggleAutopilot(): void {
    this.autopilotPaused.update((paused) => !paused);
  }

  launchAutoPick(): void {
    const pick = this.smartSuggestions().autoPick;
    this.sparkDismissed.set(true);
    if (pick.kind === 'QUIZ_CHAIN' && pick.quizItems && pick.quizItems.length > 0) {
      this.startQuizChain.emit({
        items: pick.quizItems.map(quizChainItemFromPreset),
        categoryLabel: pick.categoryLabel || 'Room picks',
        ...(pick.durationSeconds ? { durationSeconds: pick.durationSeconds } : {}),
      });
      return;
    }
    if (pick.kind === 'POLL' && pick.poll) {
      this.openPoll.emit({
        question: pick.poll.question,
        optionA: pick.poll.optionA,
        optionB: pick.poll.optionB,
      });
      return;
    }
    if (pick.kind === 'MICRO_MIC') {
      this.toggleMicroMic.emit(true);
      return;
    }
    if (pick.kind === 'FINISH_SENTENCE') {
      this.startActivity.emit({
        type: 'FINISH_SENTENCE',
        stem: pick.stem ?? this.smartSuggestions().finishSentenceStems[0] ?? '',
      });
      return;
    }
    this.startActivity.emit({
      type: 'HOT_SEAT',
      prompt: pick.prompt ?? this.smartSuggestions().hotSeatPrompts[0] ?? '',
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
    this.sparkDismissed.set(true);
    if (spark.mode === 'POLL' && spark.poll) {
      this.openPoll.emit({
        question: spark.poll.question,
        optionA: spark.poll.optionA,
        optionB: spark.poll.optionB,
      });
      return;
    }
    if (spark.mode === 'QUIZ_ROUND' && spark.quizItems && spark.quizItems.length > 0) {
      this.startQuizChain.emit({
        items: spark.quizItems.map(quizChainItemFromPreset),
        categoryLabel: spark.categoryLabel || 'Room picks',
        ...(spark.durationSeconds ? { durationSeconds: spark.durationSeconds } : {}),
      });
      return;
    }
    if (spark.mode === 'MICRO_MIC') {
      this.toggleMicroMic.emit(true);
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

  sendQuickStoryLine(line: string): void {
    const clean = line.trim();
    if (!clean || !this.canSendChat()) return;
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

  private remaining(expiresAt: number | null | undefined): number | null {
    if (expiresAt == null) return null;
    return Math.max(0, Math.ceil((expiresAt - (this.now() + this.serverOffset())) / 1000));
  }
}
