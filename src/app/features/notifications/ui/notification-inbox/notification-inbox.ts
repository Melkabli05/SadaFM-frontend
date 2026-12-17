import { DOCUMENT, isPlatformBrowser, NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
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
import { rxResource } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { RoomsApi } from '../../../rooms/data-access/rooms-api';
import { sameRoomIds, selectAvailabilityRoomIds, watchRoomAvailability } from '../../../rooms/data-access/room-availability-feed';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import { EmptyState } from '../../../../shared/ui/empty-state/empty-state';
import { PageHeader } from '../../../../shared/ui/page-header/page-header';
import {
  SegmentedControl,
  type SegmentedOption,
} from '../../../../shared/ui/segmented-control/segmented-control';
import { SkeletonLoader } from '../../../../shared/ui/skeleton-loader/skeleton-loader';
import { UserAvatar } from '../../../../shared/ui/user-avatar/user-avatar';
import type {
  NotificationDto,
  NotificationFeedEntry,
  NotificationFilter,
  NotificationRoomStatus,
} from '../../models/notification.model';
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
} from '../../utils/notification.utils';
import { NotificationRow } from '../notification-row/notification-row';
import { ChatsAvailability } from '../../../../core/services/chats-availability';
import { ClearNotificationsDialog } from './clear-notifications-dialog';
import { SwipeReveal } from '../../../../shared/ui/swipe-reveal/swipe-reveal';

const RELATIVE_TIME_TICK_MS = 30_000;

