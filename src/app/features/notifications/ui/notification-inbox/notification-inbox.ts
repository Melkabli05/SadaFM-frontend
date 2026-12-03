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
import { MatCardModule } from '@angular/material/card';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { SkeletonLoader } from '../../../../shared/ui/skeleton-loader/skeleton-loader';
import type { NotificationDto, NotificationFilter } from '../../models/notification.model';
import { NotificationsStore } from '../../store/notifications.store';
import { formatNotificationTitle, groupNotificationsByDay, isNotificationClickable } from '../../utils/notification.utils';
import { NotificationRow } from '../notification-row/notification-row';

const RELATIVE_TIME_TICK_MS = 30_000;
const FRESH_ARRIVAL_HIGHLIGHT_MS = 3_000;

@Component({
  selector: 'app-notification-inbox',
  imports: [
    NgTemplateOutlet,
    MatButtonModule,
    MatCardModule,
    MatDividerModule,
    MatIconModule,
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
  readonly liveAnnouncement = signal('');

  readonly showPushPrompt = computed(() => {
    if (this.variant() === 'drawer' && typeof this.store.showPushSoftAsk === 'function') {
      return this.store.showPushSoftAsk();
    }
    return this.store.showInboxPushBanner();
  });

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
      return unread === 1 ? '1 unread notification' : `${unread} unread notifications`;
    }
    return this.store.items().length > 0
      ? "You're all caught up on rooms and activity"
      : 'See when hosts you follow go live, invite you, or reply.';
  });

  readonly clearTabLabel = computed(() => {
    switch (this.store.filter()) {
      case 'unread':
        return 'Clear unread';
      case 'live':
        return 'Clear rooms';
      case 'social':
        return 'Clear social';
      default:
        return 'Clear all';
    }
  });

  readonly clearTabAriaLabel = computed(() => {
    switch (this.store.filter()) {
      case 'unread':
        return 'Clear all unread notifications';
      case 'live':
        return 'Clear all room notifications';
      case 'social':
        return 'Clear all social notifications';
      default:
        return 'Clear all notifications';
    }
  });

  readonly canClearActiveTab = computed(() => {
    switch (this.store.filter()) {
      case 'all':
        return this.store.items().length > 0 || this.store.unreadCount() > 0;
      case 'unread':
        return this.store.filteredItems().length > 0 || this.store.unreadCount() > 0;
      default:
        return this.store.filteredItems().length > 0;
    }
  });

  readonly emptyMessage = computed(() => {
    switch (this.store.filter()) {
      case 'unread':
        return 'No unread notifications right now.';
      case 'live':
        return 'No live rooms or invites yet.';
      case 'social':
        return 'No replies, mentions, or new followers yet.';
      default:
        return "You're all caught up.";
    }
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

  onRefresh(): void {
    this.nowMs.set(Date.now());
    this.store.refresh();
  }

  onClearTab(): void {
    const active = this.store.filter();
    this.store.clearNotifications(active);
    switch (active) {
      case 'unread':
        this.liveAnnouncement.set('Cleared unread notifications');
        break;
      case 'live':
        this.liveAnnouncement.set('Cleared room notifications');
        break;
      case 'social':
        this.liveAnnouncement.set('Cleared social notifications');
        break;
      default:
        this.liveAnnouncement.set('Cleared all notifications');
        break;
    }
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
