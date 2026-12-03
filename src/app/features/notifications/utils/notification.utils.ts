import type {
  NotificationDto,
  NotificationFilter,
  NotificationGroup,
  NotificationRoomStatus,
  NotificationType,
} from '../models/notification.model';

const VALID_NOTIFICATION_TYPES: ReadonlySet<string> = new Set<NotificationType>([
  'HOST_WENT_LIVE',
  'ROOM_DIRECT_INVITE',
  'COMMENT_MENTION',
  'COMMENT_REPLY',
  'NEW_FOLLOWER',
]);

export function isNotificationType(value: unknown): value is NotificationType {
  return typeof value === 'string' && VALID_NOTIFICATION_TYPES.has(value);
}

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

export function isNotificationClickable(
  item: NotificationDto,
  roomStatus: NotificationRoomStatus = 'unknown',
): boolean {
  if (item.type === 'NEW_FOLLOWER') {
    return true;
  }
  return roomStatus !== 'ended';
}

export function formatNotificationTitle(item: NotificationDto): string {
  const raw = item.title?.trim();
  if (raw && raw.toLowerCase() !== 'notification') {
    return raw;
  }
  const actor = item.actorName?.trim() || 'Someone';
  switch (item.type) {
    case 'HOST_WENT_LIVE':
      return `${actor} started a live room`;
    case 'ROOM_DIRECT_INVITE':
      return `${actor} invited you to join a room`;
    case 'COMMENT_MENTION':
      return `${actor} mentioned you in a room`;
    case 'COMMENT_REPLY':
      return `${actor} replied to your comment`;
    case 'NEW_FOLLOWER':
      return `${actor} started following you`;
  }
}

const GENERIC_NOTIFICATION_BODY_RE = /^(?:tap|click)\s+to\b/i;

export function formatNotificationBody(item: NotificationDto): string | null {
  const raw = item.body?.trim();
  if (!raw) return null;
  if (GENERIC_NOTIFICATION_BODY_RE.test(raw)) {
    return null;
  }
  const normalizedRaw = raw.toLowerCase();
  const normalizedTitle = formatNotificationTitle(item).trim().toLowerCase();
  if (normalizedRaw === normalizedTitle || normalizedTitle.endsWith(normalizedRaw)) {
    return null;
  }
  return raw;
}

export function notificationActionLabel(
  type: NotificationType,
  roomStatus: NotificationRoomStatus = 'unknown',
): string {
  if (type === 'NEW_FOLLOWER') {
    return 'View profile';
  }
  if (roomStatus === 'ended') {
    return 'Room ended';
  }
  switch (type) {
    case 'HOST_WENT_LIVE':
      return 'Join live room';
    case 'ROOM_DIRECT_INVITE':
      return 'Accept invite';
    case 'COMMENT_MENTION':
      return 'View mention';
    case 'COMMENT_REPLY':
      return 'View reply';
  }
}

export function resolveNotificationTargetUrl(params: {
  readonly type?: string | null;
  readonly referenceId?: string | null;
  readonly actorName?: string | null;
}): string {
  const type = params.type ?? null;
  const referenceId = params.referenceId?.trim() || null;
  const actorName = params.actorName?.trim() || null;

  if (type === 'NEW_FOLLOWER') {
    return actorName && actorName.length >= 2
      ? `/people?q=${encodeURIComponent(actorName)}`
      : '/people';
  }
  if (
    type === 'HOST_WENT_LIVE' ||
    type === 'ROOM_DIRECT_INVITE' ||
    type === 'COMMENT_MENTION' ||
    type === 'COMMENT_REPLY'
  ) {
    return referenceId ? `/room/${encodeURIComponent(referenceId)}` : '/rooms';
  }
  if (referenceId) {
    return `/room/${encodeURIComponent(referenceId)}`;
  }
  return '/notifications';
}

export function normalizeSameOriginUrl(
  rawUrl: string | null | undefined,
  currentOrigin = typeof location !== 'undefined' ? location.origin : 'https://sadafm.local',
): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed, currentOrigin);
    if (parsed.origin === currentOrigin && (parsed.protocol === 'http:' || parsed.protocol === 'https:')) {
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
  } catch {
    return null;
  }
  return null;
}

function readStringField(obj: unknown, key: string): string | null {
  if (!obj || typeof obj !== 'object') return null;
  const val: unknown = Reflect.get(obj, key);
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : null;
}

export function resolvePushClickUrl(
  data: unknown,
  action?: string,
  currentOrigin?: string,
): string {
  if (data && typeof data === 'object') {
    const onActionClick: unknown = Reflect.get(data, 'onActionClick');
    if (onActionClick && typeof onActionClick === 'object') {
      if (action) {
        const actionEntry: unknown = Reflect.get(onActionClick, action);
        const actionUrl = normalizeSameOriginUrl(readStringField(actionEntry, 'url'), currentOrigin);
        if (actionUrl) return actionUrl;
      }
      const defaultEntry: unknown = Reflect.get(onActionClick, 'default');
      const defaultUrl = normalizeSameOriginUrl(readStringField(defaultEntry, 'url'), currentOrigin);
      if (defaultUrl) return defaultUrl;
    }
    const directUrl =
      normalizeSameOriginUrl(readStringField(data, 'url'), currentOrigin) ??
      normalizeSameOriginUrl(readStringField(data, 'clickUrl'), currentOrigin);
    if (directUrl) return directUrl;
  }

  return resolveNotificationTargetUrl({
    type: readStringField(data, 'type'),
    referenceId: readStringField(data, 'referenceId'),
    actorName: readStringField(data, 'actorName'),
  });
}

export function parseNotificationFromPushData(payload: unknown): NotificationDto | null {
  if (!payload || typeof payload !== 'object') return null;
  const envelope: unknown = Reflect.get(payload, 'notification') ?? payload;
  const dataObj: unknown =
    (envelope && typeof envelope === 'object' ? Reflect.get(envelope, 'data') : null) ?? payload;

  const id =
    readStringField(dataObj, 'notificationId') ??
    readStringField(dataObj, 'id') ??
    readStringField(payload, 'notificationId') ??
    readStringField(payload, 'id');
  const rawType = readStringField(dataObj, 'type') ?? readStringField(payload, 'type');

  if (!id || !isNotificationType(rawType)) {
    return null;
  }

  const createdAt =
    readStringField(dataObj, 'createdAt') ??
    readStringField(payload, 'createdAt') ??
    new Date().toISOString();

  return {
    id,
    actorId: readStringField(dataObj, 'actorId') ?? readStringField(payload, 'actorId') ?? '',
    actorName: readStringField(dataObj, 'actorName') ?? readStringField(payload, 'actorName'),
    actorAvatar:
      readStringField(dataObj, 'actorAvatar') ?? readStringField(payload, 'actorAvatar'),
    type: rawType,
    referenceId:
      readStringField(dataObj, 'referenceId') ?? readStringField(payload, 'referenceId'),
    title:
      readStringField(envelope, 'title') ??
      readStringField(dataObj, 'title') ??
      readStringField(payload, 'title'),
    body:
      readStringField(envelope, 'body') ??
      readStringField(dataObj, 'body') ??
      readStringField(payload, 'body'),
    read: false,
    createdAt,
  };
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

