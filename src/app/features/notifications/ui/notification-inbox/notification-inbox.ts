import { DOCUMENT, isPlatformBrowser, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  PLATFORM_ID,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatDialog } from '@angular/material/dialog';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router } from '@angular/router';
import { SkeletonLoader } from '../../../../shared/ui/skeleton-loader/skeleton-loader';
import type { NotificationDto, NotificationFilter } from '../../models/notification.model';
import { NotificationsStore } from '../../store/notifications.store';
import {
  formatCommentGroupTitle,
  formatFollowerGroupTitle,
  formatHostLiveGroupTitle,
  formatNotificationTime,
  formatNotificationTitle,
  formatUnreadDigest,
  groupNotificationsByDay,
  isNotificationClickable,
  isRoomNotification,
} from '../../utils/notification.utils';
import { NotificationRow } from '../notification-row/notification-row';
import { ClearNotificationsDialog } from './clear-notifications-dialog';

const RELATIVE_TIME_TICK_MS = 30_000;
const FRESH_ARRIVAL_HIGHLIGHT_MS = 3_000;

@Component({
  selector: 'app-notification-inbox',
  imports: [
    NgTemplateOutlet,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatProgressBarModule,
    MatTooltipModule,
    SkeletonLoader,
    NotificationRow,
  ],
  templateUrl: './notification-inbox.html',
  styleUrl: './notification-inbox.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationInbox {
  readonly store = inject(NotificationsStore);
  private readonly dialog = inject(MatDialog, { optional: true });
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);

  readonly variant = input<'page' | 'drawer'>('page');
  readonly active = input(true);
  readonly headingId = input('notifications-h');

  readonly closeRequested = output<void>();
  readonly itemActivated = output<void>();

  private readonly scrollRegion = viewChild<ElementRef<HTMLElement>>('scrollRegion');

  private readonly knownIds = new Set<string>();
  private baselineReady = false;
  private readonly highlightTimers = new Map<string, ReturnType<typeof setTimeout>>();

  readonly nowMs = signal(Date.now());
  readonly freshArrivalIds = signal<ReadonlySet<string>>(new Set());
  readonly expandedGroupKeys = signal<ReadonlySet<string>>(new Set());
  readonly liveAnnouncement = signal('');

  readonly showPushPrompt = computed(() => this.store.showInboxPushBanner());

  readonly filterTabs = computed(() => {
    const counts = this.store.filterCounts();
    return [
      { id: 'all' as const, label: 'All', count: counts.all },
      { id: 'unread' as const, label: 'Unread', count: counts.unread },
      { id: 'live' as const, label: 'Rooms', count: 0 },
      { id: 'social' as const, label: 'Social', count: 0 },
    ];
  });

  readonly happeningNowItems = computed(() =>
    this.store
      .filteredItems()
      .filter((item) => isRoomNotification(item.type) && this.store.roomStatusFor(item) === 'live'),
  );

  readonly groups = computed(() => {
    const happeningNowIds = new Set(this.happeningNowItems().map((item) => item.id));
    return groupNotificationsByDay(
      this.store.filteredItems().filter((item) => !happeningNowIds.has(item.id)),
      this.nowMs(),
    );
  });

  readonly showGroupLabels = computed(() => this.groups().length > 0);

  readonly unreadDigest = computed(() => formatUnreadDigest(this.store.items()));

  readonly subtitleText = computed<string | null>(() => {
    const unread = this.store.unreadCount();
    if (unread > 0) {
      return unread === 1 ? '1 unread notification' : `${unread} unread notifications`;
    }
    if (this.store.filter() === 'unread' && this.store.items().length > 0) return null;
    return this.store.items().length > 0
      ? "You're all caught up"
      : 'See when hosts you follow go live, invite you, or reply.';
  });

  readonly emptyState = computed(() => {
    const filter = this.store.filter();
    if (filter === 'unread' && this.store.items().length > 0) {
      return {
        icon: 'done_all',
        title: "You're all caught up",
        message: '',
        action: 'Explore rooms',
        route: '/rooms',
      };
    }
    if (filter === 'live') {
      return {
        icon: 'headphones',
        title: 'No room notifications',
        message: 'Room invitations and live alerts will appear here.',
        action: 'Browse rooms',
        route: '/rooms',
      };
    }
    if (filter === 'social') {
      return {
        icon: 'group',
        title: 'No social notifications yet',
        message: 'Replies, mentions and new followers will appear here.',
        action: 'Discover people',
        route: '/people',
      };
    }
    if (this.store.items().length === 0) {
      return {
        icon: 'notifications_none',
        title: 'No notifications yet',
        message: 'Activity from people you follow will appear here.',
        action: 'Discover people',
        route: '/people',
      };
    }
    return {
      icon: 'done_all',
      title: "You're all caught up",
      message: '',
      action: 'Explore rooms',
      route: '/rooms',
    };
  });

  constructor() {
    effect(() => {
      const items = this.store.items();
      const loading = this.store.loading();
      untracked(() => {
        this.nowMs.set(Date.now());
        if (!this.baselineReady) {
          if (!loading || items.length > 0) {
            for (const item of items) {
              this.knownIds.add(item.id);
            }
            this.baselineReady = true;
          }
          return;
        }
        const incoming = items.filter((item) => !this.knownIds.has(item.id));
        if (incoming.length === 0) {
          return;
        }
        for (const item of incoming) {
          this.knownIds.add(item.id);
          this.markFreshArrival(item.id);
        }
        const latest = incoming[0];
        if (latest) {
          this.liveAnnouncement.set(
            incoming.length === 1
              ? `New notification: ${formatNotificationTitle(latest)}`
              : `${incoming.length} new notifications`,
          );
        }
      });
    });

    if (isPlatformBrowser(this.platformId)) {
      effect((onCleanup) => {
        if (!this.active()) {
          return;
        }
        untracked(() => {
          this.nowMs.set(Date.now());
          this.store.setNotificationsPageActive?.(true);
        });
        const timer = setInterval(() => this.nowMs.set(Date.now()), RELATIVE_TIME_TICK_MS);
        const onVisibilityChange = (): void => {
          if (this.document.visibilityState === 'visible') {
            this.nowMs.set(Date.now());
            this.store.syncOnFocus?.();
          }
        };
        const onWindowFocus = (): void => {
          this.nowMs.set(Date.now());
          this.store.syncOnFocus?.();
        };
        const win = this.document.defaultView;
        this.document.addEventListener('visibilitychange', onVisibilityChange);
        win?.addEventListener('focus', onWindowFocus);
        onCleanup(() => {
          this.store.setNotificationsPageActive?.(false);
          clearInterval(timer);
          this.document.removeEventListener('visibilitychange', onVisibilityChange);
          win?.removeEventListener('focus', onWindowFocus);
        });
      });

      this.destroyRef.onDestroy(() => {
        for (const handle of this.highlightTimers.values()) {
          clearTimeout(handle);
        }
        this.highlightTimers.clear();
      });
    }
  }

  confirmClearHistory(): void {
    if (!this.dialog) return;
    this.dialog
      .open<ClearNotificationsDialog, void, boolean>(ClearNotificationsDialog, {
        width: '420px',
        maxWidth: 'calc(100vw - 32px)',
        ariaLabelledBy: 'clearNotificationsTitle',
      })
      .afterClosed()
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.store.clearNotifications('all');
        this.liveAnnouncement.set('Notification history cleared');
      });
  }

  openNotificationSettings(): void {
    void this.router.navigate(['/profile/account/notifications']);
  }

  openEmptyStateAction(): void {
    void this.router.navigate([this.emptyState().route]);
  }

  openFollowerGroup(items: readonly NotificationDto[]): void {
    for (const item of items) this.store.markRead(item.id);
    void this.router.navigate(['/profile/connections'], { queryParams: { list: 'followers' } });
  }

  followerGroupTitle(items: readonly NotificationDto[]): string {
    return formatFollowerGroupTitle(items);
  }

  collapsedGroupTitle(entry: {
    readonly kind: 'host-live' | 'comments';
    readonly items: readonly NotificationDto[];
  }): string {
    return entry.kind === 'host-live'
      ? formatHostLiveGroupTitle(entry.items)
      : formatCommentGroupTitle(entry.items);
  }

  collapsedGroupTime(items: readonly NotificationDto[]): string {
    const newest = items[0];
    return newest ? formatNotificationTime(newest.createdAt, this.nowMs()) : '';
  }

  collapsedGroupUnread(items: readonly NotificationDto[]): number {
    return items.filter((item) => !item.read).length;
  }

  isGroupExpanded(key: string): boolean {
    return this.expandedGroupKeys().has(key);
  }

  toggleGroupExpanded(key: string): void {
    this.expandedGroupKeys.update((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  followerGroupTime(items: readonly NotificationDto[]): string {
    const oldest = items.reduce((value, item) => {
      const timestamp = Date.parse(item.createdAt);
      return Number.isNaN(timestamp) ? value : Math.min(value, timestamp);
    }, Number.POSITIVE_INFINITY);
    if (!Number.isFinite(oldest)) return 'In the last few minutes';
    const minutes = Math.max(1, Math.ceil((this.nowMs() - oldest) / 60_000));
    return `In the last ${minutes} minute${minutes === 1 ? '' : 's'}`;
  }

  setFilter(filter: NotificationFilter): void {
    if (this.store.filter() === filter) {
      return;
    }
    this.store.setFilter(filter);
    const region = this.scrollRegion()?.nativeElement;
    if (region) {
      region.scrollTop = 0;
    }
  }

  onFilterTabKeydown(event: KeyboardEvent, index: number): void {
    const tabs = this.filterTabs();
    let nextIndex = -1;
    switch (event.key) {
      case 'ArrowRight':
        nextIndex = (index + 1) % tabs.length;
        break;
      case 'ArrowLeft':
        nextIndex = (index - 1 + tabs.length) % tabs.length;
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = tabs.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    const nextTab = tabs[nextIndex];
    if (!nextTab) {
      return;
    }
    this.setFilter(nextTab.id);
    const tablist = (event.currentTarget as HTMLElement | null)?.closest('[role="tablist"]');
    const tabButtons = tablist?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    tabButtons?.item(nextIndex)?.focus();
  }

  onOpenNotification(item: NotificationDto): void {
    const status = this.store.roomStatusFor(item);
    this.store.openNotification(item);
    if (isNotificationClickable(item, status)) {
      this.itemActivated.emit();
    }
  }

  onOpenActorProfile(item: NotificationDto): void {
    this.store.markRead(item.id);
    this.store.openActorProfile(item);
    this.itemActivated.emit();
  }

  onEnablePush(): void {
    this.store.enablePushWithFeedback();
  }

  private markFreshArrival(id: string): void {
    this.freshArrivalIds.update((prev) => new Set(prev).add(id));
    const existing = this.highlightTimers.get(id);
    if (existing) {
      clearTimeout(existing);
    }
    const handle = setTimeout(() => {
      this.highlightTimers.delete(id);
      this.freshArrivalIds.update((prev) => {
        if (!prev.has(id)) return prev;
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }, FRESH_ARRIVAL_HIGHLIGHT_MS);
    this.highlightTimers.set(id, handle);
  }
}
