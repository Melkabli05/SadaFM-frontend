import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatRippleModule } from '@angular/material/core';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { NativeActionMenuTrigger } from '../../../../core/native/native-action-menu-trigger';
import type { NativeActionMenuGroup } from '../../../../core/native/native-action-menu';
import type { ListenerMenuAction, RoomListener } from '../../models/live-room.model';
import { canModerateTargetUser } from '../../utils/room-moderation.utils';
import {
  canHostAcceptRaisedHand,
  canHostCancelInvite,
  canHostDeclineRaisedHand,
  canHostInviteListener,
  describeListenerStageState,
  hasPendingInvite,
  hasRaisedHand,
} from '../../utils/stage-request.utils';

@Component({
  selector: 'app-room-audience',
  imports: [
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatRippleModule,
    MatTooltipModule,
    NativeActionMenuTrigger,
    NgTemplateOutlet,
  ],
  templateUrl: './room-audience.html',
  styleUrl: './room-audience.scss',
})
export class RoomAudience {
  readonly listeners = input.required<readonly RoomListener[]>();
  readonly listenerLabel = input.required<string>();
  readonly hasMore = input(false);
  readonly loading = input(false);
  readonly isHost = input(false);
  readonly canModerate = input(false);
  readonly isStageFull = input(false);
  readonly hostId = input<string | null>(null);
  readonly moderatorIds = input<ReadonlySet<string>>(new Set());
  readonly chatMutedUsers = input<ReadonlySet<string>>(new Set());

  readonly loadMore = output<void>();
  readonly listenerAction = output<{ action: ListenerMenuAction; listener: RoomListener }>();

  readonly audienceVisible = signal(true);
  readonly hasAudience = computed(() => this.listeners().length > 0);
  readonly effectiveCanModerate = computed(() => this.isHost() || this.canModerate());

  isHostListener(listener: RoomListener): boolean {
    const hostId = this.hostId();
    return Boolean(hostId && listener.id === hostId);
  }

  hasRaisedHand(listener: RoomListener): boolean {
    return hasRaisedHand(listener.stageRequest);
  }

  hasPendingInvite(listener: RoomListener): boolean {
    return hasPendingInvite(listener.stageRequest);
  }

  canAcceptHand(listener: RoomListener): boolean {
    return canHostAcceptRaisedHand(listener.stageRequest, this.isStageFull());
  }

  canDeclineHand(listener: RoomListener): boolean {
    return canHostDeclineRaisedHand(listener.stageRequest);
  }

  canCancelInvite(listener: RoomListener): boolean {
    return canHostCancelInvite(listener.stageRequest);
  }

  canInvite(listener: RoomListener): boolean {
    return canHostInviteListener(listener.stageRequest, this.isStageFull());
  }

  canModerateTarget(listener: RoomListener): boolean {
    if (this.isHostListener(listener)) return false;
    return canModerateTargetUser({
      isHost: this.isHost(),
      isModerator: this.canModerate() && !this.isHost(),
      currentUserId: '',
      hostId: this.hostId(),
      moderatorIds: this.moderatorIds(),
      targetUserId: listener.id,
    });
  }

  hasListenerMenuActions(listener: RoomListener): boolean {
    if (this.canModerateTarget(listener)) return true;
    if (this.isHost() && !this.isHostListener(listener)) return true;
    if (this.effectiveCanModerate() && !this.isHostListener(listener)) {
      return (
        this.hasRaisedHand(listener) ||
        this.hasPendingInvite(listener) ||
        listener.stageRequest.kind === 'none'
      );
    }
    return false;
  }

  listenerAriaLabel(listener: RoomListener): string {
    const status = listener.reconnecting
      ? 'reconnecting'
      : this.isHostListener(listener)
        ? 'Host in audience'
        : describeListenerStageState(listener.stageRequest);
    return `${listener.name}, ${status}`;
  }

  nativeListenerMenu(listener: RoomListener): readonly NativeActionMenuGroup[] {
    const items: NativeActionMenuGroup['items'][number][] = [];

    if (this.effectiveCanModerate() && !this.isHostListener(listener)) {
      if (this.hasRaisedHand(listener)) {
        items.push(
          {
            id: 'approve',
            label: this.isStageFull()
              ? 'Stage is full — move someone down first'
              : 'Accept onto stage',
            icon: 'check_circle',
            disabled: !this.canAcceptHand(listener),
          },
          {
            id: 'dismiss-hand',
            label: 'Decline hand',
            icon: 'do_not_touch',
            disabled: !this.canDeclineHand(listener),
          },
        );
      }
      if (this.hasPendingInvite(listener)) {
        items.push({
          id: 'cancel-invite',
          label: 'Cancel invite',
          icon: 'cancel_schedule_send',
          disabled: !this.canCancelInvite(listener),
        });
      }
      if (listener.stageRequest.kind === 'none') {
        items.push(
          {
            id: 'invite',
            label: this.isStageFull()
              ? 'Stage is full — move someone down first'
              : 'Invite to stage',
            icon: 'mic',
            disabled: !this.canInvite(listener),
          },
          { id: 'invite-mic', label: 'Invite to speak', icon: 'record_voice_over' },
          {
            id: 'promote-micro-mic',
            label: 'Micro-Mic · 30 sec',
            icon: 'timer',
            disabled: this.isStageFull(),
          },
        );
      }
    }

    items.push({ id: 'profile', label: 'View profile', icon: 'person' });
    if (this.canModerateTarget(listener)) {
      items.push({
        id: 'mute-chat',
        label: this.chatMutedUsers().has(listener.id) ? 'Unmute in chat' : 'Mute in chat',
        icon: this.chatMutedUsers().has(listener.id) ? 'chat' : 'speaker_notes_off',
      });
    }
    if (this.isHost() && !this.isHostListener(listener)) {
      items.push({ id: 'transfer-host', label: 'Transfer host', icon: 'swap_horiz' });
    }
    if (this.canModerateTarget(listener)) {
      items.push({
        id: 'remove',
        label: 'Remove from room',
        icon: 'person_remove',
        destructive: true,
      });
    }

    return [{ items }];
  }

  onNativeListenerAction(action: string, listener: RoomListener): void {
    const validActions: readonly ListenerMenuAction[] = [
      'invite',
      'invite-mic',
      'promote-micro-mic',
      'cancel-invite',
      'approve',
      'dismiss-hand',
      'profile',
      'mute-chat',
      'transfer-host',
      'remove',
    ];
    if (validActions.includes(action as ListenerMenuAction)) {
      this.listenerAction.emit({ action: action as ListenerMenuAction, listener });
    }
  }
}
