import { Component, computed, DestroyRef, effect, inject, input, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import type {
  EngagementMode,
  EngagementSnapshot,
  PollChoice,
  RoomMicInvite,
} from '../../../../shared/models/voice-room.model';
import type { RoomListener, RoomSpeaker } from '../../models/live-room.model';

@Component({
  selector: 'app-room-engagement-panel',
  imports: [MatButtonModule, MatIconModule],
  templateUrl: './room-engagement-panel.html',
  styleUrl: './room-engagement-panel.scss',
})
export class RoomEngagementPanel {
  readonly snapshot = input<EngagementSnapshot | null>(null);
  readonly micInvite = input<RoomMicInvite | null>(null);
  readonly listeners = input<readonly RoomListener[]>([]);
  readonly speakers = input<readonly RoomSpeaker[]>([]);
  readonly canModerate = input(false);
  readonly isHost = input(false);
  readonly currentUserId = input('');
  readonly isStageFull = input(false);
  readonly canJoinMicroMic = input(false);

  readonly startActivity = output<{
    readonly type: EngagementMode;
    readonly prompt?: string;
    readonly stem?: string;
    readonly durationSeconds?: number;
    readonly statements?: readonly string[];
    readonly oddIndex?: number;
  }>();
  readonly revealActivity = output<string>();
  readonly nextTurn = output<string>();
  readonly submitStatements = output<{
    readonly activityId: string;
    readonly statements: readonly string[];
    readonly oddIndex: number;
  }>();
  readonly guess = output<{ readonly activityId: string; readonly choice: number }>();
  readonly clearActivity = output<void>();
  readonly openPoll = output<{ readonly question: string; readonly optionA: string; readonly optionB: string }>();
  readonly votePoll = output<{ readonly pollId: string; readonly choice: PollChoice }>();
  readonly closePoll = output<string>();
  readonly toggleMicroMic = output<boolean>();
  readonly joinMicroMic = output<void>();
  readonly inviteToMic = output<{ readonly userId: string; readonly note: string }>();
  readonly respondToMicInvite = output<{ readonly inviteId: string; readonly accept: boolean }>();
  readonly promoteMicroMic = output<string>();
  readonly extendMicroMic = output<string>();
  readonly leaveStage = output<void>();

  readonly mode = signal<EngagementMode>('HOT_SEAT');
  readonly prompt = signal('');
  readonly stem = signal('');
  readonly statementOne = signal('');
  readonly statementTwo = signal('');
  readonly statementThree = signal('');
  readonly oddIndex = signal(2);
  readonly durationMinutes = signal(1);
  readonly durationInputValid = signal(true);
  readonly pollQuestion = signal('');
  readonly pollOptionA = signal('');
  readonly pollOptionB = signal('');
  readonly inviteNote = signal('');
  readonly selectedListener = signal('');
  readonly selectedSpeaker = signal('');
  readonly now = signal(Date.now());

  private readonly serverOffset = signal(0);
  readonly activity = computed(() => this.snapshot()?.activity ?? null);
  readonly poll = computed(() => this.snapshot()?.poll ?? null);
  readonly microMicEnabled = computed(() => this.snapshot()?.microMicEnabled ?? false);
  readonly activitySeconds = computed(() => this.remaining(this.activity()?.endsAt));
  readonly activityProgress = computed(() => {
    const active = this.activity();
    if (!active?.endsAt) return 0;
    const duration = active.endsAt - active.startedAt;
    if (duration <= 0) return 0;
    return Math.max(0, Math.min(100, ((this.activitySeconds() ?? 0) * 1000 / duration) * 100));
  });
  readonly inviteSeconds = computed(() => this.remaining(this.micInvite()?.expiresAt));
  readonly visibleMicInvite = computed(() => this.inviteSeconds() === 0 ? null : this.micInvite());
  readonly micInviteSender = computed(() => {
    const inviterId = this.visibleMicInvite()?.inviterId;
    return this.speakers().find((speaker) => speaker.id === inviterId)?.name ?? 'A host or moderator';
  });
  readonly microMicSeconds = computed(() => {
    const speaker = this.myMicroMic();
    return this.remaining(speaker?.softExpiresAt);
  });
  readonly myMicroMic = computed(() =>
    this.speakers().find((speaker) => speaker.isYou && speaker.seatMode === 'MICRO_MIC') ?? null,
  );
  readonly microSpeakers = computed(() => this.speakers().filter((speaker) => speaker.seatMode === 'MICRO_MIC'));
  readonly hasThreeStatements = computed(() =>
    [this.statementOne(), this.statementTwo(), this.statementThree()].every((item) => item.trim().length > 0),
  );
  readonly pollAPercent = computed(() => {
    const poll = this.poll();
    if (!poll) return 50;
    const total = poll.countA + poll.countB;
    return total === 0 ? 50 : Math.round((poll.countA / total) * 100);
  });
  readonly isCurrentUserOnStage = computed(() =>
    this.speakers().some((speaker) => speaker.id === this.currentUserId()),
  );

  constructor() {
    effect(() => {
      const state = this.snapshot();
      if (state) this.serverOffset.set(state.serverNow - Date.now());
    });
    const timer = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  setMode(event: Event): void {
    const value = (event.currentTarget as HTMLSelectElement).value;
    if (value === 'TWO_TRUTHS' || value === 'FINISH_SENTENCE') this.mode.set(value);
    else this.mode.set('HOT_SEAT');
  }

  setDurationMinutes(event: Event): void {
    const input = event.currentTarget as HTMLInputElement;
    const minutes = Number(input.value);
    const valid = input.value !== '' && input.validity.valid && Number.isInteger(minutes)
      && minutes >= 1 && minutes <= 5;
    this.durationInputValid.set(valid);
    if (valid) this.durationMinutes.set(minutes);
  }

  setOddIndex(event: Event): void {
    const parsed = Number((event.currentTarget as HTMLSelectElement).value);
    this.oddIndex.set(Number.isInteger(parsed) && parsed >= 0 && parsed <= 2 ? parsed : 0);
  }

  setListener(event: Event): void {
    this.selectedListener.set((event.currentTarget as HTMLSelectElement).value);
  }

  setSpeaker(event: Event): void {
    this.selectedSpeaker.set((event.currentTarget as HTMLSelectElement).value);
  }

  setMicroMicEnabled(event: Event): void {
    this.toggleMicroMic.emit((event.currentTarget as HTMLInputElement).checked);
  }

  setText(target: 'prompt' | 'stem' | 'statementOne' | 'statementTwo' | 'statementThree' | 'pollQuestion' | 'pollOptionA' | 'pollOptionB' | 'inviteNote', event: Event): void {
    const value = (event.currentTarget as HTMLInputElement | HTMLTextAreaElement).value;
    this[target].set(value);
  }

  launchActivity(): void {
    if (this.mode() === 'HOT_SEAT') {
      if (this.isHost() && !this.durationInputValid()) return;
      this.startActivity.emit({
        type: 'HOT_SEAT',
        prompt: this.prompt().trim(),
        ...(this.isHost() ? { durationSeconds: this.durationMinutes() * 60 } : {}),
      });
      return;
    }
    if (this.mode() === 'FINISH_SENTENCE') {
      this.startActivity.emit({ type: 'FINISH_SENTENCE', stem: this.stem().trim() });
      return;
    }
    this.startTwoTruths();
  }

  startTwoTruths(): void {
    this.startActivity.emit({
      type: 'TWO_TRUTHS',
      statements: [this.statementOne(), this.statementTwo(), this.statementThree()].map((item) => item.trim()),
      oddIndex: this.oddIndex(),
    });
  }

  submitTruths(): void {
    const activity = this.activity();
    if (!activity) return;
    this.submitStatements.emit({
      activityId: activity.id,
      statements: [this.statementOne(), this.statementTwo(), this.statementThree()].map((item) => item.trim()),
      oddIndex: this.oddIndex(),
    });
  }

  vote(choice: PollChoice): void {
    const poll = this.poll();
    if (poll) this.votePoll.emit({ pollId: poll.id, choice });
  }

  sendMicInvite(): void {
    const userId = this.selectedListener();
    if (userId) this.inviteToMic.emit({ userId, note: this.inviteNote().trim() });
  }

  launchMicroMic(): void {
    const userId = this.selectedListener();
    if (userId) this.promoteMicroMic.emit(userId);
  }

  extendSelectedMicroMic(): void {
    const targetId = this.selectedSpeaker();
    if (targetId) this.extendMicroMic.emit(targetId);
  }

  respond(accept: boolean): void {
    const invite = this.visibleMicInvite();
    if (invite) this.respondToMicInvite.emit({ inviteId: invite.id, accept });
  }

  private remaining(expiresAt: number | null | undefined): number | null {
    if (expiresAt == null) return null;
    return Math.max(0, Math.ceil((expiresAt - (this.now() + this.serverOffset())) / 1000));
  }
}
