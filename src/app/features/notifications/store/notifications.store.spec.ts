import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import type { UserSummaryResponse } from '../../../core/auth/auth.models';
import { IdentityStore } from '../../../core/auth/identity';
import { SocialRelationshipStore } from '../../../core/auth/social-relationship.store';
import { UsersApi } from '../../../core/auth/users-api';
import { ToastNotifier } from '../../../core/services/toast-notifier';
import { ProfilePreviewService } from '../../../shared/services/profile-preview';
import {
  NotificationStreamService,
  type StreamHandlers,
} from '../data-access/notification-stream.service';
import {
  type ClickedPushNotification,
  type IncomingPushMessage,
  PushNotificationsService,
} from '../data-access/push-notifications.service';
import { DmStore } from '../../dm/store/dm.store';
import type { NotificationDto } from '../models/notification.model';
import type { NotificationToastData } from '../ui/notification-toast';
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
  const versions = new Map<string, object>();
  const setFollowingSpy = vi.fn().mockResolvedValue(true);
  const showToastSpy = vi.fn();
  const broadcastSpy = vi.fn();
  const navigateSpy = vi.fn().mockResolvedValue(true);
  const refreshSocialStatsSpy = vi.fn();
  const resolveUsersSpy = vi.fn();
  const syncAppBadgeSpy = vi.fn();
  const dmAccountSig = signal<string | null>(null);
  const dmUnreadSig = signal(0);
  const syncIfGrantedSpy = vi.fn().mockResolvedValue(undefined);
  const dialogOpenSpy = vi.fn(() => ({ afterClosed: () => of(undefined) }));
  const loadPreviewSpy = vi.fn();
  const hasProfileSig = signal(true);
  const userIdSig = signal<string | null>('current-user');
  const userDirectorySig = signal<ReadonlyMap<string, UserSummaryResponse>>(new Map());
  const clickedNotificationSig = signal<ClickedPushNotification | null>(null);
  const incomingPushSig = signal<IncomingPushMessage | null>(null);
  const streamHealthySig = signal(true);
  const relationshipBusyIds = signal<ReadonlySet<string>>(new Set());
  const relationshipState = new Map<string, { following: boolean; followsMe?: boolean }>();
  const getSocialStatsSpy = vi.fn(() =>
    of({
      followerCount: 0,
      followingCount: 0,
      followedByMe: false,
      followsMe: true,
    }),
  );

  beforeEach(() => {
    handlers = null;
    routerUrl = '/rooms';
    showActionSpy.mockReset();
    showToastSpy.mockReset();
    broadcastSpy.mockReset();
    navigateSpy.mockReset().mockResolvedValue(true);
    refreshSocialStatsSpy.mockReset();
    resolveUsersSpy.mockReset();
    syncIfGrantedSpy.mockReset().mockResolvedValue(undefined);
    dialogOpenSpy.mockReset().mockImplementation(() => ({ afterClosed: () => of(undefined) }));
    loadPreviewSpy.mockReset();
    syncAppBadgeSpy.mockClear();
    dmAccountSig.set(null);
    dmUnreadSig.set(0);
    hasProfileSig.set(true);
    userIdSig.set('current-user');
    userDirectorySig.set(new Map());
    clickedNotificationSig.set(null);
    incomingPushSig.set(null);
    streamHealthySig.set(true);
    relationshipBusyIds.set(new Set());
    relationshipState.clear();
    versions.clear();
    setFollowingSpy.mockReset().mockResolvedValue(true);
    getSocialStatsSpy.mockReset().mockImplementation(() =>
      of({
        followerCount: 0,
        followingCount: 0,
        followedByMe: false,
        followsMe: true,
      }),
    );

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: DmStore,
          useValue: { currentUserId: dmAccountSig, unreadConversations: dmUnreadSig },
        },
        {
          provide: IdentityStore,
          useValue: {
            hasProfile: hasProfileSig.asReadonly(),
            userId: userIdSig.asReadonly(),
            userDirectory: userDirectorySig.asReadonly(),
            refreshSocialStats: refreshSocialStatsSpy,
            resolveUsers: resolveUsersSpy,
          },
        },
        {
          provide: UsersApi,
          useValue: {
            getSocialStats: getSocialStatsSpy,
          },
        },
        {
          provide: SocialRelationshipStore,
          useValue: {
            busyIds: relationshipBusyIds.asReadonly(),
            followedByMe: (_userId: string, serverValue: boolean) =>
              relationshipState.get(_userId)?.following ?? serverValue,
            relationship: (userId: string) => relationshipState.get(userId),
            confirmRelationship: (
              userId: string,
              state: { following: boolean; followsMe?: boolean },
            ) => relationshipState.set(userId, state),
            applyRemote: (userId: string, state: { following: boolean; followsMe?: boolean }) => {
              versions.set(userId, {});
              relationshipState.set(userId, state);
            },
            relationshipRevision: (userId: string) => versions.get(userId),
            isBlocked: () => false,
            setFollowing: setFollowingSpy,
          },
        },
        {
          provide: MatDialog,
          useValue: { open: dialogOpenSpy },
        },
        {
          provide: ProfilePreviewService,
          useValue: { loadPreview: loadPreviewSpy },
        },
        {
          provide: MatSnackBar,
          useValue: { openFromComponent: showActionSpy },
        },
        { provide: ToastNotifier, useValue: { show: showToastSpy } },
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
            streamHealthy: streamHealthySig.asReadonly(),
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
            clickedNotification: clickedNotificationSig.asReadonly(),
            incomingPush: incomingPushSig.asReadonly(),
            syncAppBadge: syncAppBadgeSpy,
            syncIfGranted: syncIfGrantedSpy,
            requestAndSubscribe: vi.fn(),
            dismissSoftAsk: vi.fn(),
            recordHighIntent: vi.fn(),
          },
        },
      ],
    });
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('syncs one OS badge from same-account Alerts and unread Chats and clears stale counts', async () => {
    TestBed.inject(NotificationsStore);
    const http = TestBed.inject(HttpTestingController);
    TestBed.tick();
    http.expectOne('/api/v1/notifications/unread-count').flush({ count: 2 });
    http.expectOne('/api/v1/notifications?size=20').flush({ content: [] });
    await vi.waitFor(() => expect(syncAppBadgeSpy).toHaveBeenLastCalledWith(2));

    dmAccountSig.set('current-user');
    dmUnreadSig.set(3);
    await vi.waitFor(() => expect(syncAppBadgeSpy).toHaveBeenLastCalledWith(5));

    dmUnreadSig.set(0);
    await vi.waitFor(() => expect(syncAppBadgeSpy).toHaveBeenLastCalledWith(2));

    dmUnreadSig.set(3);
    userIdSig.set('other-user');
    await vi.waitFor(() => expect(syncAppBadgeSpy).toHaveBeenLastCalledWith(0));
    http.expectOne('/api/v1/notifications/unread-count').flush({ count: 1 });
    await vi.waitFor(() => expect(syncAppBadgeSpy).toHaveBeenLastCalledWith(1));

    hasProfileSig.set(false);
    userIdSig.set(null);
    await vi.waitFor(() => expect(syncAppBadgeSpy).toHaveBeenLastCalledWith(0));
  });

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
    expect(refreshSocialStatsSpy).toHaveBeenCalledTimes(1);

    handlers?.onNotification(makeNotification('n3', 'ROOM_DIRECT_INVITE', false), false);
    expect(store.unreadCount()).toBe(3);
    expect(showActionSpy).toHaveBeenCalledTimes(1);

    // Single markRead decrements optimistically without clearing all
    store.markRead('n3');
    http.expectOne('/api/v1/notifications/n3/read').flush(null);
    expect(store.unreadCount()).toBe(2);
    expect(broadcastSpy).toHaveBeenCalledWith({
      type: 'MARK_ONE_READ',
      id: 'n3',
    });

    // markAllRead clears unread count
    store.markAllRead();
    http
      .expectOne((req) => req.url.startsWith('/api/v1/notifications/mark-read-through/'))
      .flush(null);
    expect(store.unreadCount()).toBe(0);
    expect(broadcastSpy).toHaveBeenCalledWith({ type: 'SYNC_INBOX' });
    TestBed.tick();
    http.expectOne('/api/v1/notifications/unread-count').flush({ count: 0 });
    http.expectOne('/api/v1/notifications?size=20').flush({ content: store.items() });
  });

  it('filters categories, tracks live vs ended room status, deep-links followers, and overlays actor updates', async () => {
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
    const endedMention = {
      ...makeNotification('n-mention', 'COMMENT_MENTION', false),
      referenceId: 'room-closed',
    };
    const socialItem = {
      ...makeNotification('n-social', 'NEW_FOLLOWER', true),
      referenceId: null,
    };

    http.expectOne('/api/v1/notifications/unread-count').flush({ count: 3 });
    http
      .expectOne('/api/v1/notifications?size=20')
      .flush({ content: [liveItem, endedItem, endedMention, socialItem] });

    await vi.waitFor(() => expect(store.items()).toHaveLength(4));

    store.syncLiveRooms([{ id: 'room-live' }], new Set(['room-closed']));
    expect(store.roomStatusFor(liveItem)).toBe('live');
    expect(store.roomStatusFor(endedItem)).toBe('ended');
    expect(store.roomStatusFor(endedMention)).toBe('ended');
    expect(store.roomStatusFor(socialItem)).toBe('unknown');

    expect(store.filterCounts()).toEqual({
      all: 4,
      unread: 3,
      live: 2,
      social: 2,
    });
    store.setFilter('social');
    expect(store.filteredItems().map((i) => i.id)).toEqual(['n-mention', 'n-social']);
    store.setFilter('unread');
    expect(store.filteredItems().map((i) => i.id)).toEqual(['n-live', 'n-ended', 'n-mention']);

    // Clicking any ended room notification does nothing
    navigateSpy.mockClear();
    store.openNotification(endedMention);
    store.openNotification(endedItem);
    const endedLive = {
      ...makeNotification('n-ended-live', 'HOST_WENT_LIVE', false),
      referenceId: 'room-closed',
    };
    store.openNotification(endedLive);
    http.expectNone('/api/v1/notifications/n-mention/read');
    http.expectNone('/api/v1/notifications/n-ended/read');
    http.expectNone('/api/v1/notifications/n-ended-live/read');
    expect(navigateSpy).not.toHaveBeenCalled();
    expect(store.browseAfterEnded(endedItem)).toBe(true);
    http.expectOne('/api/v1/notifications/n-ended/read').flush(null);
    expect(navigateSpy).toHaveBeenCalledWith(['/rooms']);
    expect(showToastSpy).toHaveBeenCalledWith('That room has ended.');

    navigateSpy.mockClear();

    // Clicking a follower notification or any actor avatar opens the existing profile modal
    loadPreviewSpy.mockImplementation(({ onReady }) => {
      onReady({
        profile: {
          id: 'actor-1',
          username: 'alice',
          displayName: 'Alice',
          avatarUrl: null,
          nativeLanguages: ['en'],
          learningLanguages: [],
        },
        stats: {
          followerCount: 4,
          followingCount: 2,
          followedByMe: false,
          followsMe: true,
        },
        target: { kind: 'member' },
        isYou: false,
      });
    });
    await vi.waitFor(() => expect(store.actionFor(socialItem)?.kind).toBe('followBack'));
    store.openNotification(socialItem);
    expect(loadPreviewSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'actor-1',
        target: { kind: 'member' },
      }),
    );
    expect(dialogOpenSpy).toHaveBeenCalledTimes(1);
    expect(navigateSpy).not.toHaveBeenCalled();

    store.openActorProfile(endedLive);
    expect(dialogOpenSpy).toHaveBeenCalledTimes(2);
    expect(navigateSpy).not.toHaveBeenCalled();

    store.openNotification(liveItem);
    http.expectOne('/api/v1/notifications/n-live/read').flush(null);
    expect(navigateSpy).toHaveBeenCalledWith(['/room', 'room-live']);

    // Directory update propagates live onto notification items
    userDirectorySig.set(
      new Map([
        [
          'actor-1',
          {
            id: 'actor-1',
            username: 'alice_new',
            displayName: 'Alice Updated',
            avatarUrl: 'https://cdn.example/new.png',
            nativeLanguage: 'en',
          },
        ],
      ]),
    );
    expect(store.items()[0]?.actorName).toBe('Alice Updated');
    expect(store.items()[0]?.actorAvatar).toBe('https://cdn.example/new.png');
  });

  it('rolls back optimistic read state on HTTP errors', async () => {
    const store = TestBed.inject(NotificationsStore);
    const http = TestBed.inject(HttpTestingController);
    TestBed.tick();

    http.expectOne('/api/v1/notifications/unread-count').flush({ count: 2 });
    http.expectOne('/api/v1/notifications?size=20').flush({
      content: [
        makeNotification('n1', 'HOST_WENT_LIVE', false),
        makeNotification('n2', 'ROOM_DIRECT_INVITE', false),
      ],
    });
    await vi.waitFor(() => expect(store.unreadCount()).toBe(2));

    // Single markRead rollback
    store.markRead('n1');
    expect(store.unreadCount()).toBe(1);
    http
      .expectOne('/api/v1/notifications/n1/read')
      .flush('fail', { status: 500, statusText: 'Server Error' });
    expect(store.unreadCount()).toBe(2);
    expect(store.items()[0]?.read).toBe(false);
    expect(broadcastSpy).toHaveBeenCalledWith({
      type: 'ROLLBACK_ONE_READ',
      id: 'n1',
    });
    TestBed.tick();
    http.expectOne('/api/v1/notifications/unread-count').flush({ count: 2 });
    await vi.waitFor(() => expect(store.unreadCount()).toBe(2));

    // markAllRead rollback
    store.markAllRead();
    expect(store.unreadCount()).toBe(0);
    http
      .expectOne((req) => req.url.startsWith('/api/v1/notifications/mark-read-through/'))
      .flush('fail', { status: 500, statusText: 'Server Error' });
    expect(store.unreadCount()).toBe(2);
    expect(store.items().every((i) => !i.read)).toBe(true);
    expect(broadcastSpy).toHaveBeenCalledWith({ type: 'SYNC_INBOX' });
    TestBed.tick();
    http.expectOne('/api/v1/notifications/unread-count').flush({ count: 2 });
    http.expectOne('/api/v1/notifications?size=20').flush({
      content: [
        makeNotification('n1', 'HOST_WENT_LIVE', false),
        makeNotification('n2', 'ROOM_DIRECT_INVITE', false),
      ],
    });
  });

  it('auto-clears same-room alerts in active room, requires confirmed live status, and marks clicked push read', async () => {
    const store = TestBed.inject(NotificationsStore);
    const http = TestBed.inject(HttpTestingController);
    TestBed.tick();

    http.expectOne('/api/v1/notifications/unread-count').flush({ count: 1 });
    http.expectOne('/api/v1/notifications?size=20').flush({
      content: [makeNotification('n-push', 'HOST_WENT_LIVE', false)],
    });
    await vi.waitFor(() => expect(store.items()).toHaveLength(1));

    // Fresh live room arrives via SSE before hallway snapshot updates
    store.syncLiveRooms([], new Set(['room-1', 'room-dead']));
    const freshLive = {
      ...makeNotification('n-fresh', 'HOST_WENT_LIVE', false),
      referenceId: 'room-fresh',
    };
    handlers?.onNotification(freshLive, false);
    expect(store.roomStatusFor(freshLive)).toBe('unknown');
    expect(store.browseAfterEnded(freshLive)).toBe(false);
    store.syncLiveRooms([{ id: 'room-fresh' }], new Set(['room-1', 'room-dead']));
    expect(store.roomStatusFor(freshLive)).toBe('live');

    // Entering the active room suppresses toast & marks alert read automatically
    store.syncActiveRoom('room-active');
    const sameRoomInvite = {
      ...makeNotification('n-same', 'ROOM_DIRECT_INVITE', false),
      referenceId: 'room-active',
    };
    handlers?.onNotification(sameRoomInvite, false);
    http.expectOne('/api/v1/notifications/n-same/read').flush(null);
    expect(showActionSpy).not.toHaveBeenCalled(); // Repeated host digest and current-room invite both stay silent.
    expect(store.items().find((i) => i.id === 'n-same')?.read).toBe(true);

    // Clicking an OS push notification marks it read
    clickedNotificationSig.set({ id: 'n-push', seq: 1 });
    TestBed.tick();
    http.expectOne('/api/v1/notifications/n-push/read').flush(null);
    expect(store.items().find((i) => i.id === 'n-push')?.read).toBe(true);

    // Foreground OS push delivery adds to inbox live without waiting for SSE
    incomingPushSig.set({
      item: makeNotification('n-fg-push', 'COMMENT_REPLY', false),
      seq: 1,
    });
    TestBed.tick();
    expect(store.items().some((i) => i.id === 'n-fg-push')).toBe(true);

    // Clicking a push for an already-ended room redirects cleanly to /rooms
    clickedNotificationSig.set({
      id: 'n-ended-push',
      type: 'HOST_WENT_LIVE',
      referenceId: 'room-dead',
      seq: 2,
    });
    TestBed.tick();
    expect(showToastSpy).toHaveBeenCalledWith('That room has ended.');
    expect(navigateSpy).toHaveBeenCalledWith(['/rooms']);
  });

  it('force-resolves missing actor avatars on incoming SSE items even when userDirectory has a cached null-avatar entry, and preserves item avatar', async () => {
    userDirectorySig.set(
      new Map([
        [
          'actor-2',
          {
            id: 'actor-2',
            username: 'omar',
            displayName: 'Omar',
            avatarUrl: null,
            nativeLanguage: 'ar',
          },
        ],
        [
          'actor-3',
          {
            id: 'actor-3',
            username: 'lina',
            displayName: 'Lina',
            avatarUrl: null,
            nativeLanguage: 'ar',
          },
        ],
      ]),
    );

    const store = TestBed.inject(NotificationsStore);
    const http = TestBed.inject(HttpTestingController);
    TestBed.tick();

    http.expectOne('/api/v1/notifications/unread-count').flush({ count: 0 });
    http.expectOne('/api/v1/notifications?size=20').flush({ content: [] });
    await vi.waitFor(() => expect(store.loading()).toBe(false));

    routerUrl = '/notifications';
    handlers?.onNotification(
      {
        ...makeNotification('n-live-2', 'HOST_WENT_LIVE', false),
        actorId: 'actor-2',
        actorName: 'Omar',
        actorAvatar: null,
      },
      false,
    );
    expect(resolveUsersSpy).toHaveBeenCalledWith(['actor-2'], true);

    handlers?.onNotification(
      {
        ...makeNotification('n-live-3', 'NEW_FOLLOWER', false),
        actorId: 'actor-3',
        actorName: 'Lina',
        actorAvatar: 'https://cdn.example/lina.png',
      },
      false,
    );
    expect(store.items().find((item) => item.id === 'n-live-3')?.actorAvatar).toBe(
      'https://cdn.example/lina.png',
    );

    // Incomplete Web Push stub (missing actorId/actorName/actorAvatar) triggers inbox reconcile
    // and gets enriched in place if SSE delivers the full NotificationDto afterward.
    incomingPushSig.set({
      item: {
        id: 'n-push-stub',
        actorId: '',
        actorName: null,
        actorAvatar: null,
        type: 'NEW_FOLLOWER',
        referenceId: null,
        title: 'Jilali 2 followed you',
        body: 'Tap to see people on SadaFM.',
        read: false,
        createdAt: '2026-12-02T10:00:00Z',
      },
      seq: 2,
    });
    TestBed.tick();
    http.expectOne('/api/v1/notifications/unread-count').flush({ count: 1 });
    http.expectOne('/api/v1/notifications?size=20').flush({ content: [] });

    handlers?.onNotification(
      {
        id: 'n-push-stub',
        actorId: 'actor-4',
        actorName: 'Jilali 2',
        actorAvatar: 'https://cdn.example/jilali.png',
        type: 'NEW_FOLLOWER',
        referenceId: null,
        title: 'Jilali 2 followed you',
        body: 'Tap to see people on SadaFM.',
        read: false,
        createdAt: '2026-12-02T10:00:00Z',
      },
      false,
    );
    const enriched = store.items().find((item) => item.id === 'n-push-stub');
    expect(enriched?.actorId).toBe('actor-4');
    expect(enriched?.actorName).toBe('Jilali 2');
    expect(enriched?.actorAvatar).toBe('https://cdn.example/jilali.png');
  });

  it('reconciles missed notifications when SSE opens after the initial inbox snapshot already resolved', async () => {
    const store = TestBed.inject(NotificationsStore);
    const http = TestBed.inject(HttpTestingController);
    TestBed.tick();

    http.expectOne('/api/v1/notifications/unread-count').flush({ count: 0 });
    http.expectOne('/api/v1/notifications?size=20').flush({ content: [] });
    await vi.waitFor(() => expect(store.loading()).toBe(false));

    handlers?.onOpen?.();
    TestBed.tick();

    http.expectOne('/api/v1/notifications/unread-count').flush({ count: 1 });
    http.expectOne('/api/v1/notifications?size=20').flush({
      content: [makeNotification('n-missed', 'NEW_FOLLOWER', false)],
    });

    await vi.waitFor(() => expect(store.unreadCount()).toBe(1));
    expect(store.items().map((item) => item.id)).toEqual(['n-missed']);
  });

  it('reconciles immediately when NotificationsPage opens and polls at 4s when SSE is degraded', async () => {
    vi.useFakeTimers();
    try {
      const store = TestBed.inject(NotificationsStore);
      const http = TestBed.inject(HttpTestingController);
      TestBed.tick();

      http.expectOne('/api/v1/notifications/unread-count').flush({ count: 0 });
      http.expectOne('/api/v1/notifications?size=20').flush({ content: [] });
      await vi.waitFor(() => expect(store.loading()).toBe(false));

      vi.advanceTimersByTime(2_000);
      streamHealthySig.set(false);
      store.setNotificationsPageActive(true);
      TestBed.tick();

      http.expectOne('/api/v1/notifications/unread-count').flush({ count: 1 });
      http.expectOne('/api/v1/notifications?size=20').flush({
        content: [makeNotification('n-entry', 'NEW_FOLLOWER', false)],
      });
      await vi.waitFor(() => expect(store.items().map((i) => i.id)).toEqual(['n-entry']));

      vi.advanceTimersByTime(4_000);
      TestBed.tick();
      http.expectOne('/api/v1/notifications/unread-count').flush({ count: 2 });
      http.expectOne('/api/v1/notifications?size=20').flush({
        content: [
          makeNotification('n-polled', 'HOST_WENT_LIVE', false),
          makeNotification('n-entry', 'NEW_FOLLOWER', false),
        ],
      });
      await vi.waitFor(() =>
        expect(store.items().map((i) => i.id)).toEqual(['n-polled', 'n-entry']),
      );

      store.setNotificationsPageActive(false);
      TestBed.tick();
    } finally {
      vi.useRealTimers();
    }
  });

  it('refreshes social stats when post-hydration reconciliation discovers a NEW_FOLLOWER and marks follower alerts read', async () => {
    const store = TestBed.inject(NotificationsStore);
    const http = TestBed.inject(HttpTestingController);
    TestBed.tick();

    http.expectOne('/api/v1/notifications/unread-count').flush({ count: 0 });
    http.expectOne('/api/v1/notifications?size=20').flush({ content: [] });
    await vi.waitFor(() => expect(store.loading()).toBe(false));
    expect(refreshSocialStatsSpy).not.toHaveBeenCalled();

    handlers?.onOpen?.();
    TestBed.tick();

    http.expectOne('/api/v1/notifications/unread-count').flush({ count: 1 });
    http.expectOne('/api/v1/notifications?size=20').flush({
      content: [makeNotification('n-new-fol', 'NEW_FOLLOWER', false)],
    });

    await vi.waitFor(() => expect(store.unreadFollowerNotifications()).toHaveLength(1));
    expect(refreshSocialStatsSpy).toHaveBeenCalledTimes(1);

    store.markFollowerNotificationsRead();
    http.expectOne('/api/v1/notifications/n-new-fol/read').flush(null);
    expect(store.unreadFollowerNotifications()).toHaveLength(0);
  });

  it('deletes a single notification optimistically, broadcasts DELETE_ONE, and rolls back on failure', async () => {
    const store = TestBed.inject(NotificationsStore);
    const http = TestBed.inject(HttpTestingController);
    TestBed.tick();

    const unreadLive = makeNotification('n-del-1', 'HOST_WENT_LIVE', false);
    const readSocial = makeNotification('n-del-2', 'NEW_FOLLOWER', true);
    http.expectOne('/api/v1/notifications/unread-count').flush({ count: 1 });
    http.expectOne('/api/v1/notifications?size=20').flush({ content: [unreadLive, readSocial] });
    await vi.waitFor(() => expect(store.items()).toHaveLength(2));

    // Success path
    store.deleteNotification('n-del-1');
    expect(store.items().map((i) => i.id)).toEqual(['n-del-2']);
    expect(store.unreadCount()).toBe(0);
    expect(broadcastSpy).toHaveBeenCalledWith({
      type: 'DELETE_ONE',
      id: 'n-del-1',
    });
    http
      .expectOne((req) => req.method === 'DELETE' && req.url === '/api/v1/notifications/n-del-1')
      .flush(null);

    // Error rollback path
    store.deleteNotification('n-del-2');
    expect(store.items()).toHaveLength(0);
    http
      .expectOne((req) => req.method === 'DELETE' && req.url === '/api/v1/notifications/n-del-2')
      .flush('fail', { status: 500, statusText: 'Server Error' });
    expect(store.items().map((i) => i.id)).toEqual(['n-del-2']);
    expect(broadcastSpy).toHaveBeenCalledWith({ type: 'SYNC_INBOX' });
    expect(showToastSpy).toHaveBeenCalledWith("Couldn't clear notification.");
    TestBed.tick();
    http.expectOne('/api/v1/notifications/unread-count').flush({ count: 0 });
  });

  it('clears notifications per tab (all, unread, live, social), syncs BroadcastChannel, and rolls back on error', async () => {
    const store = TestBed.inject(NotificationsStore);
    const http = TestBed.inject(HttpTestingController);
    TestBed.tick();

    const liveUnread = makeNotification('n-live', 'HOST_WENT_LIVE', false);
    const socialRead = makeNotification('n-soc', 'NEW_FOLLOWER', true);
    const replyUnread = makeNotification('n-rep', 'COMMENT_REPLY', false);
    http.expectOne('/api/v1/notifications/unread-count').flush({ count: 2 });
    http.expectOne('/api/v1/notifications?size=20').flush({
      content: [liveUnread, socialRead, replyUnread],
    });
    await vi.waitFor(() => expect(store.items()).toHaveLength(3));

    // Clear only 'live' tab
    store.clearNotifications('live');
    expect(store.items().map((i) => i.id)).toEqual(['n-soc', 'n-rep']);
    expect(store.unreadCount()).toBe(1);
    expect(broadcastSpy).toHaveBeenCalledWith({
      type: 'CLEAR_FILTER',
      filter: 'live',
    });
    http
      .expectOne(
        (req) =>
          req.method === 'DELETE' &&
          req.url === '/api/v1/notifications' &&
          req.params.get('filter') === 'live',
      )
      .flush(null);
    TestBed.tick();
    http.expectOne('/api/v1/notifications/unread-count').flush({ count: 1 });
    http.expectOne('/api/v1/notifications?size=20').flush({ content: [socialRead, replyUnread] });
    await vi.waitFor(() => expect(store.clearing()).toBe(false));

    // Error rollback when clearing 'social'
    store.clearNotifications('social');
    expect(store.items()).toHaveLength(0);
    expect(store.unreadCount()).toBe(0);
    http
      .expectOne(
        (req) =>
          req.method === 'DELETE' &&
          req.url === '/api/v1/notifications' &&
          req.params.get('filter') === 'social',
      )
      .flush('fail', { status: 500, statusText: 'Server Error' });
    expect(store.items().map((i) => i.id)).toEqual(['n-soc', 'n-rep']);
    expect(store.unreadCount()).toBe(1);
    expect(showToastSpy).toHaveBeenCalledWith("Couldn't clear notifications.");
    TestBed.tick();
    http.expectOne('/api/v1/notifications/unread-count').flush({ count: 1 });
    http.expectOne('/api/v1/notifications?size=20').flush({ content: [socialRead, replyUnread] });
    await vi.waitFor(() => expect(store.clearing()).toBe(false));

    // Clear 'all' omits filter param
    store.clearNotifications('all');
    expect(store.items()).toHaveLength(0);
    expect(store.unreadCount()).toBe(0);
    http
      .expectOne(
        (req) =>
          req.method === 'DELETE' &&
          req.url === '/api/v1/notifications' &&
          !req.params.has('filter'),
      )
      .flush(null);
    TestBed.tick();
    http.expectOne('/api/v1/notifications/unread-count').flush({ count: 0 });
    http.expectOne('/api/v1/notifications?size=20').flush({ content: [] });
  });

  it('hydrates follow relationship on load so already-followed actors show Following, once per actor', async () => {
    getSocialStatsSpy.mockImplementation(() =>
      of({
        followerCount: 1,
        followingCount: 1,
        followedByMe: true,
        followsMe: true,
      }),
    );
    const store = TestBed.inject(NotificationsStore);
    const http = TestBed.inject(HttpTestingController);
    TestBed.tick();
    http.expectOne('/api/v1/notifications/unread-count').flush({ count: 2 });
    http.expectOne('/api/v1/notifications?size=20').flush({
      content: [
        makeNotification('n-fol-1', 'NEW_FOLLOWER', true),
        makeNotification('n-fol-2', 'NEW_FOLLOWER', true),
      ],
    });
    // Unknown until hydrated: no wrong "Follow back" flash.
    expect(store.actionFor(makeNotification('n-fol-1', 'NEW_FOLLOWER'))).toBeNull();
    await vi.waitFor(() => expect(store.isFollowingActor('actor-1')).toBe(true));
    expect(getSocialStatsSpy).toHaveBeenCalledTimes(1);
    expect(getSocialStatsSpy).toHaveBeenCalledWith('actor-1');
  });
  it('keeps join and toast in sync across open, joining, connected, and closed room state', async () => {
    const store = TestBed.inject(NotificationsStore);
    const http = TestBed.inject(HttpTestingController);
    TestBed.tick();
    http.expectOne('/api/v1/notifications/unread-count').flush({ count: 0 });
    http.expectOne('/api/v1/notifications?size=20').flush({ content: [] });
    const item = makeNotification('n-room');
    handlers?.onNotification(item, false);
    const data = showActionSpy.mock.calls[0]?.[1]?.data as NotificationToastData;
    expect(data.label()).toBe('Open alerts');
    store.syncLiveRooms([{ id: 'room-1' }]);
    expect(data.label()).toBe('Join room');
    store.syncRoomTransition('room-1', null);
    expect(store.actionFor(item)?.kind).toBe('joining');
    expect(store.openNotification(item)).toBe(false);
    store.syncRoomTransition(null, null);
    store.syncActiveRoom('room-1');
    expect(store.actionFor(item)?.kind).toBe('return');
    store.syncActiveRoom(null);
    store.syncLiveRooms([], new Set(['room-1']));
    expect(data.label()).toBe('Open alerts');
    data.activate();
    expect(navigateSpy).toHaveBeenCalledWith(['/notifications']);
    expect(navigateSpy).not.toHaveBeenCalledWith(['/room', 'room-1']);
  });

  it('leaves an unverified historical follower neutral when stats fail', async () => {
    getSocialStatsSpy.mockImplementation(() => throwError(() => new Error('offline')));
    const store = TestBed.inject(NotificationsStore);
    const http = TestBed.inject(HttpTestingController);
    TestBed.tick();
    http.expectOne('/api/v1/notifications/unread-count').flush({ count: 0 });
    const item = makeNotification('n-failed', 'NEW_FOLLOWER', true);
    http.expectOne('/api/v1/notifications?size=20').flush({ content: [item] });
    await vi.waitFor(() => expect(getSocialStatsSpy).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    expect(store.actionFor(item)).toBeNull();
    await store.followBack(item);
    expect(setFollowingSpy).not.toHaveBeenCalled();
  });

  it('never lets an older relationship response overwrite a newer unfollow event', async () => {
    const pending = new Subject<{
      followerCount: number;
      followingCount: number;
      followedByMe: boolean;
      followsMe: boolean;
    }>();
    getSocialStatsSpy.mockReturnValue(pending);
    const store = TestBed.inject(NotificationsStore);
    const http = TestBed.inject(HttpTestingController);
    TestBed.tick();
    http.expectOne('/api/v1/notifications/unread-count').flush({ count: 0 });
    const item = makeNotification('n-race', 'NEW_FOLLOWER', true);
    http.expectOne('/api/v1/notifications?size=20').flush({ content: [item] });
    await vi.waitFor(() => expect(getSocialStatsSpy).toHaveBeenCalledTimes(1));
    handlers?.onRelationshipChanged?.({
      userId: item.actorId,
      following: false,
      followsMe: false,
    });
    pending.next({
      followerCount: 1,
      followingCount: 0,
      followedByMe: false,
      followsMe: true,
    });
    await Promise.resolve();
    expect(store.actionFor(item)?.kind).toBe('profile');
  });

  it('does not clear a new SSE alert when mark all is in flight', async () => {
    const store = TestBed.inject(NotificationsStore);
    const http = TestBed.inject(HttpTestingController);
    TestBed.tick();
    http.expectOne('/api/v1/notifications/unread-count').flush({ count: 1 });
    const older = { ...makeNotification('older'), createdAt: '2026-12-02T09:00:00.100Z' };
    http.expectOne('/api/v1/notifications?size=20').flush({ content: [older] });
    await vi.waitFor(() => expect(store.unreadCount()).toBe(1));
    const anchor = { ...makeNotification('anchor'), createdAt: '2026-12-02T09:00:00.100001Z' };
    handlers?.onNotification(anchor, true);
    store.markAllRead();
    const request = http.expectOne('/api/v1/notifications/mark-read-through/anchor');
    store.markAllRead();
    http.expectNone('/api/v1/notifications/mark-read-through/anchor');
    const incoming = {
      ...makeNotification('new'),
      createdAt: '2026-12-02T09:00:01Z',
    };
    handlers?.onNotification(incoming, true);
    expect(store.unreadCount()).toBe(1);
    expect(store.items().find((row) => row.id === incoming.id)?.read).toBe(false);
    request.flush(null);
    TestBed.tick();
    http.expectOne('/api/v1/notifications/unread-count').flush({ count: 1 });
    http.expectOne('/api/v1/notifications?size=20').flush({
      content: [incoming, { ...anchor, read: true }, { ...older, read: true }],
    });
    await vi.waitFor(() => expect(store.unreadCount()).toBe(1));
    expect(store.items().find((row) => row.id === incoming.id)?.read).toBe(false);
  });
});
