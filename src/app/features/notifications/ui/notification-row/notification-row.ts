import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';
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
  notificationTypeIcon,
} from '../../utils/notification.utils';

import { canOpenNotification, resolveNotificationAction } from '../../utils/notification-action';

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
  readonly announceInvite = input(false);
  readonly roomStatus = input<NotificationRoomStatus>('unknown');
  readonly nowMs = input(Date.now());
  readonly isNew = input(false);
  readonly compact = input(false);
  readonly following = input<boolean | undefined>(undefined);
  readonly inRoom = input(false);
  readonly joiningRoom = input(false);
  readonly actorAccessible = input(true);
  readonly messagingAvailable = input(false);
  readonly followBusy = input(false);
  readonly followBackAvailable = input<boolean | undefined>(undefined);
  /** Per-host live-alert mute; null while unknown/not applicable. */
  readonly liveMuted = input<boolean | null>(null);
  readonly liveMuteBusy = input(false);

  readonly open = output<NotificationDto>();
  readonly checkRoom = output<NotificationDto>();
  readonly openProfile = output<NotificationDto>();
  readonly messageActor = output<NotificationDto>();
  readonly followBack = output<NotificationDto>();
  readonly unfollow = output<NotificationDto>();
  readonly toggleLiveMute = output<NotificationDto>();
  readonly menuOpened = output<NotificationDto>();
  readonly markRead = output<string>();
  readonly remove = output<string>();

  readonly typeIcon = computed(() => notificationTypeIcon(this.item().type));
  readonly displayTitle = computed(() => formatNotificationTitle(this.item()));
  readonly displayBody = computed(() => formatNotificationBody(this.item()));
  readonly isInvite = computed(() => this.item().type === 'ROOM_DIRECT_INVITE');
  readonly inviteTitle = computed(() => this.displayBody() ?? this.displayTitle());
  readonly invitedBy = computed(() =>
    this.displayBody() ? `Invited by ${this.item().actorName?.trim() || 'someone'}` : null,
  );
  readonly canCheckRoom = computed(
    () => this.isInvite() && this.roomStatus() === 'unknown' && !!this.item().referenceId?.trim(),
  );
  readonly inviteStatus = linkedSignal<
    NotificationRoomStatus,
    { status: NotificationRoomStatus; label: string; changed: boolean }
  >({
    source: this.roomStatus,
    computation: (status, previous) => ({
      status,
      label: {
        live: 'Live now',
        checking: 'Checking room…',
        unknown: 'Couldn’t confirm',
        unavailable: 'No longer available',
        ended: 'Room ended',
        offline: 'You’re offline',
      }[status],
      changed: previous !== undefined,
    }),
  });
  readonly action = computed(() =>
    resolveNotificationAction(this.item(), {
      room: this.roomStatus(),
      inRoom: this.inRoom(),
      joiningRoom: this.joiningRoom(),
      following: this.following(),
      followsMe: this.followBackAvailable(),
      actorAccessible: this.actorAccessible(),
    }),
  );
  readonly clickable = computed(() => canOpenNotification(this.action()));
  readonly canOpenProfile = computed(
    () => this.actorAccessible() && Boolean(this.item().actorId?.trim()),
  );
  readonly canMessage = computed(
    () =>
      this.messagingAvailable() &&
      this.canOpenProfile() &&
      (this.item().type === 'NEW_FOLLOWER' || this.item().type === 'ROOM_DIRECT_INVITE'),
  );
  readonly isCommentType = computed(() => {
    const type = this.item().type;
    return type === 'COMMENT_MENTION' || type === 'COMMENT_REPLY';
  });
  readonly canToggleLiveMute = computed(
    () =>
      this.item().type === 'HOST_WENT_LIVE' && this.canOpenProfile() && this.liveMuted() !== null,
  );
  readonly timeLabel = computed(() => formatNotificationTime(this.item().createdAt, this.nowMs()));
  readonly avatarInitial = computed(() => {
    const trimmed = this.item().actorName?.trim();
    if (trimmed) return trimmed.charAt(0).toUpperCase();
    const titleInitial = this.displayTitle().trim().charAt(0).toUpperCase();
    return titleInitial || 'S';
  });

  onCheckRoom(event: MouseEvent, target: HTMLElement): void {
    if (!this.canCheckRoom()) return;
    if (event.detail === 0) target.focus({ preventScroll: true });
    this.checkRoom.emit(this.item());
  }

  onRowClick(): void {
    if (!this.clickable()) return;
    if (this.item().type === 'NEW_FOLLOWER') {
      this.openProfile.emit(this.item());
      return;
    }
    this.open.emit(this.item());
  }

  onAvatarClick(event: Event): void {
    event.stopPropagation();
    if (!this.canOpenProfile()) return;
    this.openProfile.emit(this.item());
  }

  onMessageClick(event: Event): void {
    event.stopPropagation();
    if (this.canMessage()) this.messageActor.emit(this.item());
  }

  onRemoveClick(event: Event): void {
    event.stopPropagation();
    this.remove.emit(this.item().id);
  }

  onFollowBackClick(event: Event): void {
    event.stopPropagation();
    if (!this.followBusy() && this.action()?.kind === 'followBack')
      this.followBack.emit(this.item());
  }

  onUnfollowClick(): void {
    if (!this.followBusy() && this.action()?.kind === 'following') this.unfollow.emit(this.item());
  }

  onToggleLiveMuteClick(): void {
    if (this.liveMuteBusy() || !this.canToggleLiveMute()) return;
    this.toggleLiveMute.emit(this.item());
  }
}
