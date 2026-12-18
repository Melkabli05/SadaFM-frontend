export type NotificationType =
  'HOST_WENT_LIVE' | 'ROOM_DIRECT_INVITE' | 'COMMENT_MENTION' | 'COMMENT_REPLY' | 'NEW_FOLLOWER';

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

export interface PushDeviceTokenPayload {
  readonly token: string;
  readonly platform: string;
}

export type PushCapability =
  'ios-browser-tab' | 'promptable' | 'granted' | 'denied' | 'unsupported';

export type NotificationFilter = 'all' | 'unread' | 'live' | 'social';

export type NotificationRoomStatus =
  'live' | 'ended' | 'unknown' | 'unavailable' | 'checking' | 'offline';

export interface NotificationGroup {
  readonly key: 'today' | 'yesterday' | 'earlier';
  readonly label: string;
  readonly items: readonly NotificationDto[];
  readonly entries: readonly NotificationFeedEntry[];
}

export type NotificationFeedEntry =
  | { readonly kind: 'notification'; readonly key: string; readonly item: NotificationDto }
  | {
      readonly kind: 'followers';
      readonly key: string;
      readonly items: readonly NotificationDto[];
    }
  | {
      // Consecutive HOST_WENT_LIVE repeats from one host, collapsed into one
      // digest row (newest first). Expandable in the inbox.
      readonly kind: 'host-live';
      readonly key: string;
      readonly items: readonly NotificationDto[];
    }
  | {
      // Consecutive mention/reply repeats from one actor in one room.
      readonly kind: 'comments';
      readonly key: string;
      readonly items: readonly NotificationDto[];
    };

/** Realtime follow-state sync (SSE `relationship`): perspective of the receiving user. */
export interface RelationshipChangedDto {
  readonly userId: string;
  readonly following: boolean;
  readonly followsMe: boolean;
}

/** Ephemeral private-message hint. Never carries sender or message content. */
export interface MessagingNoticeDto {
  readonly id: string;
  readonly messageId: string;
  readonly conversationId: string;
  readonly kind: 'MESSAGE' | 'REQUEST';
  readonly mediaType: 'TEXT' | 'GIF' | 'VOICE';
  readonly previewAllowed: boolean;
  readonly soundAllowed: boolean;
}

export interface DmInvalidation {
  readonly conversationId: string;
  readonly actorId: string;
  readonly messageId?: string;
  readonly sequence: number;
  readonly created: boolean;
}

export type NotificationBroadcastMessage =
  | {
      readonly type: 'NEW_NOTIFICATION';
      readonly item: NotificationDto;
      readonly eventId?: string | null;
    }
  | { readonly type: 'LIVE_MUTE_CHANGED'; readonly actorId: string; readonly muted: boolean }
  | { readonly type: 'MARK_ONE_READ'; readonly id: string }
  | { readonly type: 'ROLLBACK_ONE_READ'; readonly id: string }
  | { readonly type: 'MARK_ALL_READ' }
  | { readonly type: 'DELETE_ONE'; readonly id: string }
  | { readonly type: 'CLEAR_FILTER'; readonly filter: NotificationFilter }
  | { readonly type: 'RELATIONSHIP_CHANGED'; readonly item: RelationshipChangedDto }
  | { readonly type: 'SYNC_INBOX' }
  | { readonly type: 'DM_INVALIDATED'; readonly change?: DmInvalidation }
  | { readonly type: 'LEADER_HEARTBEAT' };
