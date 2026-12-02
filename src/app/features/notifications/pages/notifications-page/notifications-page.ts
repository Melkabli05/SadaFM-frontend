import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { ToastNotifier } from '../../../../core/services/toast-notifier';
import { SkeletonLoader } from '../../../../shared/ui/skeleton-loader/skeleton-loader';
import type { NotificationDto, NotificationType } from '../../models/notification.model';
import { NotificationsStore } from '../../store/notifications.store';

function iconForNotificationType(type: NotificationType): string {
  switch (type) {
    case 'HOST_WENT_LIVE':
      return 'podcasts';
    case 'ROOM_DIRECT_INVITE':
      return 'mail';
    case 'COMMENT_MENTION':
      return 'alternate_email';
    case 'COMMENT_REPLY':
      return 'reply';
    case 'NEW_FOLLOWER':
      return 'person_add';
  }
}

function formatRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

@Component({
  selector: 'app-notifications-page',
  imports: [
    MatButtonModule,
    MatCardModule,
    MatDividerModule,
    MatIconModule,
    MatListModule,
    SkeletonLoader,
  ],
  templateUrl: './notifications-page.html',
  styleUrl: './notifications-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationsPage {
  readonly store = inject(NotificationsStore);
  private readonly toast = inject(ToastNotifier, { optional: true });

  readonly canMarkAllRead = computed(
    () => this.store.unreadCount() > 0 || this.store.items().some((item) => !item.read),
  );

  iconFor(type: NotificationType): string {
    return iconForNotificationType(type);
  }

  relativeTime(iso: string): string {
    return formatRelativeTime(iso);
  }

  avatarInitial(item: NotificationDto): string {
    const trimmed = item.actorName?.trim();
    return trimmed ? trimmed.charAt(0).toUpperCase() : 'S';
  }

  onEnablePush(): void {
    this.store.enablePushFromClick((ok) => {
      if (ok) {
        this.toast?.show('Live alerts enabled.');
      } else if (this.store.pushCapability() === 'denied') {
        this.toast?.show('Notifications are blocked in your browser settings.');
      }
    });
  }
}
