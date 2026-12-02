import { computed, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import type { NotificationDto, NotificationFilter } from '../../models/notification.model';
import { NotificationsStore } from '../../store/notifications.store';
import { matchesNotificationFilter } from '../../utils/notification.utils';
import { NotificationInbox } from './notification-inbox';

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
    createdAt: new Date().toISOString(),
  },
];

describe('NotificationInbox', () => {
  const filter = signal<NotificationFilter>('all');
  const items = signal<readonly NotificationDto[]>(SAMPLE_ITEMS);
  const unreadCount = signal(1);
  const openNotification = vi.fn();
  const openActorProfile = vi.fn();
  const setNotificationsPageActive = vi.fn();

  beforeEach(async () => {
    filter.set('all');
    items.set(SAMPLE_ITEMS);
    unreadCount.set(1);
    openNotification.mockClear();
    openActorProfile.mockClear();
    setNotificationsPageActive.mockClear();

    await TestBed.configureTestingModule({
      imports: [NotificationInbox],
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
              live: items().length,
              social: 0,
            })),
            loading: signal(false).asReadonly(),
            clearing: signal(false).asReadonly(),
            refreshing: signal(false).asReadonly(),
            loadingMore: signal(false).asReadonly(),
            hasMore: signal(false).asReadonly(),
            error: signal<string | null>(null).asReadonly(),
            pushCapability: signal('unsupported').asReadonly(),
            pushSubscribing: signal(false).asReadonly(),
            showInboxPushBanner: signal(false).asReadonly(),
            setFilter: (f: NotificationFilter) => filter.set(f),
            roomStatusFor: () => 'live' as const,
            refresh: vi.fn(),
            syncOnFocus: vi.fn(),
            setNotificationsPageActive,
            loadMore: vi.fn(),
            markRead: vi.fn(),
            deleteNotification: vi.fn(),
            clearNotifications: vi.fn(),
            openNotification,
            openActorProfile,
            enablePushWithFeedback: vi.fn(),
            dismissPushSoftAsk: vi.fn(),
          },
        },
      ],
    }).compileComponents();
  });

  it('renders close button and emits closeRequested and itemActivated in drawer mode', () => {
    const fixture = TestBed.createComponent(NotificationInbox);
    fixture.componentRef.setInput('variant', 'drawer');
    fixture.componentRef.setInput('headingId', 'notifications-drawer-h');
    const closeSpy = vi.fn();
    const activatedSpy = vi.fn();
    fixture.componentInstance.closeRequested.subscribe(closeSpy);
    fixture.componentInstance.itemActivated.subscribe(activatedSpy);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.notifications-drawer-panel')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('#notifications-drawer-h')?.textContent).toContain(
      'Notifications',
    );

    const closeBtn: HTMLButtonElement | null = fixture.nativeElement.querySelector(
      '.notifications-drawer-close-btn',
    );
    expect(closeBtn).toBeTruthy();
    closeBtn?.click();
    expect(closeSpy).toHaveBeenCalledTimes(1);

    const trigger: HTMLButtonElement | null =
      fixture.nativeElement.querySelector('.notif-row-trigger');
    trigger?.click();
    expect(openNotification).toHaveBeenCalledWith(SAMPLE_ITEMS[0]);
    expect(activatedSpy).toHaveBeenCalledTimes(1);
  });
});
