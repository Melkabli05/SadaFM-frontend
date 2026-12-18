import type { DmEmoji } from '../constants/dm.constants';

export type DmTab = 'PRIMARY' | 'REQUESTS' | 'ARCHIVED';
export type DmState = 'ACTIVE' | 'PENDING_REQUEST' | 'DECLINED' | 'EXPIRED';
export type DmKind = 'TEXT' | 'CORRECTION' | 'GIF' | 'VOICE_NOTE' | 'ROOM_INVITE';
export { DM_REACTIONS } from '../constants/dm.constants';
export type { DmEmoji };
export type DmPageDirection = 'OLDER' | 'NEWER';
export type DmReportReason = 'SPAM' | 'HARASSMENT' | 'UNSAFE_CONTENT' | 'OTHER';

export interface DmConversation {
  readonly id: string;
  readonly peerId: string;
  readonly state: DmState;
  readonly incomingRequest: boolean;
  readonly lastMessageKind?: DmKind | null;
  readonly lastMessagePreview?: string | null;
  readonly lastMessageAt: string;
  readonly muted: boolean;
  readonly mutedUntil?: string | null;
  readonly archived: boolean;
  readonly unreadCount: number;
  readonly lastReadMessageId?: string | null;
  readonly requestExpiresAt?: string | null;
}

export interface DmReaction {
  readonly emoji: DmEmoji;
  readonly userId: string;
}

export interface DmMessage {
  readonly id: string;
  readonly conversationId: string;
  readonly senderId: string;
  readonly clientMsgId: string;
  readonly kind: DmKind;
  readonly body?: string | null;
  readonly correctedBody?: string | null;
  readonly mediaUrl?: string | null;
  readonly hasVoiceNote: boolean;
  readonly voiceDurationMs?: number | null;
  readonly voiceCodec?: string | null;
  readonly voiceWaveform?: readonly number[] | null;
  readonly deleted: boolean;
  readonly editedAt?: string | null;
  readonly createdAt: string;
  readonly reply?: DmReplyPreview | null;
  readonly reactions: readonly DmReaction[];
  readonly invitation?: {
    readonly roomId: string;
    readonly title: string;
    readonly targetLanguage: string;
  } | null;
  readonly deliveryStatus?: 'SENDING' | 'SENT' | 'FAILED';
  readonly retryPayload?: DmSend;
}

export interface DmPage<T> {
  readonly items: readonly T[];
  readonly hasMore: boolean;
  readonly nextCursor?: string | null;
  readonly sequence?: number | null;
}

export type DmSend = {
  readonly clientMsgId: string;
  readonly replyToMessageId?: string;
} & (
  | { kind: 'TEXT'; body: string }
  | { kind: 'CORRECTION'; body: string; correctedBody: string }
  | { kind: 'GIF'; mediaUrl: string }
  | {
      kind: 'VOICE_NOTE';
      mediaObjectKey: string;
      voiceDurationMs: number;
      voiceCodec?: string;
      voiceWaveform?: readonly number[];
    }
);

export interface DmThreadChange {
  readonly sequence: number;
  readonly kind:
    | 'DM_MESSAGE_CREATED'
    | 'DM_MESSAGE_UPDATED'
    | 'DM_MESSAGE_DELETED'
    | 'DM_MESSAGE_HIDDEN'
    | 'DM_MESSAGE_REACTIONS_CHANGED' // Retained events written before the reaction migration.
    | 'DM_REACTION_UPDATED'
    | 'DM_REQUEST_ACCEPTED'
    | 'DM_REQUEST_DECLINED';
  readonly messageId?: string | null;
}

export interface DmThreadChanges {
  readonly items: readonly DmThreadChange[];
  readonly updates: readonly DmMessage[];
  readonly nextSequence: number;
  readonly hasMore: boolean;
  readonly resetRequired: boolean;
}

export interface DmVoiceUploadRequest {
  readonly contentType: string;
  readonly sizeBytes: number;
  readonly durationMs: number;
}

export interface DmVoiceUploadGrant {
  readonly conversationId: string;
  readonly mediaObjectKey: string;
  readonly uploadUrl: string;
  readonly expiresAt: string;
}

export interface DmVoicePlaybackGrant {
  readonly messageId: string;
  readonly playbackUrl: string;
  readonly expiresAt: string;
}

export interface DmStreamEvent {
  readonly type: DmThreadChange['kind'] | 'DM_TYPING' | 'DM_READ';
  readonly conversationId: string;
  readonly actorId: string;
  readonly sequence?: number | null;
  readonly message?: DmMessage | null;
  readonly targetMessageId?: string | null;
  readonly lastReadMessageId?: string | null;
  readonly expiresAt?: string | null;
  readonly reactions?: DmReaction[] | null;
  readonly request?: boolean | null;
  readonly muted?: boolean | null;
  readonly archived?: boolean | null;
}

export interface DmMessageContext {
  readonly anchorMessageId: string;
  readonly items: readonly DmMessage[];
  readonly hasOlder: boolean;
  readonly olderCursor?: string | null;
  readonly hasNewer: boolean;
  readonly newerCursor?: string | null;
}

export interface DmUnreadCount {
  readonly unreadConversations: number;
}

export interface DmReplyPreview {
  readonly messageId: string;
  readonly senderId?: string | null;
  readonly kind?: DmKind | null;
  readonly snippet?: string | null;
  readonly deleted: boolean;
}

export type DmSendInput = DmSend extends infer T
  ? T extends DmSend
    ? Omit<T, 'clientMsgId'>
    : never
  : never;

export interface RecordedVoiceNote {
  readonly blob: Blob;
  readonly contentType: string;
  readonly durationMs: number;
  readonly waveform: readonly number[];
}

export type DmActionResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: string; readonly retryClientMsgId?: string };
