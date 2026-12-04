import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, computed, DestroyRef, effect, inject, input, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import type {
  EngagementMode,
  EngagementSnapshot,
  PollChoice,
  RoomMicInvite,
} from '../../../../shared/models/voice-room.model';
import type { RoomListener, RoomSpeaker } from '../../models/live-room.model';
import {
  type EngagementStudioTab,
  openEngagementStudio,
  type StartActivityRequest,
} from '../room-engagement-dialog/room-engagement-dialog';

const RING_CIRCUMFERENCE = 2 * Math.PI * 11;

@Component({
  selector: 'app-room-engagement-panel',
  imports: [MatButtonModule, MatIconModule, MatTooltipModule],
  templateUrl: './room-engagement-panel.html',
  styleUrl: './room-engagement-panel.scss',
})
export class RoomEngagementPanel {
  private readonly dialog = inject(MatDialog);
  private readonly breakpoints = inject(BreakpointObserver);

  readonly snapshot = input<EngagementSnapshot | null>(null);
  readonly micInvite = input<RoomMicInvite | null>(null);
  readonly listeners = input<readonly RoomListener[]>([]);
  readonly speakers = input<readonly RoomSpeaker[]>([]);
  readonly canModerate = input(false);
  readonly isHost = input(false);
  readonly currentUserId = input('');
  readonly isStageFull = input(false);
  readonly canJoinMicroMic = input(false);

  readonly startActivity = output<StartActivityRequest>();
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
  readonly inviteToMic = output<{ readonly userId: string; readonly note: string }>();
  readonly respondToMicInvite = output<{ readonly inviteId: string; readonly accept: boolean }>();
  readonly promoteMicroMic = output<string>();
  readonly extendMicroMic = output<string>();
  readonly leaveStage = output<void>();

  readonly now = signal(Date.now());
  readonly cardsCollapsed = signal(false);
  private readonly serverOffset = signal(0);

  readonly ringCircumference = RING_CIRCUMFERENCE;
  readonly activity = computed(() => this.snapshot()?.activity ?? null);
  readonly poll = computed(() => this.snapshot()?.poll ?? null);
  readonly microMicEnabled = computed(() => this.snapshot()?.microMicEnabled ?? false);
  readonly hasActiveCards = computed(() => Boolean(this.activity() || this.poll()));

  readonly isCurrentUserOnStage = computed(() => {
    const myId = this.currentUserId();
    return Boolean(myId && this.speakers().some((speaker) => speaker.id === myId));
  });

  readonly activitySeconds = computed(() => this.remaining(this.activity()?.endsAt));
  readonly activityProgressRatio = computed(() => {
    const active = this.activity();
    if (!active?.endsAt) return 0;
    const duration = active.endsAt - active.startedAt;
    if (duration <= 0) return 0;
    return Math.max(0, Math.min(1, ((this.activitySeconds() ?? 0) * 1000) / duration));
  });
  readonly activityRingOffset = computed(
    () => RING_CIRCUMFERENCE * (1 - this.activityProgressRatio()),
  );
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
    () => this.speakers().find((speaker) => speaker.isYou && speaker.seatMode === 'MICRO_MIC') ?? null,
  );
  readonly microMicSeconds = computed(() => this.remaining(this.myMicroMic()?.softExpiresAt));

  readonly activityAuthorName = computed(() => this.resolvePersonName(this.activity()?.authorId));
  readonly chainSpeaker = computed(() => {
    const speakerId = this.activity()?.speakerUserId;
    if (!speakerId) return null;
    const match = this.speakers().find((s) => s.id === speakerId);
    if (match) return match;
    const listener = this.listeners().find((l) => l.id === speakerId);
    if (listener) return listener;
    return null;
  });

  readonly truthsTotalVotes = computed(() => {
    const counts = this.activity()?.counts;
    if (!counts) return 0;
    return counts.reduce((sum, n) => sum + (Number.isFinite(n) ? n : 0), 0);
  });

  readonly isTruthsRevealed = computed(() => {
    const odd = this.activity()?.oddIndex;
    return odd !== null && odd !== undefined;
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
      const label =
        active.type === 'HOT_SEAT'
          ? 'Hot seat'
          : active.type === 'TWO_TRUTHS'
            ? 'Two truths'
            : 'Finish the sentence';
      const secs = this.activitySeconds();
      parts.push(secs !== null ? `${label} · ${this.formatTimer(secs)}` : label);
    }
    const activePoll = this.poll();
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
    const timer = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  openStudio(initialTab: EngagementStudioTab = 'warmup', preselectedListenerId?: string): void {
    const active = this.activity();
    const pendingSubmitActivityId =
      initialTab === 'submit-truths' && active?.type === 'TWO_TRUTHS' && !active.statements
        ? active.id
        : undefined;

    openEngagementStudio(this.dialog, this.breakpoints, {
      initialTab,
      canModerate: this.canModerate(),
      isHost: this.isHost(),
      isStageFull: this.isStageFull(),
      snapshot: this.snapshot(),
      listeners: this.listeners(),
      speakers: this.speakers(),
      ...(preselectedListenerId ? { preselectedListenerId } : {}),
      ...(pendingSubmitActivityId ? { pendingSubmitActivityId } : {}),
      onStartActivity: (payload) => this.startActivity.emit(payload),
      onSubmitStatements: (payload) => this.submitStatements.emit(payload),
      onOpenPoll: (payload) => this.openPoll.emit(payload),
      onToggleMicroMic: (enabled) => this.toggleMicroMic.emit(enabled),
      onInviteToMic: (payload) => this.inviteToMic.emit(payload),
      onPromoteMicroMic: (userId) => this.promoteMicroMic.emit(userId),
      onExtendMicroMic: (userId) => this.extendMicroMic.emit(userId),
    });
  }

  openInviteStudio(listenerId: string): void {
    this.openStudio('mic', listenerId);
  }

  toggleCardsCollapsed(): void {
    this.cardsCollapsed.update((collapsed) => !collapsed);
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

  truthOptionPercent(index: number): number {
    const total = this.truthsTotalVotes();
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
        return 'Two truths & a lie';
      case 'FINISH_SENTENCE':
        return 'Finish the sentence';
    }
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
