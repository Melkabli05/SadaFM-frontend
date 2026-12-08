import { Component, computed, input, output, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { NativeActionMenuTrigger } from '../../../../core/native/native-action-menu-trigger';
import type { NativeActionMenuGroup } from '../../../../core/native/native-action-menu';
import {
  type BackendReaction,
  REACTION_CATALOG,
  type ReactionPresentation,
} from '../../../../shared/models/voice-room.model';
import { RoomReactionPicker } from '../room-reaction-picker/room-reaction-picker';

@Component({
  selector: 'app-room-controls',
  imports: [
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatTooltipModule,
    NativeActionMenuTrigger,
    RoomReactionPicker,
  ],
  templateUrl: './room-controls.html',
  styleUrl: './room-controls.scss',
})
export class RoomControls {
  private readonly reactionPicker = viewChild(RoomReactionPicker);

  readonly muted = input.required<boolean>();
  readonly handRaised = input.required<boolean>();

  readonly canEndRoom = input(false);
  readonly canLeaveQuietly = input(true);
  readonly hasOtherParticipants = input(true);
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

  readonly reactionPicked = output<BackendReaction>();
  readonly toggleHand = output<void>();
  readonly claimStageSeat = output<void>();
  readonly toggleMute = output<void>();
  readonly reconnectAudio = output<void>();
  readonly leaveQuietly = output<void>();
  readonly leaveStage = output<void>();
  readonly openEndRoom = output<void>();

  readonly reactionEmojis = REACTION_CATALOG;
  readonly activePickerReaction = computed(() => this.reactionPicker()?.activeReaction() ?? null);
  readonly nativeLeaveMenuGroups = computed<readonly NativeActionMenuGroup[]>(() => [
    {
      items: [
        ...(this.canLeaveStage()
          ? [{ id: 'leave-stage', label: 'Leave stage', icon: 'arrow_downward' }]
          : []),
        ...(this.canLeaveQuietly()
          ? [{ id: 'leave-room', label: 'Leave room', icon: 'logout' }]
          : []),
      ],
    },
  ]);

  setActivePickerReaction(code: BackendReaction): void {
    this.reactionPicker()?.setActiveReaction(code);
  }

  onPickReaction(item: ReactionPresentation): void {
    this.reactionPicker()?.pickReaction(item);
  }

  onNativeLeaveMenuSelect(id: string): void {
    if (id === 'leave-stage') this.leaveStage.emit();
    if (id === 'leave-room') this.leaveQuietly.emit();
  }
}
