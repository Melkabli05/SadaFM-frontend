import { DOCUMENT, isPlatformBrowser, NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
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
import { CountBadge } from '../../../../shared/ui/count-badge/count-badge';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import { EmptyState } from '../../../../shared/ui/empty-state/empty-state';
import { PageHeader } from '../../../../shared/ui/page-header/page-header';
import {
  SegmentedControl,
  type SegmentedOption,
} from '../../../../shared/ui/segmented-control/segmented-control';
import { SkeletonLoader } from '../../../../shared/ui/skeleton-loader/skeleton-loader';
import { UserAvatar } from '../../../../shared/ui/user-avatar/user-avatar';
import type { NotificationDto, NotificationFilter } from '../../models/notification.model';
import { NotificationsStore } from '../../store/notifications.store';
import {
  formatCommentGroupTitle,
  formatFollowerGroupTitle,
  formatHostLiveGroupTitle,
  formatNotificationTime,
  formatGroupedItemTitle,
  formatNotificationTitle,
  notificationTypeIcon,
  groupNotificationsByDay,
  isNotificationClickable,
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
    SegmentedControl,
    MatIconModule,
    MatMenuModule,
    MatProgressBarModule,
    MatTooltipModule,
    AppButton,
    EmptyState,
    PageHeader,
    CountBadge,
    SkeletonLoader,
    UserAvatar,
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
  private readonly injector = inject(Injector);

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

  readonly filterOptions = computed<readonly SegmentedOption<NotificationFilter>[]>(() => {
    const counts = this.store.filterCounts();
    return [
      { value: 'all', label: 'All' },
      // Only the unread count is shown, and only when there is one.
      { value: 'unread', label: 'Unread', count: counts.unread > 0 ? counts.unread : undefined },
      { value: 'live', label: 'Rooms' },
      { value: 'social', label: 'Social' },
    ];
  });

  readonly groups = computed(() =>
    groupNotificationsByDay(this.store.filteredItems(), this.nowMs()),
  );

  // Date-group headings ("Today" / "Earlier" / …) only make sense for the
  // full chronological list. Under the Unread filter a lone older item
  // would sit under a misleading "Earlier" heading, so hide them there.
  readonly showGroupLabels = computed(
    () => this.store.filter() !== 'unread' && this.groups().length > 0,
  );

  readonly emptyState = computed(() => {
    const filter = this.store.filter();
    if (filter === 'unread' && this.store.items().length > 0) {
      return {
        icon: 'done_all',
        title: "You're all caught up",
        message: '',
        action: 'View all',
        route: '/notifications',
      };
    }
    if (filter === 'live') {
      return {
        icon: 'headphones',
        title: 'No room alerts',
        message: 'Room invitations and live alerts will appear here.',
        action: 'Browse rooms',
        route: '/rooms',
      };
    }
    if (filter === 'social') {
      return {
        icon: 'group',
        title: 'No social alerts',
        message: 'Replies, mentions and new followers will appear here.',
        action: 'Find people',
        route: '/people',
      };
    }
    if (this.store.items().length === 0) {
      return {
        icon: 'notifications_none',
        title: 'No alerts yet',
        message: 'Activity from your connections will appear here.',
        action: 'Find people',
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
        this.liveAnnouncement.set('Alert history cleared');
      });
  }

  openNotificationSettings(): void {
    void this.router.navigate(['/profile/account/notifications']);
  }

  openEmptyStateAction(): void {
    if (this.emptyState().action === 'View all') {
      this.setFilter('all');
      return;
    }
    void this.router.navigate([this.emptyState().route]);
  }

  openFollowerGroup(items: readonly NotificationDto[]): void {
    for (const item of items) this.store.markRead(item.id);
    void this.router.navigate(['/profile/connections'], {
      queryParams: { list: 'followers' },
    });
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

  updateAlert(id: string, action: 'read' | 'remove'): void {
    const menus = Array.from(
      this.scrollRegion()?.nativeElement.querySelectorAll<HTMLButtonElement>('[data-alert-menu-id]') ?? [],
    );
    const index = menus.findIndex((button) => button.dataset['alertMenuId'] === id);
    const trigger = menus[index];
    if (action === 'read') this.store.markRead(id);
    else this.store.deleteNotification(id);

    if (!trigger) return;
    afterNextRender(() => {
      const active = this.document.activeElement;
      if (trigger.isConnected || (active && active !== this.document.body && active.isConnected)) return;
      const next = menus.slice(index + 1).find((button) => button.isConnected);
      const previous = menus.slice(0, index).reverse().find((button) => button.isConnected);
      (next ?? previous ?? this.document.getElementById(this.headingId()))?.focus();
    }, { injector: this.injector });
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

  groupedItemTitle(item: NotificationDto): string {
    return formatGroupedItemTitle(item);
  }

  groupedItemIcon(item: NotificationDto): string {
    return notificationTypeIcon(item.type);
  }

  groupedItemStatus(item: NotificationDto): string {
    const status = this.store.roomStatusFor(item);
    if (status === 'live') return 'Live now';
    if (status === 'ended') return 'Room ended';
    return formatNotificationTime(item.createdAt, this.nowMs());
  }

  groupedItemAction(item: NotificationDto): string | null {
    const status = this.store.roomStatusFor(item);
    if (!isNotificationClickable(item, status)) return null;
    return item.type === 'HOST_WENT_LIVE' && status === 'live' ? 'Join' : 'View';
  }

  groupActorInitial(items: readonly NotificationDto[]): string {
    return items[0]?.actorName?.trim()?.charAt(0)?.toUpperCase() || 'S';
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
