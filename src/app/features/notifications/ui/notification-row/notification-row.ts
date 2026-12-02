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

  readonly open = output<NotificationDto>();
  readonly markRead = output<string>();

  readonly avatarFailed = linkedSignal<string | null, boolean>({
    source: () => this.item().actorAvatar,
    computation: () => false,
  });

  readonly typeLabel = computed(() => notificationTypeLabel(this.item().type));
  readonly typeIcon = computed(() => notificationTypeIcon(this.item().type));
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
}
