import type {
  NotificationDto,
  NotificationFilter,
  NotificationGroup,
  NotificationType,
} from '../models/notification.model';

export function isRoomNotification(type: NotificationType): boolean {
  return type === 'HOST_WENT_LIVE' || type === 'ROOM_DIRECT_INVITE';
}

export function isSocialNotification(type: NotificationType): boolean {
  return type === 'NEW_FOLLOWER' || type === 'COMMENT_MENTION' || type === 'COMMENT_REPLY';
}

export function matchesNotificationFilter(
  item: NotificationDto,
  filter: NotificationFilter,
): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'unread':
      return !item.read;
    case 'live':
      return isRoomNotification(item.type);
    case 'social':
      return isSocialNotification(item.type);
  }
}

export function notificationTypeLabel(type: NotificationType): string {
  switch (type) {
    case 'HOST_WENT_LIVE':
      return 'Went live';
    case 'ROOM_DIRECT_INVITE':
      return 'Room invite';
    case 'COMMENT_MENTION':
      return 'Mention';
    case 'COMMENT_REPLY':
      return 'Reply';
    case 'NEW_FOLLOWER':
      return 'New follower';
  }
}

export function notificationTypeIcon(type: NotificationType): string {
  switch (type) {
    case 'HOST_WENT_LIVE':
      return 'podcasts';
    case 'ROOM_DIRECT_INVITE':
      return 'mail';
    case 'COMMENT_MENTION':
      return 'alternate_email';
    case 'COMMENT_REPLY':
      return 'reply';
    case 'NEW_FOLLOWER':
      return 'person_add';
  }
}

export function formatNotificationTime(iso: string, nowMs = Date.now()): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function groupNotificationsByDay(
  items: readonly NotificationDto[],
  nowMs = Date.now(),
): readonly NotificationGroup[] {
  if (items.length === 0) return [];
  const startOfToday = new Date(nowMs);
  startOfToday.setHours(0, 0, 0, 0);
  const todayStartMs = startOfToday.getTime();

  const today: NotificationDto[] = [];
  const earlier: NotificationDto[] = [];

  for (const item of items) {
    const ts = Date.parse(item.createdAt);
    if (!Number.isNaN(ts) && ts >= todayStartMs) {
      today.push(item);
    } else {
      earlier.push(item);
    }
  }

  const groups: NotificationGroup[] = [];
  if (today.length > 0) {
    groups.push({ key: 'today', label: 'Today', items: today });
  }
  if (earlier.length > 0) {
    groups.push({ key: 'earlier', label: 'Earlier', items: earlier });
  }
  return groups;
}
