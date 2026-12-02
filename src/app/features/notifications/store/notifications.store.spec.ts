import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { vi } from 'vitest';
import { IdentityStore } from '../../../core/auth/identity';
import { ToastNotifier } from '../../../core/services/toast-notifier';
import {
  NotificationStreamService,
  type StreamHandlers,
} from '../data-access/notification-stream.service';
import { PushNotificationsService } from '../data-access/push-notifications.service';
import type { NotificationDto } from '../models/notification.model';
import { NotificationsStore } from './notifications.store';

function makeNotification(
  id: string,
  type: NotificationDto['type'] = 'HOST_WENT_LIVE',
  read = false,
): NotificationDto {
  return {
    id,
    actorId: 'actor-1',
    actorName: 'Alice',
    actorAvatar: null,
    type,
    referenceId: 'room-1',
    title: 'Alice went live',
    body: 'English Coffee',
    read,
    createdAt: '2026-12-02T09:00:00Z',
  };
}

describe('NotificationsStore', () => {
  let handlers: StreamHandlers | null = null;
  let routerUrl = '/rooms';
  const showActionSpy = vi.fn();
  const broadcastSpy = vi.fn();
  const navigateSpy = vi.fn().mockResolvedValue(true);
  const hasProfileSig = signal(true);

  beforeEach(() => {
    handlers = null;
    routerUrl = '/rooms';
    showActionSpy.mockReset();
    broadcastSpy.mockReset();
    navigateSpy.mockReset().mockResolvedValue(true);
    hasProfileSig.set(true);

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: IdentityStore, useValue: { hasProfile: hasProfileSig.asReadonly() } },
        { provide: ToastNotifier, useValue: { showAction: showActionSpy, show: vi.fn() } },
        {
          provide: Router,
          useValue: {
            get url() {
              return routerUrl;
            },
            navigate: navigateSpy,
            navigateByUrl: navigateSpy,
          },
        },
        {
          provide: NotificationStreamService,
          useValue: {
            start: (h: StreamHandlers) => {
              handlers = h;
              return vi.fn();
            },
            stop: vi.fn(),
            broadcast: broadcastSpy,
          },
        },
        {
          provide: PushNotificationsService,
          useValue: {
            capability: signal('promptable').asReadonly(),
            subscribing: signal(false).asReadonly(),
            shouldShowSoftAsk: signal(false).asReadonly(),
            syncAppBadge: vi.fn(),
            requestAndSubscribe: vi.fn(),
            dismissSoftAsk: vi.fn(),
            recordHighIntent: vi.fn(),
          },
        },
      ],
    });
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('deduplicates incoming SSE items by id, updates unread optimistically, and suppresses routine toasts inside rooms', async () => {
    const store = TestBed.inject(NotificationsStore);
    const http = TestBed.inject(HttpTestingController);
    TestBed.tick();

    http.expectOne('/api/v1/notifications/unread-count').flush({ count: 1 });
    http
      .expectOne('/api/v1/notifications?size=20')
      .flush({ content: [makeNotification('n1', 'HOST_WENT_LIVE', false)] });

    await vi.waitFor(() => expect(store.unreadCount()).toBe(1));
    expect(store.items().map((i) => i.id)).toEqual(['n1']);

    // Duplicate SSE item with same id does not duplicate or increment count
    handlers?.onNotification(makeNotification('n1', 'HOST_WENT_LIVE', false), false);
    expect(store.unreadCount()).toBe(1);
    expect(store.items()).toHaveLength(1);

    // Inside /room/123: NEW_FOLLOWER is silent, ROOM_DIRECT_INVITE shows non-blocking toast
    routerUrl = '/room/room-1';
    handlers?.onNotification(makeNotification('n2', 'NEW_FOLLOWER', false), false);
    expect(store.unreadCount()).toBe(2);
    expect(showActionSpy).not.toHaveBeenCalled();

    handlers?.onNotification(makeNotification('n3', 'ROOM_DIRECT_INVITE', false), false);
    expect(store.unreadCount()).toBe(3);
    expect(showActionSpy).toHaveBeenCalledTimes(1);

    // Single markRead decrements optimistically without clearing all
    store.markRead('n3');
    http.expectOne('/api/v1/notifications/n3/read').flush(null);
    expect(store.unreadCount()).toBe(2);
    expect(broadcastSpy).toHaveBeenCalledWith({ type: 'MARK_ONE_READ', id: 'n3' });

    // markAllRead clears unread count
    store.markAllRead();
    http.expectOne('/api/v1/notifications/mark-all-read').flush(null);
    expect(store.unreadCount()).toBe(0);
    expect(broadcastSpy).toHaveBeenCalledWith({ type: 'MARK_ALL_READ' });
  });

  it('filters categories, tracks live vs ended room status, and avoids navigating into closed rooms', async () => {
    const store = TestBed.inject(NotificationsStore);
    const http = TestBed.inject(HttpTestingController);
    TestBed.tick();

    const liveItem = {
      ...makeNotification('n-live', 'HOST_WENT_LIVE', false),
      referenceId: 'room-live',
    };
    const endedItem = {
      ...makeNotification('n-ended', 'ROOM_DIRECT_INVITE', false),
      referenceId: 'room-closed',
    };
    const socialItem = {
      ...makeNotification('n-social', 'NEW_FOLLOWER', true),
      referenceId: null,
    };

    http.expectOne('/api/v1/notifications/unread-count').flush({ count: 2 });
    http
      .expectOne('/api/v1/notifications?size=20')
      .flush({ content: [liveItem, endedItem, socialItem] });

    await vi.waitFor(() => expect(store.items()).toHaveLength(3));

    store.syncLiveRooms([{ id: 'room-live' }], true);
    expect(store.roomStatusFor(liveItem)).toBe('live');
    expect(store.roomStatusFor(endedItem)).toBe('ended');
    expect(store.roomStatusFor(socialItem)).toBe('unknown');

    expect(store.filterCounts()).toEqual({ all: 3, unread: 2, live: 2, social: 1 });
    store.setFilter('social');
    expect(store.filteredItems().map((i) => i.id)).toEqual(['n-social']);
    store.setFilter('unread');
    expect(store.filteredItems().map((i) => i.id)).toEqual(['n-live', 'n-ended']);

    store.openNotification(endedItem);
    http.expectOne('/api/v1/notifications/n-ended/read').flush(null);
    expect(navigateSpy).toHaveBeenCalledWith(['/rooms']);

    store.openNotification(liveItem);
    http.expectOne('/api/v1/notifications/n-live/read').flush(null);
    expect(navigateSpy).toHaveBeenCalledWith(['/room', 'room-live']);
  });
});
