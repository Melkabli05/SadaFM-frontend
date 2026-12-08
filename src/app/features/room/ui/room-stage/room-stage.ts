import {
  Component,
  computed,
  ElementRef,
  input,
  linkedSignal,
  output,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatRippleModule } from '@angular/material/core';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import type {
  NativeActionMenuGroup,
  NativeActionMenuItem,
} from '../../../../core/native/native-action-menu';
import type {
  DiscussionMessage,
  MicroMicIntent,
  RoomSpeaker,
  SpeakerMenuAction,
  StageReaction,
} from '../../models/live-room.model';
import { canModerateTargetUser } from '../../utils/room-moderation.utils';
import { buildStagePinnedPresentation } from '../../utils/stage-pinned.utils';
import { RoomStageReactionsLayer } from '../room-stage-reactions-layer/room-stage-reactions-layer';
import { RoomStageSpeakerTile } from '../room-stage-speaker-tile/room-stage-speaker-tile';

@Component({
  selector: 'app-room-stage',
  imports: [
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatRippleModule,
    MatTooltipModule,
    RoomStageReactionsLayer,
    RoomStageSpeakerTile,
  ],
  templateUrl: './room-stage.html',
  styleUrl: './room-stage.scss',
})
export class RoomStage {
  private readonly stageSectionRef = viewChild<ElementRef<HTMLElement>>('stageSection');

  readonly speakers = input.required<readonly RoomSpeaker[]>();
  readonly maxSeats = input.required<number>();
  readonly stageReactions = input<readonly StageReaction[]>([]);
  readonly speakerReactions = input<ReadonlyMap<string, string>>(new Map());

  readonly isHost = input(false);
  readonly canModerate = input(false);
  readonly hostId = input<string | null>(null);
  readonly moderatorIds = input<ReadonlySet<string>>(new Set());
  readonly chatMutedUsers = input<ReadonlySet<string>>(new Set());
  readonly hasOpenSeat = input(false);
  readonly canUseMic = input(true);
  readonly pinnedMessage = input<DiscussionMessage | null>(null);
  readonly activeTurnSpeakerId = input<string | null>(null);
  readonly nextTurnSpeakerId = input<string | null>(null);
  readonly selfMicroMicIntent = input<MicroMicIntent | null>(null);
  readonly canJoinMicroMic = input(false);
  readonly isCurrentUserOnStage = input(false);

  readonly speakerAction = output<{ action: SpeakerMenuAction; speaker: RoomSpeaker }>();
  readonly endRoom = output<void>();
  readonly claimSeat = output<void>();
  readonly unpinMessage = output<void>();
  readonly practicePinned = output<string>();
  readonly tryPinnedMicroMic = output<void>();

  readonly effectiveCanModerate = computed(() => this.isHost() || this.canModerate());
  readonly pinnedPresentation = computed(() => {
    const msg = this.pinnedMessage();
    return msg ? buildStagePinnedPresentation(msg) : null;
  });
  readonly pinnedPracticePrompt = computed(() => {
    const meta = this.pinnedPresentation();
    if (!meta) return '';
    if (meta.hasCorrection && meta.correctedText) return meta.correctedText;
    return meta.bodyText || this.pinnedMessage()?.text?.trim() || '';
  });
  readonly pinnedExpanded = linkedSignal({
    source: () => this.pinnedMessage()?.id ?? null,
    computation: () => false,
  });

  togglePinnedExpanded(): void {
    this.pinnedExpanded.update((open) => !open);
  }

  readonly stageColumns = computed<2 | 3 | 4>(() => {
    const slots = this.speakers().length + (this.hasOpenSeat() ? 1 : 0);
    return slots <= 2 ? 2 : slots === 3 ? 3 : 4;
  });

  readonly possibleEchoSpeakerIds = computed<ReadonlySet<string>>(() => {
    if (!this.effectiveCanModerate()) return new Set();
    const list = this.speakers();
    const localSpeaker = list.find((speaker) => speaker.isYou);
    if (
      !localSpeaker ||
      localSpeaker.muted ||
      localSpeaker.reconnecting ||
      !localSpeaker.speaking
    ) {
      return new Set();
    }
    const suspects = new Set<string>();
    for (const speaker of list) {
      if (!speaker.isYou && !speaker.muted && !speaker.reconnecting && speaker.speaking) {
        suspects.add(speaker.id);
      }
    }
    return suspects;
  });

