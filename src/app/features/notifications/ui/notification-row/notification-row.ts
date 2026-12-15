import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { CountBadge } from '../../../../shared/ui/count-badge/count-badge';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import { FollowButton } from '../../../../shared/ui/follow-button/follow-button';
import { UserAvatar } from '../../../../shared/ui/user-avatar/user-avatar';
import type { NotificationDto, NotificationRoomStatus } from '../../models/notification.model';
import {
  formatNotificationBody,
  formatNotificationTime,
  formatNotificationTitle,
  isNotificationClickable,
  notificationTypeIcon,
} from '../../utils/notification.utils';

@Component({
  selector: 'app-notification-row',
  imports: [
    NgTemplateOutlet,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatTooltipModule,
    AppButton,
    FollowButton,
    CountBadge,
    UserAvatar,
  ],
  templateUrl: './notification-row.html',
  styleUrl: './notification-row.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationRow {
  readonly item = input.required<NotificationDto>();
  readonly roomStatus = input<NotificationRoomStatus>('unknown');
  readonly nowMs = input(Date.now());
  readonly isNew = input(false);
  readonly compact = input(false);
  readonly following = input(false);
  readonly followBusy = input(false);
  readonly followBackAvailable = input(true);
  /** Per-host live-alert mute; null while unknown/not applicable. */
  readonly liveMuted = input<boolean | null>(null);
  readonly liveMuteBusy = input(false);

  readonly open = output<NotificationDto>();
  readonly openProfile = output<NotificationDto>();
  readonly followBack = output<NotificationDto>();
  readonly toggleLiveMute = output<NotificationDto>();
  readonly markRead = output<string>();
  readonly remove = output<string>();

  readonly typeIcon = computed(() => notificationTypeIcon(this.item().type));
  readonly displayTitle = computed(() => formatNotificationTitle(this.item()));
  readonly displayBody = computed(() => formatNotificationBody(this.item()));
  readonly clickable = computed(() => isNotificationClickable(this.item(), this.roomStatus()));
  readonly isLiveRoomAction = computed(
    () => this.roomStatus() === 'live' && this.item().type === 'HOST_WENT_LIVE',
  );
  readonly isInviteAction = computed(
    () =>
      this.item().type === 'ROOM_DIRECT_INVITE' &&
      this.clickable() &&
      Boolean(this.item().referenceId?.trim()),
  );
  readonly isBrowseRoomsAction = computed(() => {
    const { type, referenceId } = this.item();
    return (
      this.roomStatus() === 'ended' &&
      Boolean(referenceId?.trim()) &&
      (type === 'HOST_WENT_LIVE' || type === 'ROOM_DIRECT_INVITE' || this.isCommentType())
    );
  });
  readonly isFollowerAction = computed(
    () => this.item().type === 'NEW_FOLLOWER' && Boolean(this.item().actorId?.trim()),
  );
  readonly isCommentType = computed(() => {
    const type = this.item().type;
    return type === 'COMMENT_MENTION' || type === 'COMMENT_REPLY';
  });
  /** Inline reply: jumps into the room (comment thread lives there). */
  readonly isReplyAction = computed(
    () => this.isCommentType() && this.roomStatus() !== 'ended' && Boolean(this.item().referenceId),
  );
  readonly canToggleLiveMute = computed(
    () => this.item().type === 'HOST_WENT_LIVE' && Boolean(this.item().actorId?.trim()),
  );
  readonly timeLabel = computed(() => formatNotificationTime(this.item().createdAt, this.nowMs()));
  readonly avatarInitial = computed(() => {
    const trimmed = this.item().actorName?.trim();
    if (trimmed) return trimmed.charAt(0).toUpperCase();
    const titleInitial = this.displayTitle().trim().charAt(0).toUpperCase();
    return titleInitial || 'S';
  });

  onRowClick(): void {
    if (!this.clickable()) return;
    this.open.emit(this.item());
  }

  onBrowseRoomsClick(): void {
    if (this.isBrowseRoomsAction()) this.open.emit(this.item());
  }

  onAvatarClick(event: Event): void {
    event.stopPropagation();
    if (!this.item().actorId?.trim()) return;
    this.openProfile.emit(this.item());
  }

  onRemoveClick(event: Event): void {
    event.stopPropagation();
    this.remove.emit(this.item().id);
  }

  onFollowBackClick(event: Event): void {
    event.stopPropagation();
    this.followBack.emit(this.item());
  }

  onToggleLiveMuteClick(): void {
    if (this.liveMuteBusy()) return;
    this.toggleLiveMute.emit(this.item());
  }
}
