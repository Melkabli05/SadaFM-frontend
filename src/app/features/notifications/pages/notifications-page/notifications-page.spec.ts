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
  const markAllRead = vi.fn();
  const markRead = vi.fn();
  const dismissPushSoftAsk = vi.fn(() => showInboxPushBanner.set(false));

  beforeEach(async () => {
    filter.set('all');
    items.set(SAMPLE_ITEMS);
    unreadCount.set(1);
    showInboxPushBanner.set(true);
    pushCapability.set('promptable');
    markAllRead.mockClear();
    markRead.mockClear();
    dismissPushSoftAsk.mockClear();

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
              live: 1,
              social: 1,
            })),
            loading: signal(false).asReadonly(),
            refreshing: signal(false).asReadonly(),
            loadingMore: signal(false).asReadonly(),
            hasMore: signal(false).asReadonly(),
            error: signal<string | null>(null).asReadonly(),
            pushCapability: pushCapability.asReadonly(),
            pushSubscribing: signal(false).asReadonly(),
            showInboxPushBanner: showInboxPushBanner.asReadonly(),
            setFilter: (f: NotificationFilter) => filter.set(f),
            roomStatusFor: (item: NotificationDto) =>
              item.referenceId === 'r1' ? 'live' : 'unknown',
            refresh: vi.fn(),
            loadMore: vi.fn(),
            markRead,
            markAllRead,
            openNotification: vi.fn(),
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

    unreadCount.set(0);
    items.set(SAMPLE_ITEMS.slice(1));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No unread alerts right now.');
  });
});