import { groupRoomActions } from '../../utils/notification-action';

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
    SkeletonLoader,
    UserAvatar,
    NotificationRow,
    SwipeReveal,
  ],
  templateUrl: './notification-inbox.html',
  styleUrls: ['./notification-inbox.scss', '../../../../shared/ui/swipe-reveal/_swipe-reveal.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationInbox {
  readonly store = inject(NotificationsStore);
  readonly chats = inject(ChatsAvailability);
  private readonly dialog = inject(MatDialog, { optional: true });
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  readonly swipedAlertId = signal<string | null>(null);
  readonly variant = input<'page' | 'drawer'>('page');
  readonly active = input(true);
  readonly headingId = input('notifications-h');

  readonly closeRequested = output<void>();
  readonly itemActivated = output<void>();

  private readonly scrollRegion = viewChild<ElementRef<HTMLElement>>('scrollRegion');

  private readonly knownIds = new Set<string>();
  private baselineReady = false;

  readonly nowMs = signal(Date.now());
  private readonly expandedItemIds = signal<ReadonlySet<string>>(new Set());
  readonly liveAnnouncement = signal('');

  private readonly online = signal(this.document.defaultView?.navigator.onLine !== false);
  private readonly pageVisible = signal(this.document.visibilityState !== 'hidden');
  readonly inviteCheck = linkedSignal({
    source: () => this.store.accountId?.() ?? null,
    computation: (): { id: string; attempt: number } | null => null,
  });
  private readonly inviteRoomIds = computed(() => this.store.filteredItems()
    .flatMap((item) => item.type === 'ROOM_DIRECT_INVITE' && item.referenceId?.trim()
      ? [item.referenceId.trim()] : []));
  private readonly availabilityParams = computed(() => {
    const account = this.store.accountId?.();
    if (!account || !this.active() || !this.online() || !this.pageVisible() ||
        !isPlatformBrowser(this.platformId)) return undefined;
    const retry = this.inviteCheck();
    const ids = selectAvailabilityRoomIds(this.inviteRoomIds(), retry ? [retry.id] : []);
    return ids.length ? { account, ids, attempt: retry?.attempt ?? 0 } : undefined;
  }, { equal: (a, b) => a === b || !!a && !!b && a.account === b.account &&
    a.attempt === b.attempt && sameRoomIds(a.ids, b.ids) });
  private readonly availability = rxResource({
    params: () => this.availabilityParams(),
    stream: ({ params }) => watchRoomAvailability(this.injector.get(RoomsApi), params.ids)
      .pipe(map((status) => ({ scope: params, status }))),
  });
  private readonly inviteStatuses = computed(() => {
    const scope = this.availabilityParams();
    const statuses = new Map<string, NotificationRoomStatus>();
    if (!scope) return statuses;
    const snapshot = this.availability.hasValue() ? this.availability.value() : undefined;
    const status = snapshot?.scope === scope ? snapshot.status : 'checking';
    for (const id of scope.ids) {
      statuses.set(id, typeof status === 'string' ? status : status.has(id) ? 'live' : 'unavailable');
    }
    return statuses;
  });

  readonly showPushPrompt = computed(() => this.store.showInboxPushBanner());

  readonly filterOptions = computed<readonly SegmentedOption<NotificationFilter>[]>(() => {
    const unread = this.store.unreadCount();
    return [
      { value: 'all', label: 'All' },
      // Only the unread count is shown, and only when there is one.
      { value: 'unread', label: 'Unread', count: unread > 0 ? unread : undefined },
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
    if (filter === 'unread') {
      const caughtUp = this.store.unreadCount() === 0;
      return {
        icon: caughtUp ? 'done_all' : 'notifications_none',
        title: caughtUp ? 'All caught up' : 'No unread alerts loaded',
        message: caughtUp
          ? 'You’ve read all your alerts.'
          : 'Try refreshing or loading more alerts.',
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
        title: 'All quiet here',
        message: 'New alerts will appear here.',
        action: 'Find people',
        route: '/people',
      };
    }
    return {
      icon: 'done_all',
      title: 'All caught up',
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
        const previousTop = items.findIndex((item) => this.knownIds.has(item.id));
        const incoming = items
          .slice(0, previousTop === -1 ? items.length : previousTop)
          .filter((item) => !this.knownIds.has(item.id));
        for (const item of items) this.knownIds.add(item.id);
        if (incoming.length === 0) {
          return;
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
          this.pageVisible.set(this.document.visibilityState !== 'hidden');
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
        const onConnectivity = () => this.online.set(win?.navigator.onLine !== false);
        onConnectivity();
        this.pageVisible.set(this.document.visibilityState !== 'hidden');
        this.document.addEventListener('visibilitychange', onVisibilityChange);
        win?.addEventListener('focus', onWindowFocus);
        win?.addEventListener('online', onConnectivity);
        win?.addEventListener('offline', onConnectivity);
        onCleanup(() => {
          this.store.setNotificationsPageActive?.(false);
          clearInterval(timer);
          this.document.removeEventListener('visibilitychange', onVisibilityChange);
          win?.removeEventListener('focus', onWindowFocus);
          win?.removeEventListener('online', onConnectivity);
          win?.removeEventListener('offline', onConnectivity);
        });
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

  collapsedGroupTitle(entry: Exclude<NotificationFeedEntry, { kind: 'notification' }>): string {
    if (entry.kind === 'followers') return formatFollowerGroupTitle(entry.items);
    return entry.kind === 'host-live'
      ? formatHostLiveGroupTitle(entry.items)
      : formatCommentGroupTitle(entry.items);
  }

  groupPanelId(key: string): string {
    return `${this.headingId()}-group-${encodeURIComponent(key)}`;
  }

  collapsedGroupTime(items: readonly NotificationDto[]): string {
    const newest = items[0];
    return newest ? formatNotificationTime(newest.createdAt, this.nowMs()) : '';
  }

  collapsedGroupUnread(items: readonly NotificationDto[]): number {
    return items.filter((item) => !item.read).length;
  }

  isGroupExpanded(items: readonly NotificationDto[]): boolean {
    const expanded = this.expandedItemIds();
    return items.some((item) => expanded.has(item.id));
  }

  setAlertSwipe(id: string, open: boolean): void {
    this.swipedAlertId.update((current) => (open ? id : current === id ? null : current));
  }

  closeSwipeOutside(event: PointerEvent): void {
    const id = this.swipedAlertId();
    if (
      id &&
      event.target instanceof Element &&
      event.target.closest<HTMLElement>('[data-swipe-alert-id]')?.dataset['swipeAlertId'] !== id
    ) {
      this.swipedAlertId.set(null);
    }
  }

  updateAlert(id: string, action: 'read' | 'remove'): void {
    const menus = Array.from(
      this.scrollRegion()?.nativeElement.querySelectorAll<HTMLButtonElement>(
        '[data-alert-menu-id]',
      ) ?? [],
    );
    const index = menus.findIndex((button) => button.dataset['alertMenuId'] === id);
    const trigger = menus[index];
    if (action === 'read') this.store.markRead(id);
    else {
      this.setAlertSwipe(id, false);
      this.store.deleteNotification(id);
    }

    if (!trigger) return;
    const groupKey = trigger
      .closest('.notifications-collapsed-group')
      ?.querySelector<HTMLButtonElement>('[data-alert-group-head]')?.dataset['alertGroupHead'];
    const candidateIds = [...menus.slice(index + 1), ...menus.slice(0, index).reverse()]
      .map((button) => button.dataset['alertMenuId'])
      .filter((value): value is string => Boolean(value));
    afterNextRender(
      () => {
        const active = this.document.activeElement;
        if (trigger.isConnected || (active && active !== this.document.body && active.isConnected))
          return;
        const region = this.scrollRegion()?.nativeElement;
        const current = Array.from(
          region?.querySelectorAll<HTMLButtonElement>('[data-alert-menu-id]') ?? [],
        );
        const next = candidateIds
          .map((candidate) => current.find((button) => button.dataset['alertMenuId'] === candidate))
          .find((button) => button !== undefined);
        const group = Array.from(
          region?.querySelectorAll<HTMLButtonElement>('[data-alert-group-head]') ?? [],
        ).find((button) => button.dataset['alertGroupHead'] === groupKey);
        (next ?? group ?? this.document.getElementById(this.headingId()))?.focus();
      },
      { injector: this.injector },
    );
  }

  toggleGroupExpanded(items: readonly NotificationDto[]): void {
    const expanded = this.isGroupExpanded(items);
    this.expandedItemIds.update((current) => {
      const available = new Set(this.store.items().map(({ id }) => id));
      const next = new Set([...current].filter((id) => available.has(id)));
      for (const item of items) {
        if (expanded) next.delete(item.id);
        else next.add(item.id);
      }
      return next;
    });
  }

  groupedItemTitle(item: NotificationDto): string {
    return formatGroupedItemTitle(item);
  }

  groupedItemIcon(item: NotificationDto): string {
    return notificationTypeIcon(item.type);
  }

  groupedItemStatus(item: NotificationDto): string {
    const status = this.store.roomStatusFor(item);
    const time = formatNotificationTime(item.createdAt, this.nowMs());
    const label =
      status === 'ended'
        ? 'Room ended'
        : status === 'unavailable'
          ? 'Room unavailable'
          : status === 'live'
            ? 'Live now'
            : '';
    return [time, label].filter(Boolean).join(' · ');
  }

  groupRoomActions(items: readonly NotificationDto[]) {
    return groupRoomActions(items, (item) => this.store.actionFor(item));
  }

  groupActorInitial(items: readonly NotificationDto[]): string {
    return items[0]?.actorName?.trim()?.charAt(0)?.toUpperCase() || 'S';
  }

  setFilter(filter: NotificationFilter): void {
    this.swipedAlertId.set(null);
    if (this.store.filter() === filter) {
      return;
    }
    this.store.setFilter(filter);
    const region = this.scrollRegion()?.nativeElement;
    if (region) {
      region.scrollTop = 0;
    }
  }

  inviteStatus(item: NotificationDto): NotificationRoomStatus {
    const fallback = this.store.roomStatusFor(item);
    if (item.type !== 'ROOM_DIRECT_INVITE' || fallback === 'ended' || fallback === 'unavailable') return fallback;
    if (!this.online()) return 'offline';
    return this.inviteStatuses().get(item.referenceId?.trim() ?? '') ?? 'unknown';
  }

  checkInvite(item: NotificationDto): void {
    const id = item.referenceId?.trim();
    if (!id || item.type !== 'ROOM_DIRECT_INVITE' || this.inviteStatus(item) !== 'unknown' ||
        !this.inviteRoomIds().includes(id)) return;
    this.inviteCheck.update((previous) => ({ id, attempt: (previous?.attempt ?? 0) + 1 }));
  }

  onOpenNotification(item: NotificationDto): void {
    if (item.type === 'ROOM_DIRECT_INVITE') {
      if (this.inviteStatus(item) === 'live' && this.store.openNotification(item, 'inbox', true)) {
        this.itemActivated.emit();
      }
    } else if (this.store.openNotification(item)) {
      this.itemActivated.emit();
    }
  }

  onOpenActorProfile(item: NotificationDto): void {
    if (!this.store.canOpenActor(item)) return;
    this.store.markRead(item.id);
    this.store.openActorProfile(item);
    this.itemActivated.emit();
  }

  async onMessageActor(item: NotificationDto): Promise<void> {
    const recipientId = item.actorId?.trim();
    const accountId = this.chats.accountId();
    if (
      !accountId ||
      !this.chats.available() ||
      !recipientId ||
      recipientId === accountId ||
      !this.store.canOpenActor(item)
    )
      return;
    if (
      (await this.router.navigate(['/chats'], {
        queryParams: { recipientId },
        info: item.actorName
          ? {
              chatRecipient: {
                id: recipientId,
                displayName: item.actorName,
                avatarUrl: item.actorAvatar,
              },
            }
          : undefined,
      })) &&
      accountId === this.chats.accountId()
    ) {
      this.store.markRead(item.id);
      this.itemActivated.emit();
    }
  }

  onEnablePush(): void {
    this.store.enablePushWithFeedback();
  }
}
