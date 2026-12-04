import type { BreakpointObserver } from '@angular/cdk/layout';
import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import type { EngagementMode, EngagementSnapshot } from '../../../../shared/models/voice-room.model';
import type { RoomListener, RoomSpeaker } from '../../models/live-room.model';

export type EngagementStudioTab = 'warmup' | 'poll' | 'mic' | 'submit-truths';

export interface StartActivityRequest {
  readonly type: EngagementMode;
  readonly prompt?: string;
  readonly stem?: string;
  readonly durationSeconds?: number;
  readonly statements?: readonly string[];
  readonly oddIndex?: number;
}

export interface RoomEngagementDialogData {
  readonly initialTab: EngagementStudioTab;
  readonly canModerate: boolean;
  readonly isHost: boolean;
  readonly isStageFull: boolean;
  readonly snapshot: EngagementSnapshot | null;
  readonly listeners: readonly RoomListener[];
  readonly speakers: readonly RoomSpeaker[];
  readonly preselectedListenerId?: string;
  readonly pendingSubmitActivityId?: string;
  readonly onStartActivity: (payload: StartActivityRequest) => void;
  readonly onSubmitStatements: (payload: {
    readonly activityId: string;
    readonly statements: readonly string[];
    readonly oddIndex: number;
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

interface PollPreset {
  readonly label: string;
  readonly question: string;
  readonly optionA: string;
  readonly optionB: string;
}

const HOT_SEAT_PRESETS: readonly string[] = [
  'Unpopular opinion about coffee or tea',
  "Describe your day in 3 sentences without 'good' or 'nice'",
  'Your funniest travel or commute mistake',
  'One small habit you changed this year',
];

const FINISH_LINE_PRESETS: readonly string[] = [
  'I was five minutes late to the station when…',
  'The strangest dish I ever ordered was…',
  'Halfway through the flight, I realized my bag belonged to…',
];

const POLL_PRESETS: readonly PollPreset[] = [
  {
    label: 'Morning vs. Night',
    question: 'When is your brain sharpest for language practice?',
    optionA: 'Morning practice',
    optionB: 'Late-night practice',
  },
  {
    label: 'Formal vs. Slang',
    question: 'What do you want more of in this room?',
    optionA: 'Natural slang',
    optionB: 'Formal phrasing',
  },
  {
    label: 'Subtitles',
    question: 'Watching movies in your target language:',
    optionA: 'Target subtitles on',
    optionB: 'No subtitles at all',
  },
];

const INVITE_NOTE_PRESETS: readonly string[] = [
  'Great chat note—want to share it aloud?',
  'Care to try your sentence on mic?',
  'Quick 30s thought?',
];

export function openEngagementStudio(
  dialog: MatDialog,
  breakpoints: BreakpointObserver,
  data: RoomEngagementDialogData,
): void {
  const isMobile = breakpoints.isMatched('(max-width: 47.99rem)');
  dialog.open<RoomEngagementDialog, RoomEngagementDialogData, void>(RoomEngagementDialog, {
    data,
    autoFocus: 'first-tabbable',
    maxWidth: isMobile ? '100vw' : '540px',
    width: isMobile ? '100vw' : '540px',
    ...(isMobile ? { panelClass: 'spd-sheet-panel' } : {}),
  });
}

@Component({
  selector: 'app-room-engagement-dialog',
  imports: [
    MatButtonModule,
    MatButtonToggleModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSlideToggleModule,
  ],
  templateUrl: './room-engagement-dialog.html',
  styleUrl: './room-engagement-dialog.scss',
})
export class RoomEngagementDialog {
  private readonly dialogRef = inject(MatDialogRef<RoomEngagementDialog, void>);
  readonly data = inject<RoomEngagementDialogData>(MAT_DIALOG_DATA);

  readonly hotSeatPresets = HOT_SEAT_PRESETS;
  readonly finishLinePresets = FINISH_LINE_PRESETS;
  readonly pollPresets = POLL_PRESETS;
  readonly inviteNotePresets = INVITE_NOTE_PRESETS;
  readonly durationChoices = [1, 2, 3, 5] as const;

  readonly activeTab = signal<EngagementStudioTab>(
    this.data.initialTab === 'submit-truths'
      ? 'submit-truths'
      : this.data.canModerate
        ? this.data.initialTab
        : 'warmup',
  );
  readonly mode = signal<EngagementMode>(this.data.canModerate ? 'HOT_SEAT' : 'TWO_TRUTHS');
  readonly prompt = signal('');
  readonly stem = signal('');
  readonly durationMinutes = signal(2);
  readonly statementOne = signal('');
  readonly statementTwo = signal('');
  readonly statementThree = signal('');
  readonly oddIndex = signal(2);

  readonly pollQuestion = signal('');
  readonly pollOptionA = signal('');
  readonly pollOptionB = signal('');

  readonly microMicEnabled = signal(this.data.snapshot?.microMicEnabled ?? false);
  readonly inviteNote = signal('');
  readonly listenerQuery = signal('');

  readonly isSubmittingPendingTruths = computed(
    () => this.activeTab() === 'submit-truths' && Boolean(this.data.pendingSubmitActivityId),
  );

  readonly dialogTitle = computed(() => {
    if (this.isSubmittingPendingTruths()) return 'Write your 3 statements';
    if (!this.data.canModerate) return 'Two truths & a lie';
    switch (this.activeTab()) {
      case 'poll':
        return 'This or that poll';
      case 'mic':
        return 'Micro-Mic & mic invites';
      default:
        return 'Room activities';
    }
  });

  readonly hasThreeStatements = computed(() =>
    [this.statementOne(), this.statementTwo(), this.statementThree()].every(
      (item) => item.trim().length > 0,
    ),
  );

  readonly canLaunchWarmup = computed(() => {
    if (this.isSubmittingPendingTruths()) return this.hasThreeStatements();
    if (!this.data.canModerate || this.mode() === 'TWO_TRUTHS') {
      return this.hasThreeStatements();
    }
    if (this.mode() === 'HOT_SEAT') {
      return this.prompt().trim().length > 0;
    }
    return this.stem().trim().length > 0;
  });

  readonly canOpenPoll = computed(
    () =>
      this.pollQuestion().trim().length > 0 &&
      this.pollOptionA().trim().length > 0 &&
      this.pollOptionB().trim().length > 0,
  );

  readonly microSpeakers = computed(() =>
    this.data.speakers.filter((speaker) => speaker.seatMode === 'MICRO_MIC'),
  );

  readonly orderedListeners = computed(() => {
    const query = this.listenerQuery().trim().toLowerCase();
    const targetId = this.data.preselectedListenerId;
    const filtered = query
      ? this.data.listeners.filter((listener) => listener.name.toLowerCase().includes(query))
      : [...this.data.listeners];
    if (!targetId) return filtered;
    return [...filtered].sort((a, b) => (a.id === targetId ? -1 : b.id === targetId ? 1 : 0));
  });

  selectTab(tab: EngagementStudioTab): void {
    this.activeTab.set(tab);
  }

  selectMode(mode: EngagementMode): void {
    this.mode.set(mode);
  }

  applyHotSeatPreset(text: string): void {
    this.prompt.set(text);
  }

  applyFinishLinePreset(text: string): void {
    this.stem.set(text);
  }

  applyPollPreset(preset: PollPreset): void {
    this.pollQuestion.set(preset.question);
    this.pollOptionA.set(preset.optionA);
    this.pollOptionB.set(preset.optionB);
  }

  applyInviteNotePreset(note: string): void {
    this.inviteNote.set(note);
  }

  onMicroMicToggle(enabled: boolean): void {
    this.microMicEnabled.set(enabled);
    this.data.onToggleMicroMic(enabled);
  }

  launchWarmup(): void {
    if (!this.canLaunchWarmup()) return;

    const pendingId = this.data.pendingSubmitActivityId;
    if (this.isSubmittingPendingTruths() && pendingId) {
      this.data.onSubmitStatements({
        activityId: pendingId,
        statements: [this.statementOne(), this.statementTwo(), this.statementThree()].map((s) =>
          s.trim(),
        ),
        oddIndex: this.oddIndex(),
      });
      this.dialogRef.close();
      return;
    }

    if (!this.data.canModerate || this.mode() === 'TWO_TRUTHS') {
      this.data.onStartActivity({
        type: 'TWO_TRUTHS',
        statements: [this.statementOne(), this.statementTwo(), this.statementThree()].map((s) =>
          s.trim(),
        ),
        oddIndex: this.oddIndex(),
      });
      this.dialogRef.close();
      return;
    }

    if (this.mode() === 'HOT_SEAT') {
      this.data.onStartActivity({
        type: 'HOT_SEAT',
        prompt: this.prompt().trim(),
        ...(this.data.isHost ? { durationSeconds: this.durationMinutes() * 60 } : {}),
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
    this.data.onInviteToMic({ userId, note: this.inviteNote().trim() });
    this.dialogRef.close();
  }

  promoteListener(userId: string): void {
    if (this.data.isStageFull) return;
    this.data.onPromoteMicroMic(userId);
    this.dialogRef.close();
  }

  extendSpeaker(userId: string): void {
    this.data.onExtendMicroMic(userId);
  }
}
