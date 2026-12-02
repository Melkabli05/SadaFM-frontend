import {
  formatNotificationTime,
  groupNotificationsByDay,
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
    expect(formatNotificationTime('2026-12-02T11:55:00Z', now)).toBe('5m ago');
    expect(formatNotificationTime('2026-12-02T09:00:00Z', now)).toBe('3h ago');
    expect(formatNotificationTime('2026-12-01T12:00:00Z', now)).toBe('Yesterday');
    expect(formatNotificationTime('2026-11-29T12:00:00Z', now)).toBe('3d ago');
  });

  it('groups items into Today and Earlier buckets', () => {
    const now = new Date(2026, 11, 2, 14, 0, 0).getTime();
    const todayIso = new Date(2026, 11, 2, 9, 30, 0).toISOString();
    const earlierIso = new Date(2026, 11, 1, 21, 0, 0).toISOString();

    const groups = groupNotificationsByDay(
      [
        makeItem('n1', 'HOST_WENT_LIVE', false, todayIso),
        makeItem('n2', 'NEW_FOLLOWER', true, earlierIso),
      ],
      now,
    );

    expect(groups.map((g) => g.key)).toEqual(['today', 'earlier']);
    expect(groups[0]?.items.map((i) => i.id)).toEqual(['n1']);
    expect(groups[1]?.items.map((i) => i.id)).toEqual(['n2']);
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
    expect(notificationTypeIcon('ROOM_DIRECT_INVITE')).toBe('mail');
    expect(notificationActionLabel('HOST_WENT_LIVE', 'live')).toBe('Join live room');
    expect(notificationActionLabel('HOST_WENT_LIVE', 'ended')).toBe('Browse rooms');
    expect(notificationActionLabel('ROOM_DIRECT_INVITE', 'live')).toBe('Accept invite');
    expect(notificationActionLabel('COMMENT_MENTION', 'live')).toBe('Jump to mention');
    expect(notificationActionLabel('COMMENT_REPLY', 'live')).toBe('View reply');
    expect(notificationActionLabel('NEW_FOLLOWER')).toBe('Find in People');
  });

  it('resolves push click targets safely across direct URLs, semantic types, and origin checks', () => {
    expect(normalizeSameOriginUrl('https://sadafm.com/room/r1?tab=chat', 'https://sadafm.com')).toBe(
      '/room/r1?tab=chat',
    );
    expect(normalizeSameOriginUrl('https://evil.example/phish', 'https://sadafm.com')).toBeNull();
    expect(normalizeSameOriginUrl('//evil.example/phish', 'https://sadafm.com')).toBeNull();

    expect(
      resolvePushClickUrl({ type: 'NEW_FOLLOWER', actorName: 'Nadia' }),
    ).toBe('/people?q=Nadia');
    expect(
      resolvePushClickUrl({ type: 'COMMENT_MENTION', referenceId: 'room-42' }),
    ).toBe('/room/room-42');
    expect(
      resolvePushClickUrl({
        onActionClick: { default: { url: '/room/r-1' }, join: { url: '/room/r-2' } },
      }, 'join'),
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
});
