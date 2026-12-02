import {
  formatNotificationTime,
  groupNotificationsByDay,
  matchesNotificationFilter,
  notificationTypeIcon,
  notificationTypeLabel,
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

  it('filters by unread, live room, and social categories and maps labels/icons', () => {
    const live = makeItem('n1', 'HOST_WENT_LIVE', false, '2026-12-02T10:00:00Z');
    const social = makeItem('n2', 'COMMENT_REPLY', true, '2026-12-02T09:00:00Z');

    expect(matchesNotificationFilter(live, 'unread')).toBe(true);
    expect(matchesNotificationFilter(social, 'unread')).toBe(false);
    expect(matchesNotificationFilter(live, 'live')).toBe(true);
    expect(matchesNotificationFilter(social, 'live')).toBe(false);
    expect(matchesNotificationFilter(social, 'social')).toBe(true);

    expect(notificationTypeLabel('HOST_WENT_LIVE')).toBe('Went live');
    expect(notificationTypeIcon('ROOM_DIRECT_INVITE')).toBe('mail');
  });
});
