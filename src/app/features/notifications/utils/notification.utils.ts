import type {
  NotificationDto,
  NotificationFeedEntry,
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
      return 'graphic_eq';
    case 'ROOM_DIRECT_INVITE':
      return 'chat_bubble_outline';
    case 'COMMENT_MENTION':
      return 'forum';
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

const LANGUAGE_NAMES: Readonly<Record<string, string>> = {
  en: 'English',
  fr: 'French',
  es: 'Spanish',
  ar: 'Arabic',
  de: 'German',
  it: 'Italian',
  pt: 'Portuguese',
  nl: 'Dutch',
  tr: 'Turkish',
};

/** Humanise technical language codes, e.g. "English practice (en)" -> "English practice". */
export function humaniseLanguageCodes(text: string): string {
  return text
    .replace(/\s*\(([a-z]{2})\)/gi, (match, code: string) =>
      LANGUAGE_NAMES[code.toLowerCase()] ? '' : match,
    )
    .replace(
      /\b(en|fr|es|ar|de|it|pt|nl|tr)\b(?=\s*(?:·|-|$))/gi,
      (code: string) => LANGUAGE_NAMES[code.toLowerCase()] ?? code,
    )
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function formatNotificationTitle(item: NotificationDto): string {
  const raw = item.title?.trim();
  if (raw && raw.toLowerCase() !== 'notification') {
    const title = humaniseLanguageCodes(raw);
    if (item.type === 'HOST_WENT_LIVE') {
      return title.replace(/\s+went live$/i, ' started a room');
    }
    return title;
  }
  const actor = item.actorName?.trim() || 'Someone';
  switch (item.type) {
    case 'HOST_WENT_LIVE':
      return `${actor} started a room`;
    case 'ROOM_DIRECT_INVITE':
      return `${actor} invited you to a room`;
    case 'COMMENT_MENTION':
      return `${actor} mentioned you in a room`;
    case 'COMMENT_REPLY':
      return `${actor} replied to your comment`;
    case 'NEW_FOLLOWER':
      return `${actor} followed you`;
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
  return humaniseLanguageCodes(raw);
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
    if (
      parsed.origin === currentOrigin &&
      (parsed.protocol === 'http:' || parsed.protocol === 'https:')
    ) {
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
        const actionUrl = normalizeSameOriginUrl(
          readStringField(actionEntry, 'url'),
          currentOrigin,
        );
        if (actionUrl) return actionUrl;
      }
      const defaultEntry: unknown = Reflect.get(onActionClick, 'default');
      const defaultUrl = normalizeSameOriginUrl(
        readStringField(defaultEntry, 'url'),
        currentOrigin,
      );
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
  // FCM foreground messages carry the fields in a top-level `data` bag
  // (payload.data, all strings) instead of the notification envelope.
  const fcmData: unknown = Reflect.get(payload, 'data') ?? null;

  const read = (key: string): string | null =>
    readStringField(dataObj, key) ?? readStringField(fcmData, key) ?? readStringField(payload, key);

  const id = read('notificationId') ?? read('id');
  const rawType = read('type');

  if (!id || !isNotificationType(rawType)) {
    return null;
  }

  const createdAt = read('createdAt') ?? new Date().toISOString();

  return {
    id,
    actorId: read('actorId') ?? '',
    actorName: read('actorName'),
    actorAvatar: read('actorAvatar'),
    type: rawType,
    referenceId: read('referenceId'),
    title: readStringField(envelope, 'title') ?? read('title'),
    body: readStringField(envelope, 'body') ?? read('body'),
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
  if (diffMin < 60) return diffMin === 1 ? '1 min ago' : `${diffMin} min ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return diffHr === 1 ? '1 hour ago' : `${diffHr} hours ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export function groupNotificationsByDay(
  items: readonly NotificationDto[],
  nowMs = Date.now(),
): readonly NotificationGroup[] {
  if (items.length === 0) return [];
  const startOfToday = new Date(nowMs);
  startOfToday.setHours(0, 0, 0, 0);
  const todayStartMs = startOfToday.getTime();
  const startOfYesterday = new Date(todayStartMs);
  startOfYesterday.setDate(startOfYesterday.getDate() - 1);
  const yesterdayStartMs = startOfYesterday.getTime();

  const today: NotificationDto[] = [];
  const yesterday: NotificationDto[] = [];
  const earlier: NotificationDto[] = [];

  for (const item of items) {
    const ts = Date.parse(item.createdAt);
    if (!Number.isNaN(ts) && ts >= todayStartMs) {
      today.push(item);
    } else if (!Number.isNaN(ts) && ts >= yesterdayStartMs) {
      yesterday.push(item);
    } else {
      earlier.push(item);
    }
  }

  const groups: NotificationGroup[] = [];
  if (today.length > 0) {
    groups.push({
      key: 'today',
      label: 'Today',
      items: today,
      entries: groupFeedEntries(today, nowMs),
    });
  }
  if (yesterday.length > 0) {
    groups.push({
      key: 'yesterday',
      label: 'Yesterday',
      items: yesterday,
      entries: groupFeedEntries(yesterday, nowMs),
    });
  }
  if (earlier.length > 0) {
    groups.push({
      key: 'earlier',
      label: 'Earlier',
      items: earlier,
      entries: groupFeedEntries(earlier, nowMs),
    });
  }
  return groups;
}

const HOST_LIVE_COLLAPSE_WINDOW_MS = 12 * 60 * 60 * 1000;
const COMMENT_COLLAPSE_WINDOW_MS = 6 * 60 * 60 * 1000;

function isCommentNotification(type: NotificationType): boolean {
  return type === 'COMMENT_MENTION' || type === 'COMMENT_REPLY';
}

/**
 * Digest grouping for one day bucket (items newest-first): collapses
 * consecutive repeats — recent unread followers, one host going live over
 * and over, one actor mentioning/replying repeatedly in the same room —
 * into single expandable entries. Order is otherwise preserved.
 */
function groupFeedEntries(
  items: readonly NotificationDto[],
  nowMs: number,
): readonly NotificationFeedEntry[] {
  const entries: NotificationFeedEntry[] = [];
  const consumed = new Set<string>();
  for (let index = 0; index < items.length; index++) {
    const item = items[index];
    if (!item || consumed.has(item.id)) continue;
    const followerRun = recentFollowerRun(items, index, nowMs, consumed);
    if (followerRun.length > 1) {
      followerRun.forEach((entry) => consumed.add(entry.id));
      entries.push({
        kind: 'followers',
        key: `followers:${followerRun.map((follower) => follower.id).join(':')}`,
        items: followerRun,
      });
      continue;
    }
    const repeatRun = repeatRunFor(items, index, consumed);
    if (repeatRun.length > 1) {
      repeatRun.forEach((entry) => consumed.add(entry.id));
      entries.push({
        kind: item.type === 'HOST_WENT_LIVE' ? 'host-live' : 'comments',
        key: `${item.type === 'HOST_WENT_LIVE' ? 'host-live' : 'comments'}:${repeatRun
          .map((entry) => entry.id)
          .join(':')}`,
        items: repeatRun,
      });
      continue;
    }
    consumed.add(item.id);
    entries.push({ kind: 'notification', key: item.id, item });
  }
  return entries;
}

function recentFollowerRun(
  items: readonly NotificationDto[],
  start: number,
  nowMs: number,
  consumed: ReadonlySet<string>,
): readonly NotificationDto[] {
  const item = items[start];
  if (!item || item.type !== 'NEW_FOLLOWER' || item.read) return [];
  const timestamp = Date.parse(item.createdAt);
  if (Number.isNaN(timestamp) || nowMs - timestamp > 60 * 60 * 1000) return [];
  const followers = [item];
  const actorIds = new Set([item.actorId || item.id]);
  for (let cursor = start + 1; cursor < items.length; cursor++) {
    const candidate = items[cursor];
    if (!candidate || consumed.has(candidate.id) || candidate.type !== 'NEW_FOLLOWER' || candidate.read) continue;
    const candidateTimestamp = Date.parse(candidate.createdAt);
    const actorId = candidate.actorId || candidate.id;
    if (
      Number.isNaN(candidateTimestamp) ||
      timestamp - candidateTimestamp > 5 * 60 * 1000 ||
      actorIds.has(actorId)
    ) {
      continue;
    }
    actorIds.add(actorId);
    followers.push(candidate);
  }
  return followers;
}

/** Same-actor repeats within the window, even if other notifications interleave. */
function repeatRunFor(
  items: readonly NotificationDto[],
  start: number,
  consumed: ReadonlySet<string>,
): readonly NotificationDto[] {
  const item = items[start];
  if (!item || !item.actorId?.trim()) return [];
  const hostLive = item.type === 'HOST_WENT_LIVE';
  if (!hostLive && !isCommentNotification(item.type)) return [];
  const firstTimestamp = Date.parse(item.createdAt);
  if (Number.isNaN(firstTimestamp)) return [];
  const windowMs = hostLive ? HOST_LIVE_COLLAPSE_WINDOW_MS : COMMENT_COLLAPSE_WINDOW_MS;
  const run = [item];
  for (let cursor = start + 1; cursor < items.length; cursor++) {
    const candidate = items[cursor];
    if (!candidate || consumed.has(candidate.id) || candidate.actorId !== item.actorId) continue;
    const sameKind = hostLive
      ? candidate.type === 'HOST_WENT_LIVE'
      : isCommentNotification(candidate.type) &&
        candidate.referenceId !== null &&
        candidate.referenceId === item.referenceId;
    if (!sameKind) continue;
    const candidateTimestamp = Date.parse(candidate.createdAt);
    if (Number.isNaN(candidateTimestamp) || firstTimestamp - candidateTimestamp > windowMs) {
      continue;
    }
    run.push(candidate);
  }
  return run;
}

/** Nested grouped-row label: the room title (body), not the actor headline. */
export function formatGroupedItemTitle(item: NotificationDto): string {
  return formatNotificationBody(item) ?? formatNotificationTitle(item);
}

export function formatHostLiveGroupTitle(items: readonly NotificationDto[]): string {
  const actor = items[0]?.actorName?.trim() || 'Someone';
  return `${actor} started ${items.length} rooms`;
}

export function formatCommentGroupTitle(items: readonly NotificationDto[]): string {
  const actor = items[0]?.actorName?.trim() || 'Someone';
  const mentions = items.filter((item) => item.type === 'COMMENT_MENTION').length;
  if (mentions === items.length) return `${actor} mentioned you ${items.length} times`;
  if (mentions === 0) return `${actor} replied ${items.length} times`;
  return `${actor} mentioned and replied to you ${items.length} times`;
}

/** One-line unread digest, e.g. "3 live rooms · 2 replies · 1 new follower". */
export function formatUnreadDigest(items: readonly NotificationDto[]): string | null {
  const unread = items.filter((item) => !item.read);
  if (unread.length < 2) return null;
  const count = (types: readonly NotificationType[]): number =>
    unread.filter((item) => types.includes(item.type)).length;
  const parts: string[] = [];
  const live = count(['HOST_WENT_LIVE']);
  if (live > 0) parts.push(`${live} live room${live === 1 ? '' : 's'}`);
  const invites = count(['ROOM_DIRECT_INVITE']);
  if (invites > 0) parts.push(`${invites} invite${invites === 1 ? '' : 's'}`);
  const comments = count(['COMMENT_MENTION', 'COMMENT_REPLY']);
  if (comments > 0) parts.push(`${comments} mention${comments === 1 ? '' : 's'} & replies`);
  const followers = count(['NEW_FOLLOWER']);
  if (followers > 0) parts.push(`${followers} new follower${followers === 1 ? '' : 's'}`);
  return parts.length > 1 ? parts.join(' · ') : null;
}

export function formatFollowerGroupTitle(items: readonly NotificationDto[]): string {
  const names = items.map((item) => item.actorName?.trim() || 'Someone');
  if (names.length === 2) return `${names[0]} and ${names[1]} followed you`;
  if (names.length === 3) return `${names[0]}, ${names[1]} and ${names[2]} followed you`;
  return `${names[0]}, ${names[1]} and ${names.length - 2} others followed you`;
}
