import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input, output, TemplateRef, viewChild } from '@angular/core';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import {
  type BackendReaction,
  REACTION_CATALOG,
  type ReactionPresentation,
} from '../../../../shared/models/voice-room.model';
import { RoomReactionPicker } from '../room-reaction-picker/room-reaction-picker';

@Component({
  selector: 'app-room-controls',
  imports: [
    NgTemplateOutlet,
    AppButton,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatTooltipModule,
    RoomReactionPicker,
  ],
  templateUrl: './room-controls.html',
  styleUrl: './room-controls.scss',
})
export class RoomControls {
  private readonly reactionPicker = viewChild(RoomReactionPicker);

  readonly compact = input(false);
  readonly participation = viewChild<TemplateRef<unknown>>('participation');
  readonly games = viewChild<TemplateRef<unknown>>('games');
  readonly retryAudio = viewChild<TemplateRef<unknown>>('retryAudio');
  readonly reactions = viewChild<TemplateRef<unknown>>('reactions');
  readonly exitAction = viewChild<TemplateRef<unknown>>('exitAction');

  readonly muted = input.required<boolean>();
  readonly handRaised = input.required<boolean>();

  readonly isHost = input(false);
  readonly canModerate = input(false);
  readonly canLeaveQuietly = input(true);
  readonly canLeaveStage = input(false);
  readonly canUseMic = input(false);
  readonly mutedByHost = input(false);
  readonly micLockedByTurn = input(false);
  readonly canRaiseHand = input(false);
  readonly canClaimStageSeat = input(false);
  readonly claimingSeat = input(false);
  readonly togglingHand = input(false);
  readonly audioFailed = input(false);
  readonly reconnectingAudio = input(false);
  readonly micError = input<string | null>(null);
  readonly hasLiveActivity = input(false);

  readonly reactionPicked = output<BackendReaction>();
  readonly openActivities = output<void>();
  readonly toggleHand = output<void>();
  readonly claimStageSeat = output<void>();
  readonly toggleMute = output<void>();
  readonly reconnectAudio = output<void>();
  readonly leaveQuietly = output<void>();
  readonly leaveStage = output<void>();

  readonly reactionEmojis = REACTION_CATALOG;
  readonly activePickerReaction = computed(() => this.reactionPicker()?.activeReaction() ?? null);

  setActivePickerReaction(code: BackendReaction): void {
    this.reactionPicker()?.setActiveReaction(code);
  }

  onPickReaction(item: ReactionPresentation): void {
    this.reactionPicker()?.pickReaction(item);
  }
}
