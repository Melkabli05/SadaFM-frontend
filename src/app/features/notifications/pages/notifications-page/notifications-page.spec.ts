import { computed, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import type {
  NotificationDto,
  NotificationFilter,
  PushCapability,
} from '../../models/notification.model';
import { NotificationsStore } from '../../store/notifications.store';
import { matchesNotificationFilter } from '../../utils/notification.utils';
import { ChatsAvailability } from '../../../../core/services/chats-availability';
import { resolveNotificationAction } from '../../utils/notification-action';
import { NotificationsPage } from './notifications-page';

const SAMPLE_ITEMS: readonly NotificationDto[] = [
  {
    id: 'n1',
    actorId: 'u1',
    actorName: 'Amina',
    actorAvatar: null,
    type: 'HOST_WENT_LIVE',
    referenceId: 'r1',
    title: 'Amina started a live room',
    body: 'Arabic Conversation',
    read: false,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'n2',
    actorId: 'u2',
    actorName: 'Omar',
    actorAvatar: null,
    type: 'NEW_FOLLOWER',
    referenceId: null,
    title: 'Omar started following you',
    body: null,
    read: true,
    createdAt: new Date(Date.now() - 86_400_000).toISOString(),
  },
];

describe('NotificationsPage', () => {
  const filter = signal<NotificationFilter>('all');
  const items = signal<readonly NotificationDto[]>(SAMPLE_ITEMS);
  const unreadCount = signal(1);
  const showInboxPushBanner = signal(true);
  const pushCapability = signal<PushCapability>('promptable');
  const liveRoomIds = signal<ReadonlySet<string>>(new Set(['r1']));
  const markRead = vi.fn();
  const markAllRead = vi.fn();
  const openNotification = vi.fn();
  const openActorProfile = vi.fn();
  const dismissPushSoftAsk = vi.fn(() => showInboxPushBanner.set(false));
  const clearNotifications = vi.fn();
  const deleteNotification = vi.fn();
  const setNotificationsPageActive = vi.fn();
  const routerNavigate = vi.fn().mockResolvedValue(true);
  const dialogOpen = vi.fn(() => ({ afterClosed: () => of(true) }));

  beforeEach(async () => {
    filter.set('all');
    items.set(SAMPLE_ITEMS);
    unreadCount.set(1);
    showInboxPushBanner.set(true);
    pushCapability.set('promptable');
    liveRoomIds.set(new Set(['r1']));
    for (const spy of [
      markRead,
      markAllRead,
      openNotification,
      openActorProfile,
      dismissPushSoftAsk,
      clearNotifications,
      deleteNotification,
      setNotificationsPageActive,
      routerNavigate,
      dialogOpen,
    ]) {
      spy.mockClear();
    }
    routerNavigate.mockResolvedValue(true);
    dialogOpen.mockImplementation(() => ({ afterClosed: () => of(true) }));

    await TestBed.configureTestingModule({
      imports: [NotificationsPage],
      providers: [
        provideZonelessChangeDetection(),
        { provide: Router, useValue: { navigate: routerNavigate } },
        { provide: MatDialog, useValue: { open: dialogOpen } },
        {
          provide: ChatsAvailability,
          useValue: { available: signal(false), accountId: signal(null) },
        },
        {
          provide: NotificationsStore,
          useValue: {
            items: items.asReadonly(),
            unreadCount: unreadCount.asReadonly(),
            filter: filter.asReadonly(),
            filteredItems: computed(() =>
              items().filter((item) => matchesNotificationFilter(item, filter())),
            ),
            filterCounts: computed(() => ({
              all: items().length,
              unread: items().filter((item) => !item.read).length,
              live: 0,
              social: 0,
            })),
            loading: signal(false).asReadonly(),
            clearing: signal(false).asReadonly(),
            refreshing: signal(false).asReadonly(),
            loadingMore: signal(false).asReadonly(),
            hasMore: signal(false).asReadonly(),
            error: signal<string | null>(null).asReadonly(),
            pushCapability: pushCapability.asReadonly(),
            pushSubscribing: signal(false).asReadonly(),
            showInboxPushBanner: showInboxPushBanner.asReadonly(),
            setFilter: (next: NotificationFilter) => filter.set(next),
            roomStatusFor: (item: NotificationDto) => {
              if (!item.referenceId || item.type === 'NEW_FOLLOWER') return 'unknown';
              return liveRoomIds().has(item.referenceId) ? 'live' : 'ended';
            },
            actionFor: (item: NotificationDto) =>
              resolveNotificationAction(item, {
                room: item.referenceId && liveRoomIds().has(item.referenceId) ? 'live' : 'ended',
                followsMe: item.type === 'NEW_FOLLOWER',
                following: false,
              }),
            actionContextFor: () => ({ following: false, followsMe: true }),
            verifyLiveMute: vi.fn(),
            canOpenActor: () => true,
            canFollowActorBack: () => true,
            isFollowingActor: () => false,
            isFollowingActorBusy: () => false,
            liveMutedFor: () => false,
            isLiveMuteBusy: () => false,
            toggleLiveMute: vi.fn(),
            followBack: vi.fn(),
            refresh: vi.fn(),
            syncOnFocus: vi.fn(),
            setNotificationsPageActive,
            loadMore: vi.fn(),
            markRead,
            markAllRead,
            deleteNotification,
            clearNotifications,
            openNotification,
            openActorProfile,
            enablePushWithFeedback: vi.fn(),
            dismissPushSoftAsk,
          },
        },
      ],
    }).compileComponents();
  });

  it('uses the same filters, unread count and push prompt on the mobile destination', () => {
    const fixture = TestBed.createComponent(NotificationsPage);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('app-notification-row')).toHaveLength(2);
    expect(fixture.nativeElement.querySelector('.notifications-push-banner')).toBeTruthy();
    const filters = fixture.nativeElement.querySelector(
      '[aria-label="Filter alerts"]',
    ) as HTMLElement;
    const unread = Array.from(filters.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Unread'),
    );
    expect(unread?.querySelector('.segmented-count')?.textContent).toContain('1');
    expect(filters.querySelectorAll('.segmented-count')).toHaveLength(1);
    unread?.click();
    fixture.detectChanges();
    expect(filter()).toBe('unread');
    expect(fixture.nativeElement.querySelectorAll('app-notification-row')).toHaveLength(1);

    const closePrompt: HTMLButtonElement | null = fixture.nativeElement.querySelector(
      '.notifications-push-close',
    );
    closePrompt?.click();
    fixture.detectChanges();
    expect(dismissPushSoftAsk).toHaveBeenCalledOnce();
    expect(fixture.nativeElement.querySelector('.notifications-push-banner')).toBeNull();
  });

  it('shows distinct caught-up state and returns to all alerts', () => {
    const fixture = TestBed.createComponent(NotificationsPage);
    fixture.detectChanges();
    items.set(SAMPLE_ITEMS.map((item) => ({ ...item, read: true })));
    unreadCount.set(0);
    filter.set('unread');
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('All caught up');
    expect(fixture.nativeElement.textContent).not.toContain('You have no unread notifications.');
    expect(fixture.nativeElement.textContent.match(/All caught up/g)).toHaveLength(1);
    const action: HTMLButtonElement | null =
      fixture.nativeElement.querySelector('app-empty-state button');
    expect(action?.textContent).toContain('View all');
    action?.click();
    fixture.detectChanges();
    expect(filter()).toBe('all');
    expect(fixture.nativeElement.textContent).toContain('Amina');
    expect(routerNavigate).not.toHaveBeenCalled();
  });

  it('prioritizes live rooms and removes the join action after the room ends', () => {
    const fixture = TestBed.createComponent(NotificationsPage);
    fixture.detectChanges();

    const live = fixture.nativeElement.querySelector(
      '.notif-row[data-type="HOST_WENT_LIVE"]',
    ) as HTMLElement;
    expect(live.querySelector('.notif-live-cue')).not.toBeNull();
    expect(live.querySelector('.notif-quick-action-btn')?.textContent).toContain('Join room');

    liveRoomIds.set(new Set());
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.notif-live-cue')).toBeNull();
    expect(fixture.nativeElement.querySelector('.notif-ended-cue')?.textContent).toContain('Room ended');
    expect(
      fixture.nativeElement.querySelector(
        '.notif-row[data-type="HOST_WENT_LIVE"] .notif-quick-action-btn',
      ),
    ).toBeNull();
  });
});
