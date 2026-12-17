import type { NotificationDto, NotificationRoomStatus } from '../models/notification.model';

const ACTIONS = {
  join: { kind: 'join', label: 'Join room', icon: 'graphic_eq' },
  return: { kind: 'return', label: 'Return to room', icon: 'graphic_eq' },
  joining: { kind: 'joining', label: 'Joining…', icon: 'graphic_eq' },
  conversation: { kind: 'conversation', label: 'Open conversation', icon: 'forum' },
  profile: { kind: 'profile', label: 'View profile', icon: 'person' },
  followBack: { kind: 'followBack', label: 'Follow back', icon: 'person_add' },
  following: { kind: 'following', label: 'Following', icon: 'check' },
} as const;

export type NotificationAction = (typeof ACTIONS)[keyof typeof ACTIONS];

export interface NotificationActionContext {
  readonly room?: NotificationRoomStatus;
  readonly inRoom?: boolean;
  readonly joiningRoom?: boolean;
  readonly following?: boolean;
  readonly followsMe?: boolean;
  readonly actorAccessible?: boolean;
}

/** Historical events are never evidence of present availability or relationship state. */
export function resolveNotificationAction(
  item: NotificationDto,
  state: NotificationActionContext,
): NotificationAction | null {
  if (item.type === 'NEW_FOLLOWER') {
    if (!item.actorId?.trim() || state.actorAccessible === false) return null;
    if (state.following === true) return ACTIONS.following;
    if (state.following !== false) return null;
    if (state.followsMe === true) return ACTIONS.followBack;
    return state.followsMe === false ? ACTIONS.profile : null;
  }
  if (!item.referenceId?.trim() || state.room === 'ended' || state.room === 'unavailable') {
    return null;
  }
  const comment = item.type === 'COMMENT_MENTION' || item.type === 'COMMENT_REPLY';
  if (item.type === 'ROOM_DIRECT_INVITE' && state.room !== 'live') return null;
  if (state.joiningRoom) return ACTIONS.joining;
  if (state.inRoom) return comment ? ACTIONS.conversation : ACTIONS.return;
  if (state.room !== 'live') return null;
  return comment ? ACTIONS.conversation : ACTIONS.join;
}

export function canOpenNotification(action: NotificationAction | null): boolean {
  return action !== null && action.kind !== 'joining';
}

/** Two events about the same live room still represent just one possible shortcut. */
export function groupRoomActions(
  items: readonly NotificationDto[],
  resolve: (item: NotificationDto) => NotificationAction | null,
): readonly { item: NotificationDto; action: NotificationAction }[] {
  const rooms = new Map<string, { item: NotificationDto; action: NotificationAction }>();
  for (const item of items) {
    const roomId = item.referenceId?.trim();
    if (!roomId || rooms.has(roomId) || item.type !== 'HOST_WENT_LIVE') continue;
    const action = resolve(item);
    if (action?.kind === 'join' || action?.kind === 'return' || action?.kind === 'joining') {
      rooms.set(roomId, { item, action });
    }
  }
  return [...rooms.values()];
}
