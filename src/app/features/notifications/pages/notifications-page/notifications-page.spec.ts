import { computed, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import type {
  NotificationDto,
  NotificationFilter,
  PushCapability,
} from '../../models/notification.model';
import { NotificationsStore } from '../../store/notifications.store';
import { matchesNotificationFilter } from '../../utils/notification.utils';
import { NotificationsPage } from './notifications-page';

const NOW_ISO = new Date().toISOString();

const SAMPLE_ITEMS: readonly NotificationDto[] = [
  {
    id: 'n1',
    actorId: 'u1',
    actorName: 'Amina',
    actorAvatar: null,
    type: 'HOST_WENT_LIVE',
    referenceId: 'r1',
    title: 'Amina went live',
    body: 'Arabic Conversation',
    read: false,
    createdAt: NOW_ISO,
  },
  {
    id: 'n2',
    actorId: 'u2',
    actorName: 'Omar',
    actorAvatar: null,
    type: 'NEW_FOLLOWER',
    referenceId: null,
    title: 'Omar followed you',
    body: null,
    read: true,
    createdAt: NOW_ISO,
  },
];

describe('NotificationsPage', () => {
  const filter = signal<NotificationFilter>('all');
  const items = signal<readonly NotificationDto[]>(SAMPLE_ITEMS);
  const unreadCount = signal(1);
  const showInboxPushBanner = signal(true);
  const pushCapability = signal<PushCapability>('promptable');
  const markRead = vi.fn();
  const openNotification = vi.fn();
  const openActorProfile = vi.fn();
  const dismissPushSoftAsk = vi.fn(() => showInboxPushBanner.set(false));

  const liveRoomIds = signal<ReadonlySet<string>>(new Set(['r1']));
  const clearing = signal(false);
  const deleteNotification = vi.fn();
  const clearNotifications = vi.fn();
  const syncOnFocus = vi.fn();
  const setNotificationsPageActive = vi.fn();

  beforeEach(async () => {
    filter.set('all');
    items.set(SAMPLE_ITEMS);
    unreadCount.set(1);
    showInboxPushBanner.set(true);
    pushCapability.set('promptable');
    liveRoomIds.set(new Set(['r1']));
    clearing.set(false);
    markRead.mockClear();
    openNotification.mockClear();
    openActorProfile.mockClear();
    dismissPushSoftAsk.mockClear();
    deleteNotification.mockClear();
    clearNotifications.mockClear();
    syncOnFocus.mockClear();
    setNotificationsPageActive.mockClear();

    await TestBed.configureTestingModule({
      imports: [NotificationsPage],
      providers: [
        provideZonelessChangeDetection(),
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
              unread: items().filter((i) => !i.read).length,
              live: items().filter((i) => i.type === 'HOST_WENT_LIVE' || i.type === 'ROOM_DIRECT_INVITE').length,
              social: items().filter((i) => i.type === 'NEW_FOLLOWER' || i.type === 'COMMENT_MENTION' || i.type === 'COMMENT_REPLY').length,
            })),
            loading: signal(false).asReadonly(),
            clearing: clearing.asReadonly(),
            refreshing: signal(false).asReadonly(),
            loadingMore: signal(false).asReadonly(),
            hasMore: signal(false).asReadonly(),
            error: signal<string | null>(null).asReadonly(),
            pushCapability: pushCapability.asReadonly(),
            pushSubscribing: signal(false).asReadonly(),
            showInboxPushBanner: showInboxPushBanner.asReadonly(),
            setFilter: (f: NotificationFilter) => filter.set(f),
            roomStatusFor: (item: NotificationDto) => {
              if (!item.referenceId || item.type === 'NEW_FOLLOWER') return 'unknown';
              return liveRoomIds().has(item.referenceId) ? 'live' : 'ended';
            },
            refresh: vi.fn(),
            syncOnFocus,
            setNotificationsPageActive,
            loadMore: vi.fn(),
            markRead,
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

  it('switches filter tabs, dismisses push banner, and shows contextual empty state', () => {
    const fixture = TestBed.createComponent(NotificationsPage);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('app-notification-row')).toHaveLength(2);
    expect(fixture.nativeElement.querySelector('.notifications-push-banner')).toBeTruthy();

    const closeBtn: HTMLButtonElement | null = fixture.nativeElement.querySelector(
      '.notifications-push-close',
    );
    closeBtn?.click();
    fixture.detectChanges();
    expect(dismissPushSoftAsk).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.querySelector('.notifications-push-banner')).toBeNull();

    const tabs = fixture.nativeElement.querySelectorAll(
      '.notifications-filter-tab',
    ) as NodeListOf<HTMLButtonElement>;
    tabs[1]?.click(); // Unread
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('app-notification-row')).toHaveLength(1);

    const titleRow = fixture.nativeElement.querySelector('.notifications-title-row');
    expect(titleRow?.querySelector('#notifications-h')?.textContent).toContain('Notifications');
    expect(titleRow?.querySelector('.notifications-refresh-btn')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.notifications-mark-all-btn')).toBeNull();

    unreadCount.set(0);
    items.set(SAMPLE_ITEMS.slice(1));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No unread notifications right now.');
  });

  it('updates DOM list, unread header, fresh arrival animation, and room live->ended state in real time', () => {
    const fixture = TestBed.createComponent(NotificationsPage);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.notifications-sub')?.textContent).toContain(
      '1 unread notification',
    );
    expect(fixture.nativeElement.querySelectorAll('.notif-row.is-new')).toHaveLength(0);

    // Real-time incoming notification arrives
    const incoming: NotificationDto = {
      id: 'n3',
      actorId: 'u3',
      actorName: 'Tariq',
      actorAvatar: null,
      type: 'COMMENT_MENTION',
      referenceId: 'r1',
      title: 'Tariq mentioned you',
      body: '@you check this phrase!',
      read: false,
      createdAt: new Date().toISOString(),
    };
    items.set([incoming, ...SAMPLE_ITEMS]);
    unreadCount.set(2);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('app-notification-row')).toHaveLength(3);
    expect(fixture.nativeElement.querySelector('.notifications-sub')?.textContent).toContain(
      '2 unread notifications',
    );
    const freshRows = fixture.nativeElement.querySelectorAll('.notif-row.is-new');
    expect(freshRows).toHaveLength(1);
    expect(freshRows[0]?.getAttribute('data-type')).toBe('COMMENT_MENTION');

    // Room ends in real time: Live now flips to Ended
    liveRoomIds.set(new Set());
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Live now');
    expect(fixture.nativeElement.textContent).toContain('Ended');

    // Clicking the actor avatar opens their profile even when the room has ended
    const avatarButtons = fixture.nativeElement.querySelectorAll(
      '.notif-avatar-btn',
    ) as NodeListOf<HTMLButtonElement>;
    avatarButtons[1]?.click();
    expect(openActorProfile).toHaveBeenCalledWith(SAMPLE_ITEMS[0]);
    expect(openNotification).not.toHaveBeenCalled();

    expect(setNotificationsPageActive).toHaveBeenCalledWith(true);
    fixture.destroy();
    expect(setNotificationsPageActive).toHaveBeenCalledWith(false);
  });

  it('shows contextual clear button in every tab and supports clearing a single notification row', () => {
    const fixture = TestBed.createComponent(NotificationsPage);
    fixture.detectChanges();

    const tabs = fixture.nativeElement.querySelectorAll(
      '.notifications-filter-tab',
    ) as NodeListOf<HTMLButtonElement>;

    const expectations: readonly { index: number; filter: NotificationFilter; label: string }[] = [
      { index: 0, filter: 'all', label: 'Clear all' },
      { index: 1, filter: 'unread', label: 'Clear unread' },
      { index: 2, filter: 'live', label: 'Clear rooms' },
      { index: 3, filter: 'social', label: 'Clear social' },
    ];

    for (const step of expectations) {
      tabs[step.index]?.click();
      fixture.detectChanges();

      const clearBtn: HTMLButtonElement | null = fixture.nativeElement.querySelector(
        '#notificationsClearTabBtn',
      );
      expect(clearBtn).toBeTruthy();
      expect(clearBtn?.textContent).toContain(step.label);

      clearBtn?.click();
      expect(clearNotifications).toHaveBeenCalledWith(step.filter);

      const rowClearBtn: HTMLButtonElement | null =
        fixture.nativeElement.querySelector('.notif-clear-btn');
      expect(rowClearBtn).toBeTruthy();
      rowClearBtn?.click();
    }

    expect(clearNotifications).toHaveBeenCalledTimes(4);
    expect(deleteNotification).toHaveBeenCalledTimes(4);

    // Hides clear button when the active tab has no items
    items.set([]);
    unreadCount.set(0);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#notificationsClearTabBtn')).toBeNull();
  });
});
