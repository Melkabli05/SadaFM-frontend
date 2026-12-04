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
import {
  getSmartEngagementSuggestions,
  hasDuplicateEntries,
  type SmartPollPreset,
  type SmartTruthsTemplate,
  sortListenersForMicInvite,
} from '../../utils/room-engagement-suggestions';

export type EngagementStudioTab = 'warmup' | 'poll' | 'mic' | 'submit-truths';

export interface StartActivityRequest {
  readonly type: EngagementMode;
  readonly prompt?: string;
  readonly stem?: string;
  readonly durationSeconds?: number;
  readonly speakerUserId?: string;
  readonly statements?: readonly string[];
  readonly oddIndex?: number;
  readonly oddExplanation?: string;
}

export interface RoomEngagementDialogData {
  readonly initialTab: EngagementStudioTab;
  readonly canModerate: boolean;
  readonly isHost: boolean;
  readonly isStageFull: boolean;
  readonly roomTitle?: string;
  readonly roomTopic?: string;
  readonly practiseLang?: string;
  readonly snapshot: EngagementSnapshot | null;
  readonly listeners: readonly RoomListener[];
  readonly speakers: readonly RoomSpeaker[];
  readonly preselectedListenerId?: string;
  readonly preselectedNote?: string;
  readonly pendingSubmitActivityId?: string;
  readonly onStartActivity: (payload: StartActivityRequest) => void;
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

  readonly smart = getSmartEngagementSuggestions({
    roomTitle: this.data.roomTitle,
    roomTopic: this.data.roomTopic,
    practiseLang: this.data.practiseLang,
    speakerCount: this.data.speakers.length,
    listenerCount: this.data.listeners.length,
  });

  readonly durationChoices = [1, 2, 3, 5] as const;

  readonly activeTab = signal<EngagementStudioTab>(
    this.data.initialTab === 'submit-truths'
      ? 'submit-truths'
      : this.data.canModerate
        ? this.data.initialTab
        : 'warmup',
  );
  readonly mode = signal<EngagementMode>(this.data.canModerate ? 'HOT_SEAT' : 'TWO_TRUTHS');
  readonly prompt = signal(this.smart.hotSeatPrompts[0] ?? '');
  readonly stem = signal(this.smart.finishSentenceStems[0] ?? '');
  readonly durationMinutes = signal<number>(this.smart.recommendedDurationMinutes);
  readonly truthsCategory = signal<'all' | 'language' | 'facts'>('all');
  readonly statementOne = signal('');
  readonly statementTwo = signal('');
  readonly statementThree = signal('');
  readonly oddIndex = signal(2);
  readonly oddExplanation = signal('');

  readonly pollQuestion = signal(this.smart.pollPresets[0]?.question ?? '');
  readonly pollOptionA = signal(this.smart.pollPresets[0]?.optionA ?? '');
  readonly pollOptionB = signal(this.smart.pollPresets[0]?.optionB ?? '');

  readonly microMicEnabled = signal(this.data.snapshot?.microMicEnabled ?? false);
  readonly inviteNote = signal(this.data.preselectedNote || this.smart.inviteNotes[0] || '');
  readonly listenerQuery = signal('');

  readonly filteredTruthsTemplates = computed(() => {
    const category = this.truthsCategory();
    if (category === 'all') return this.smart.twoTruthsTemplates;
    return this.smart.twoTruthsTemplates.filter((tpl) => tpl.category === category);
  });

  private hotSeatIndex = 0;
  private finishLineIndex = 0;
  private pollPresetIndex = 0;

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

  readonly truthsHasDuplicate = computed(() =>
    hasDuplicateEntries([this.statementOne(), this.statementTwo(), this.statementThree()]),
  );

  readonly hasThreeDistinctStatements = computed(
    () =>
      [this.statementOne(), this.statementTwo(), this.statementThree()].every(
        (item) => item.trim().length > 0,
      ) && !this.truthsHasDuplicate(),
  );

  readonly pollHasDuplicate = computed(() =>
    hasDuplicateEntries([this.pollOptionA(), this.pollOptionB()]),
  );

  readonly canLaunchWarmup = computed(() => {
    if (this.isSubmittingPendingTruths()) return this.hasThreeDistinctStatements();
    if (!this.data.canModerate || this.mode() === 'TWO_TRUTHS') {
      return this.hasThreeDistinctStatements();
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
      this.pollOptionB().trim().length > 0 &&
      !this.pollHasDuplicate(),
  );

  readonly microSpeakers = computed(() =>
    this.data.speakers.filter((speaker) => speaker.seatMode === 'MICRO_MIC'),
  );

  readonly orderedListeners = computed(() =>
    sortListenersForMicInvite(
      this.data.listeners,
      this.data.preselectedListenerId,
      this.listenerQuery(),
    ),
  );

  selectTab(tab: EngagementStudioTab): void {
    this.activeTab.set(tab);
  }

  selectMode(mode: EngagementMode): void {
    this.mode.set(mode);
  }

  applyHotSeatPreset(text: string): void {
    this.prompt.set(text);
  }

  shuffleHotSeatPrompt(): void {
    const list = this.smart.hotSeatPrompts;
    if (list.length === 0) return;
    this.hotSeatIndex = (this.hotSeatIndex + 1) % list.length;
    this.prompt.set(list[this.hotSeatIndex] ?? '');
  }

  applyFinishLinePreset(text: string): void {
    this.stem.set(text);
  }

  shuffleFinishLineStem(): void {
    const list = this.smart.finishSentenceStems;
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
    const list = this.smart.pollPresets;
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

  isListenerInvited(listener: RoomListener): boolean {
    return (
      listener.stageRequest.kind === 'invited' ||
      listener.stageRequest.kind === 'handRaisedAndInvited'
    );
  }

  listenerStatusLabel(listener: RoomListener): string | null {
    if (listener.id === this.data.preselectedListenerId) return 'Selected';
    if (
      listener.stageRequest.kind === 'handRaised' ||
      listener.stageRequest.kind === 'handRaisedAndInvited'
    ) {
      return 'Hand raised';
    }
    if (listener.stageRequest.kind === 'invited') return 'Invited';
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

    if (!this.data.canModerate || this.mode() === 'TWO_TRUTHS') {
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