  isPossibleEcho(speaker: RoomSpeaker): boolean {
    return this.possibleEchoSpeakerIds().has(speaker.id);
  }

  canModerateTarget(speaker: RoomSpeaker): boolean {
    if (speaker.isYou || speaker.role === 'host') return false;
    return canModerateTargetUser({
      isHost: this.isHost(),
      isModerator: this.canModerate() && !this.isHost(),
      currentUserId: '',
      hostId: this.hostId(),
      moderatorIds: this.moderatorIds(),
      targetUserId: speaker.id,
    });
  }

  canTransferHost(speaker: RoomSpeaker): boolean {
    return this.isHost() && !speaker.isYou && speaker.role !== 'host';
  }

  canMuteSpeaker(speaker: RoomSpeaker): boolean {
    return (Boolean(speaker.isYou) && this.canUseMic()) || this.canModerateTarget(speaker);
  }

  isHostMuted(speaker: RoomSpeaker): boolean {
    return speaker.muted && speaker.muteReason === 'host';
  }

  canLeaveOwnStage(speaker: RoomSpeaker): boolean {
    return Boolean(speaker.isYou) && speaker.role !== 'host';
  }

  hasSpeakerMenuActions(speaker: RoomSpeaker): boolean {
    return (
      this.canMuteSpeaker(speaker) ||
      this.canLeaveOwnStage(speaker) ||
      this.canModerateTarget(speaker) ||
      (speaker.role === 'host' && Boolean(speaker.isYou) && this.isHost())
    );
  }

  nativeSpeakerMenu(speaker: RoomSpeaker): readonly NativeActionMenuGroup[] {
    const items: NativeActionMenuItem[] = [
      { id: 'profile', label: 'View profile', icon: 'person' },
    ];

    if (this.canMuteSpeaker(speaker)) {
      if (speaker.isYou) {
        items.push({
          id: 'mute',
          label: speaker.muted ? 'Unmute mic' : 'Mute mic',
          icon: speaker.muted ? 'mic' : 'mic_off',
        });
      } else if (this.isHostMuted(speaker)) {
        items.push({ id: 'unmute', label: 'Unmute speaker', icon: 'mic' });
      } else {
        items.push({
          id: 'mute',
          label: this.isPossibleEcho(speaker) ? 'Mute (possible echo)' : 'Mute speaker',
          icon: 'mic_off',
        });
      }
    }
    if (this.canLeaveOwnStage(speaker)) {
      items.push({ id: 'leave-stage', label: 'Leave stage', icon: 'arrow_downward' });
    }
    if (this.canModerateTarget(speaker)) {
      items.push({
        id: 'mute-chat',
        label: this.chatMutedUsers().has(speaker.id) ? 'Unmute in chat' : 'Mute in chat',
        icon: this.chatMutedUsers().has(speaker.id) ? 'chat' : 'speaker_notes_off',
      });
      if (speaker.seatMode === 'MICRO_MIC') {
        items.push({ id: 'extend-micro-mic', label: 'Extend Micro-Mic (+30s)', icon: 'more_time' });
      }
      items.push({ id: 'audience', label: 'Move to audience', icon: 'arrow_downward' });
      if (this.canTransferHost(speaker)) {
        items.push({ id: 'transfer-host', label: 'Transfer host', icon: 'swap_horiz' });
      }
      items.push({
        id: 'remove',
        label: 'Remove from room',
        icon: 'person_remove',
        destructive: true,
      });
    }
    if (speaker.role === 'host' && speaker.isYou && this.isHost()) {
      items.push({
        id: 'end-room',
        label: 'End room',
        icon: 'power_settings_new',
        destructive: true,
      });
    }

    return [{ items }];
  }

  onNativeSpeakerAction(action: string, speaker: RoomSpeaker): void {
    if (action === 'end-room') {
      this.endRoom.emit();
      return;
    }

    const validActions: readonly SpeakerMenuAction[] = [
      'profile',
      'mute',
      'unmute',
      'mute-chat',
      'audience',
      'leave-stage',
      'extend-micro-mic',
      'remove',
      'transfer-host',
    ];
    if (validActions.includes(action as SpeakerMenuAction)) {
      this.speakerAction.emit({ action: action as SpeakerMenuAction, speaker });
    }
  }

  focusStage(): void {
    this.stageSectionRef()?.nativeElement.focus({ preventScroll: true });
  }
}
