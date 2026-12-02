import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { SkeletonLoader } from '../../../../shared/ui/skeleton-loader/skeleton-loader';
import type { NotificationFilter } from '../../models/notification.model';
import { NotificationsStore } from '../../store/notifications.store';
import { NotificationRow } from '../../ui/notification-row/notification-row';
import { groupNotificationsByDay } from '../../utils/notification.utils';

const RELATIVE_TIME_TICK_MS = 60_000;

@Component({
  selector: 'app-notifications-page',
  imports: [
    MatButtonModule,
    MatCardModule,
    MatDividerModule,
    MatIconModule,
    MatTooltipModule,
    SkeletonLoader,
    NotificationRow,
  ],
  templateUrl: './notifications-page.html',
  styleUrl: './notifications-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationsPage {
  readonly store = inject(NotificationsStore);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  readonly nowMs = signal(Date.now());

  readonly canMarkAllRead = computed(
    () => this.store.unreadCount() > 0 || this.store.items().some((item) => !item.read),
  );

  readonly filterTabs = computed(() => {
    const counts = this.store.filterCounts();
    return [
      { id: 'all' as const, label: 'All', count: counts.all },
      { id: 'unread' as const, label: 'Unread', count: counts.unread },
      { id: 'live' as const, label: 'Rooms', count: counts.live },
      { id: 'social' as const, label: 'Social', count: counts.social },
    ];
  });

  readonly groups = computed(() =>
    groupNotificationsByDay(this.store.filteredItems(), this.nowMs()),
  );

  readonly showGroupLabels = computed(() => {
    const current = this.groups();
    return current.length > 1 || (current.length === 1 && current[0]?.key === 'earlier');
  });

  readonly subtitleText = computed(() => {
    const unread = this.store.unreadCount();
    if (unread > 0) {
      return unread === 1 ? '1 unread alert' : `${unread} unread alerts`;
    }
    return this.store.items().length > 0
      ? 'All caught up on rooms and mentions'
      : 'Live rooms from hosts you follow, invites, and replies.';
  });

  readonly emptyMessage = computed(() => {
    switch (this.store.filter()) {
      case 'unread':
        return 'No unread alerts right now.';
      case 'live':
        return 'No live room alerts or invites yet.';
      case 'social':
        return 'No replies, mentions, or follower alerts yet.';
      default:
        return "You're all caught up.";
    }
  });

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      const timer = setInterval(() => this.nowMs.set(Date.now()), RELATIVE_TIME_TICK_MS);
      this.destroyRef.onDestroy(() => clearInterval(timer));
    }
  }

  setFilter(filter: NotificationFilter): void {
    this.store.setFilter(filter);
  }

  onEnablePush(): void {
    this.store.enablePushWithFeedback();
  }
}
