import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatRippleModule } from '@angular/material/core';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { UserIdentity } from '../../../../shared/ui/user-identity/user-identity';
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
    MatDividerModule,
    MatIconModule,
    MatMenuModule,
    MatRippleModule,
    MatTooltipModule,
    NgTemplateOutlet,
    UserIdentity,
  ],
  templateUrl: './room-audience.html',
  styleUrl: './room-audience.scss',
})
export class RoomAudience {
  readonly compact = input(false);
  readonly listeners = input.required<readonly RoomListener[]>();
  readonly listenerLabel = input.required<string>();
  readonly hasMore = input(false);
  readonly loading = input(false);
  readonly isHost = input(false);
  readonly canModerate = input(false);
  readonly isStageFull = input(false);
  readonly currentUserId = input('');
  readonly hostId = input<string | null>(null);
  readonly moderatorIds = input<ReadonlySet<string>>(new Set());
  readonly chatMutedUsers = input<ReadonlySet<string>>(new Set());

  readonly loadMore = output<void>();
  readonly listenerAction = output<{ action: ListenerMenuAction; listener: RoomListener }>();

  readonly audienceVisible = signal(true);
  readonly listenerListMode = signal(false);
  readonly hasAudience = computed(() => this.listeners().length > 0);
  readonly compactStrip = computed(
    () => this.compact() && this.listeners().length <= 3 && !this.hasMore() && !this.loading(),
  );
  readonly effectiveCanModerate = computed(() => this.isHost() || this.canModerate());

  isHostListener(listener: RoomListener): boolean {
    const hostId = this.hostId();
    return Boolean(hostId && listener.id === hostId);
  }

  isCurrentUser(listener: RoomListener): boolean {
    const currentUserId = this.currentUserId();
    return Boolean(currentUserId && listener.id === currentUserId);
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
    if (this.isCurrentUser(listener) || this.isHostListener(listener)) return false;
    return canModerateTargetUser({
      isHost: this.isHost(),
      isModerator: this.canModerate() && !this.isHost(),
      currentUserId: this.currentUserId(),
      hostId: this.hostId(),
      moderatorIds: this.moderatorIds(),
      targetUserId: listener.id,
    });
  }

  hasListenerMenuActions(listener: RoomListener): boolean {
    if (this.isCurrentUser(listener)) return false;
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
        ? 'Host and listener'
        : describeListenerStageState(listener.stageRequest);
    return `${listener.name}, ${status}`;
  }
}
