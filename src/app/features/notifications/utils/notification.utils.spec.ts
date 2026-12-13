import {
  formatNotificationBody,
  formatNotificationBody,
  formatNotificationTime,
  formatNotificationTitle,
  formatCommentGroupTitle,
  formatFollowerGroupTitle,
  formatHostLiveGroupTitle,
  formatUnreadDigest,
  groupNotificationsByDay,
  isNotificationClickable,
  matchesNotificationFilter,
  normalizeSameOriginUrl,
  notificationActionLabel,
  notificationTypeIcon,
  notificationTypeLabel,
  parseNotificationFromPushData,
  resolvePushClickUrl,
} from './notification.utils';
import type { NotificationDto } from '../models/notification.model';

function makeItem(
  id: string,
  type: NotificationDto['type'],
  read: boolean,
  createdAt: string,
): NotificationDto {
  return {
    id,
    actorId: 'u-1',
    actorName: 'Amina',
    actorAvatar: null,
    type,
    referenceId: 'room-1',
    title: 'Alert',
    body: null,
    read,
    createdAt,
  };
}

describe('notification utils', () => {
  it('formats relative timestamps cleanly', () => {
    const now = Date.parse('2026-12-02T12:00:00Z');
    expect(formatNotificationTime('2026-12-02T11:59:45Z', now)).toBe('Just now');
    expect(formatNotificationTime('2026-12-02T11:55:00Z', now)).toBe('5 min ago');
    expect(formatNotificationTime('2026-12-02T09:00:00Z', now)).toBe('3 hours ago');
    expect(formatNotificationTime('2026-12-01T12:00:00Z', now)).toBe('Yesterday');
    expect(formatNotificationTime('2026-11-29T12:00:00Z', now)).toBe('3 days ago');
  });

  it('groups notifications into Today, Yesterday and Earlier buckets', () => {
    const now = new Date(2026, 11, 2, 14, 0, 0).getTime();
    const todayIso = new Date(2026, 11, 2, 9, 30, 0).toISOString();
    const yesterdayIso = new Date(2026, 11, 1, 21, 0, 0).toISOString();
    const earlierIso = new Date(2026, 10, 30, 21, 0, 0).toISOString();

    const groups = groupNotificationsByDay(
      [
        makeItem('n1', 'HOST_WENT_LIVE', false, todayIso),
        makeItem('n2', 'NEW_FOLLOWER', true, yesterdayIso),
        makeItem('n3', 'COMMENT_REPLY', true, earlierIso),
      ],
      now,
    );

    expect(groups.map((g) => g.key)).toEqual(['today', 'yesterday', 'earlier']);
    expect(groups[0]?.items.map((i) => i.id)).toEqual(['n1']);
    expect(groups[1]?.items.map((i) => i.id)).toEqual(['n2']);
    expect(groups[2]?.items.map((i) => i.id)).toEqual(['n3']);
  });

  it('groups adjacent recent unread followers while preserving individual event types', () => {
    const now = new Date(2026, 11, 2, 14, 0, 0).getTime();
    const followers = [
      {
        ...makeItem('n1', 'NEW_FOLLOWER', false, '2026-12-02T13:59:00Z'),
        actorId: 'u-1',
        actorName: 'Chadia',
      },
      {
        ...makeItem('n2', 'NEW_FOLLOWER', false, '2026-12-02T13:58:00Z'),
        actorId: 'u-2',
        actorName: 'Negan',
      },
      {
        ...makeItem('n3', 'NEW_FOLLOWER', false, '2026-12-02T13:57:00Z'),
        actorId: 'u-3',
        actorName: 'Imane',
      },
    ];
    const invitation = makeItem('n4', 'ROOM_DIRECT_INVITE', false, '2026-12-02T13:56:00Z');

    const entries = groupNotificationsByDay([...followers, invitation], now)[0]?.entries;

    expect(entries?.map((entry) => entry.kind)).toEqual(['followers', 'notification']);
    expect(
      entries?.[0]?.kind === 'followers' ? entries[0].items.map((item) => item.id) : [],
    ).toEqual(['n1', 'n2', 'n3']);
    expect(formatFollowerGroupTitle(followers)).toBe('Chadia, Negan and Imane followed you');
  });

  it('filters by unread, live room, and social categories and maps labels/icons/actions', () => {
    const live = makeItem('n1', 'HOST_WENT_LIVE', false, '2026-12-02T10:00:00Z');
    const social = makeItem('n2', 'COMMENT_REPLY', true, '2026-12-02T09:00:00Z');

    expect(matchesNotificationFilter(live, 'unread')).toBe(true);
    expect(matchesNotificationFilter(social, 'unread')).toBe(false);
    expect(matchesNotificationFilter(live, 'live')).toBe(true);
    expect(matchesNotificationFilter(social, 'live')).toBe(false);
    expect(matchesNotificationFilter(social, 'social')).toBe(true);

    expect(notificationTypeLabel('HOST_WENT_LIVE')).toBe('Went live');
    expect(notificationTypeIcon('ROOM_DIRECT_INVITE')).toBe('chat_bubble_outline');
    expect(notificationActionLabel('HOST_WENT_LIVE', 'live')).toBe('Join live room');
    expect(notificationActionLabel('HOST_WENT_LIVE', 'ended')).toBe('Room ended');
    expect(notificationActionLabel('ROOM_DIRECT_INVITE', 'ended')).toBe('Room ended');
    expect(notificationActionLabel('ROOM_DIRECT_INVITE', 'live')).toBe('Accept invite');
    expect(notificationActionLabel('COMMENT_MENTION', 'live')).toBe('View mention');
    expect(notificationActionLabel('COMMENT_REPLY', 'live')).toBe('View reply');
    expect(notificationActionLabel('NEW_FOLLOWER')).toBe('View profile');

    const follower = makeItem('n3', 'NEW_FOLLOWER', false, '2026-12-02T10:00:00Z');
    expect(isNotificationClickable(live, 'live')).toBe(true);
    expect(isNotificationClickable(live, 'ended')).toBe(false);
    expect(isNotificationClickable(social, 'ended')).toBe(false);
    expect(isNotificationClickable(follower, 'unknown')).toBe(true);

    expect(formatNotificationTitle({ ...live, title: null })).toBe('Amina started a room');
    expect(
      formatNotificationTitle({
        ...follower,
        title: 'Notification',
      }),
    ).toBe('Amina followed you');

    expect(
      formatNotificationBody({
        ...follower,
        body: 'Tap to see people on SadaFM.',
      }),
    ).toBeNull();
    expect(formatNotificationBody({ ...live, body: 'Click to open this room' })).toBeNull();
    expect(
      formatNotificationBody({
        ...live,
        title: 'Amina started a room',
        body: 'Amina started a room',
      }),
    ).toBeNull();
    expect(
      formatNotificationBody({
        ...follower,
        title: null,
        body: 'Started following you',
      }),
    ).toBeNull();
    expect(formatNotificationBody({ ...live, body: 'Arabic Café' })).toBe('Arabic Café');
    expect(formatNotificationBody({ ...live, body: '   ' })).toBeNull();
  });

  it('resolves push click targets safely across direct URLs, semantic types, and origin checks', () => {
    expect(
      normalizeSameOriginUrl('https://sadafm.com/room/r1?tab=chat', 'https://sadafm.com'),
    ).toBe('/room/r1?tab=chat');
    expect(normalizeSameOriginUrl('https://evil.example/phish', 'https://sadafm.com')).toBeNull();
    expect(normalizeSameOriginUrl('//evil.example/phish', 'https://sadafm.com')).toBeNull();

    expect(resolvePushClickUrl({ type: 'NEW_FOLLOWER', actorName: 'Nadia' })).toBe(
      '/people?q=Nadia',
    );
    expect(resolvePushClickUrl({ type: 'COMMENT_MENTION', referenceId: 'room-42' })).toBe(
      '/room/room-42',
    );
    expect(
      resolvePushClickUrl(
        {
          onActionClick: {
            default: { url: '/room/r-1' },
            join: { url: '/room/r-2' },
          },
        },
        'join',
      ),
    ).toBe('/room/r-2');
    expect(resolvePushClickUrl({})).toBe('/notifications');
  });

  it('parses foreground Web Push payloads into NotificationDto when complete', () => {
    const parsed = parseNotificationFromPushData({
      notification: {
        title: 'Youssef replied',
        body: 'Great pronunciation!',
        data: {
          notificationId: 'n-77',
          type: 'COMMENT_REPLY',
          actorId: 'u-7',
          actorName: 'Youssef',
          referenceId: 'room-9',
          createdAt: '2026-12-02T11:00:00Z',
        },
      },
    });
    expect(parsed).toEqual({
      id: 'n-77',
      actorId: 'u-7',
      actorName: 'Youssef',
      actorAvatar: null,
      type: 'COMMENT_REPLY',
      referenceId: 'room-9',
      title: 'Youssef replied',
      body: 'Great pronunciation!',
      read: false,
      createdAt: '2026-12-02T11:00:00Z',
    });
    expect(parseNotificationFromPushData({ title: 'Ping' })).toBeNull();
  });
  it('removes technical language codes from body text', () => {
    expect(formatNotificationBody({ ...live, body: 'English practice (en)' })).toBe(
      'English practice',
    );
  });

  it('collapses host-live and comment repeats into digest entries', () => {
    const now = new Date(2026, 11, 2, 14, 0, 0).getTime();
    const at = (hour: number, minute = 0): string =>
      new Date(2026, 11, 2, hour, minute, 0).toISOString();
    const groups = groupNotificationsByDay(
      [
        makeItem('live-3', 'HOST_WENT_LIVE', false, at(13, 30)),
        makeItem('live-2', 'HOST_WENT_LIVE', false, at(12, 0)),
        makeItem('live-1', 'HOST_WENT_LIVE', true, at(9, 0)),
        makeItem('reply-2', 'COMMENT_REPLY', false, at(8, 30)),
        makeItem('mention-1', 'COMMENT_MENTION', false, at(8, 0)),
        {
          ...makeItem('other', 'HOST_WENT_LIVE', false, at(7, 0)),
          actorId: 'u-2',
        },
      ],
      now,
    );
    const entries = groups[0]?.entries ?? [];
    expect(entries.map((entry) => entry.kind)).toEqual(['host-live', 'comments', 'notification']);
    const hostLive = entries[0];
    if (hostLive?.kind !== 'host-live') throw new Error('expected host-live entry');
    expect(hostLive.items.map((item) => item.id)).toEqual(['live-3', 'live-2', 'live-1']);
    expect(formatHostLiveGroupTitle(hostLive.items)).toBe('Amina started 3 rooms');
    const comments = entries[1];
    if (comments?.kind !== 'comments') throw new Error('expected comments entry');
    expect(formatCommentGroupTitle(comments.items)).toBe(
      'Amina mentioned and replied to you 2 times',
    );
  });

  it('does not collapse comment repeats across rooms or stale host-live repeats', () => {
    const now = new Date(2026, 11, 2, 23, 0, 0).getTime();
    const at = (hour: number): string => new Date(2026, 11, 2, hour, 0, 0).toISOString();
    const groups = groupNotificationsByDay(
      [
        {
          ...makeItem('r1', 'COMMENT_REPLY', false, at(22)),
          referenceId: 'room-1',
        },
        {
          ...makeItem('r2', 'COMMENT_REPLY', false, at(21)),
          referenceId: 'room-2',
        },
        makeItem('live-new', 'HOST_WENT_LIVE', false, at(20)),
        makeItem('live-old', 'HOST_WENT_LIVE', false, at(1)),
      ],
      now,
    );
    expect(groups[0]?.entries.map((entry) => entry.kind)).toEqual([
      'notification',
      'notification',
      'notification',
      'notification',
    ]);
  });

  it('groups same-host rooms even when other notifications interleave', () => {
    const now = new Date(2026, 11, 2, 14, 0, 0).getTime();
    const at = (hour: number): string => new Date(2026, 11, 2, hour, 0, 0).toISOString();
    const groups = groupNotificationsByDay(
      [
        makeItem('live-2', 'HOST_WENT_LIVE', false, at(13)),
        { ...makeItem('follower', 'NEW_FOLLOWER', true, at(12)), actorId: 'u-9' },
        makeItem('live-1', 'HOST_WENT_LIVE', false, at(11)),
      ],
      now,
    );
    expect(groups[0]?.entries.map((entry) => entry.kind)).toEqual(['host-live', 'notification']);
  });

  it('summarises unread notifications as a one-line digest', () => {
    const at = '2026-12-02T12:00:00Z';
    expect(
      formatUnreadDigest([
        makeItem('a', 'HOST_WENT_LIVE', false, at),
        makeItem('b', 'HOST_WENT_LIVE', false, at),
        makeItem('c', 'COMMENT_REPLY', false, at),
        makeItem('d', 'NEW_FOLLOWER', true, at),
      ]),
    ).toBe('2 live rooms · 1 mention & replies');
    expect(formatUnreadDigest([makeItem('a', 'HOST_WENT_LIVE', false, at)])).toBeNull();
  });
});
