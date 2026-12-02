export type NotificationType =
  | 'HOST_WENT_LIVE'
  | 'ROOM_DIRECT_INVITE'
  | 'COMMENT_MENTION'
  | 'COMMENT_REPLY'
  | 'NEW_FOLLOWER';

export interface NotificationDto {
  readonly id: string;
  readonly actorId: string;
  readonly actorName: string | null;
  readonly actorAvatar: string | null;
  readonly type: NotificationType;
  readonly referenceId: string | null;
  readonly title: string | null;
  readonly body: string | null;
  readonly read: boolean;
  readonly createdAt: string;
}

export interface NotificationPageDto {
  readonly content: readonly NotificationDto[];
  readonly nextPageable?: unknown;
  readonly cursors?: readonly unknown[];
}

export interface UnreadCountDto {
  readonly count: number;
}

export interface PushSubscriptionPayload {
  readonly endpoint: string;
  readonly p256dh: string;
  readonly auth: string;
  readonly platform: string;
}

export type PushCapability =
  | 'ios-browser-tab'
  | 'promptable'
  | 'granted'
  | 'denied'
  | 'unsupported';

export type NotificationFilter = 'all' | 'unread' | 'live' | 'social';

export type NotificationRoomStatus = 'live' | 'ended' | 'unknown';

export interface NotificationGroup {
  readonly key: 'today' | 'earlier';
  readonly label: string;
  readonly items: readonly NotificationDto[];
}

export type NotificationBroadcastMessage =
  | {
      readonly type: 'NEW_NOTIFICATION';
      readonly item: NotificationDto;
      readonly eventId?: string | null;
    }
  | { readonly type: 'MARK_ONE_READ'; readonly id: string }
  | { readonly type: 'ROLLBACK_ONE_READ'; readonly id: string }
  | { readonly type: 'MARK_ALL_READ' }
  | { readonly type: 'DELETE_ONE'; readonly id: string }
  | { readonly type: 'CLEAR_FILTER'; readonly filter: NotificationFilter }
  | { readonly type: 'SYNC_INBOX' }
  | { readonly type: 'LEADER_HEARTBEAT' };
