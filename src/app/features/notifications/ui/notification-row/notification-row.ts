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
import { MatTooltipModule } from '@angular/material/tooltip';
import { avatarChipClassFor } from '../../../../shared/utils/avatar-chip.utils';
import type { NotificationDto, NotificationRoomStatus } from '../../models/notification.model';
import {
  formatNotificationTime,
  formatNotificationTitle,
  isNotificationClickable,
  isRoomNotification,
  notificationActionLabel,
  notificationTypeIcon,
  notificationTypeLabel,
} from '../../utils/notification.utils';

@Component({
  selector: 'app-notification-row',
  imports: [MatButtonModule, MatIconModule, MatTooltipModule],
  templateUrl: './notification-row.html',
  styleUrl: './notification-row.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationRow {
  readonly item = input.required<NotificationDto>();
  readonly roomStatus = input<NotificationRoomStatus>('unknown');
  readonly nowMs = input(Date.now());
  readonly isNew = input(false);

  readonly open = output<NotificationDto>();
  readonly markRead = output<string>();

  readonly avatarFailed = linkedSignal<string | null, boolean>({
    source: () => this.item().actorAvatar,
    computation: () => false,
  });

  readonly typeLabel = computed(() => notificationTypeLabel(this.item().type));
  readonly typeIcon = computed(() => notificationTypeIcon(this.item().type));
  readonly displayTitle = computed(() => formatNotificationTitle(this.item()));
  readonly clickable = computed(() =>
    isNotificationClickable(this.item(), this.roomStatus()),
  );
  readonly actionLabel = computed(() =>
    notificationActionLabel(this.item().type, this.roomStatus()),
  );
  readonly isLiveRoomAction = computed(
    () => this.roomStatus() === 'live' && isRoomNotification(this.item().type),
  );
  readonly isCommentType = computed(() => {
    const type = this.item().type;
    return type === 'COMMENT_MENTION' || type === 'COMMENT_REPLY';
  });
  readonly timeLabel = computed(() =>
    formatNotificationTime(this.item().createdAt, this.nowMs()),
  );
  readonly chipClass = computed(() =>
    avatarChipClassFor(this.item().actorId || this.item().id),
  );
  readonly avatarInitial = computed(() => {
    const trimmed = this.item().actorName?.trim();
    return trimmed ? trimmed.charAt(0).toUpperCase() : 'S';
  });

  onRowClick(): void {
    if (!this.clickable()) return;
    this.open.emit(this.item());
  }
}
