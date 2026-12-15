import type {
  BackendReaction,
  ReactionPresentation,
} from '../../../shared/models/voice-room.model';
import type { StageRequestState } from './stage-request.model';

export type {
  HostProfileDialogData,
  ProfilePreviewTarget,
} from '../../../shared/models/profile-preview.model';

export interface ReactionBurst {
  readonly id: number;
  readonly code: BackendReaction;
  readonly emoji: string;
}

export interface ActionFeedback {
  readonly ok: boolean;
  readonly message?: string;
  readonly code?: string;
}

export interface StageReaction {
  readonly id: number;
  readonly userId: string;
  readonly emoji: string;
  readonly reactorName: string;
  readonly count: number;
  readonly lane: number;
}

export type RoomConnectionState =
  | { readonly status: 'idle' }
  | { readonly status: 'joining'; readonly roomId: string }
  | { readonly status: 'connected'; readonly roomId: string }
  | {
      readonly status: 'ended';
      readonly message: string;
      readonly unavailableRoomId?: string;
    }
  | {
      readonly status: 'kicked';
      readonly message: string;
      readonly unavailableRoomId?: string;
    }
  | {
      readonly status: 'error';
      readonly message: string;
      readonly unavailableRoomId?: string;
    };

export type ListenerMenuAction =
  | 'invite'
  | 'invite-mic'
  | 'promote-micro-mic'
  | 'cancel-invite'
  | 'approve'
  | 'dismiss-hand'
  | 'profile'
  | 'mute-chat'
  | 'transfer-host'
  | 'remove';

export type SpeakerMenuAction =
  | 'profile'
  | 'mute'
  | 'unmute'
  | 'mute-chat'
  | 'audience'
  | 'leave-stage'
  | 'extend-micro-mic'
  | 'remove'
  | 'transfer-host';

export type CommentMenuAction =
  | 'reply'
  | 'pin'
  | 'copy'
  | 'save-note'
  | 'save-word'
  | 'translate'
  | 'correct'
  | 'accept-correction'
  | 'dismiss-correction'
  | 'invite-mic'
  | 'mute'
  | 'delete';

export type MicroMicIntent = 'question' | 'pronunciation' | 'one-liner';

/** Payload sent when joining the queue / Micro-Mic. Intent is shared only on opt-in. */
export interface QueueJoinPayload {
  readonly intent?: MicroMicIntent | null;
  readonly requestedMode?: 'STANDARD' | 'MICRO_MIC';
  readonly shareIntent?: boolean;
}

export interface SessionCorrectionNote {
  readonly id: string;
  readonly author: string;
  readonly original: string;
  readonly corrected: string;
  readonly tip?: string;
  readonly savedManually?: boolean;
}

export interface SessionPersonalNote {
  readonly id: string;
  readonly text: string;
  readonly createdAtMs: number;
}

export interface SessionPollHighlight {
  readonly id: string;
  readonly question: string;
  readonly optionA: string;
  readonly optionB: string;
  readonly countA: number;
  readonly countB: number;
  readonly closed: boolean;
  readonly myVote?: 'A' | 'B' | null;
}

export interface SessionGameHighlight {
  readonly id: string;
  readonly type: 'HOT_SEAT' | 'TWO_TRUTHS' | 'FINISH_SENTENCE' | 'QUIZ_ROUND' | 'WORD_CHALLENGE';
  readonly prompt: string;
  readonly answer?: string;
  readonly explanation?: string;
}

export interface SessionStoryLine {
  readonly id: string;
  readonly author: string;
  readonly text: string;
  /** Activity-captured lines only; absent for legacy chat "story:" lines. */
  readonly authorId?: string;
  readonly activityId?: string;
  readonly createdAt?: number;
  readonly isStarter?: boolean;
  /** Absent = EXCLUDE from any shared/export copy (personal recap still shows it). */
  readonly consent?: 'INCLUDE_NAME' | 'ANONYMOUS' | 'EXCLUDE';
}

export interface RoomSessionRecap {
  readonly roomId: string;
  readonly roomTitle: string;
  readonly practiseLang: string;
  readonly startedAtMs: number;
  readonly durationSeconds: number;
  readonly correctionsReceived: readonly SessionCorrectionNote[];
  readonly personalNotes: readonly SessionPersonalNote[];
  readonly pollHighlights: readonly SessionPollHighlight[];
  readonly gameHighlights: readonly SessionGameHighlight[];
  readonly storyLines: readonly SessionStoryLine[];
  readonly pollsVoted: number;
  readonly activitiesPlayed: number;
  readonly reactionsSent: number;
  readonly storyLinesAdded: number;
}

export interface CommentActionEvent {
  readonly action: CommentMenuAction;
  readonly message: DiscussionMessage;
}

export interface ConfirmActionDialogData {
  readonly title: string;
  readonly message: string;
  readonly confirmLabel: string;
  readonly danger?: boolean;
}

export interface ToolbarPendingRequest {
  readonly id: string;
  readonly name: string;
  readonly initial: string;
  readonly avatarUrl?: string | null;
  readonly chipClass: string;
  readonly position: number;
  readonly stageRequest: StageRequestState;
}

export type RoomSpeakerRole = 'host' | 'speaker';

export type MuteReason = 'host' | 'self' | 'turn';

export interface RoomSpeaker {
  avatarUrl?: string | null;
  id: string;
  name: string;
  initial: string;
  chipClass: string;
  role: RoomSpeakerRole;
  isYou?: boolean;
  muted: boolean;
  muteReason?: MuteReason;
  speaking: boolean;
  reconnecting?: boolean;
  seatMode?: 'STANDARD' | 'MICRO_MIC';
  softExpiresAt?: number | null;
}

export interface RoomListener {
  avatarUrl?: string | null;
  id: string;
  name: string;
  initial: string;
  chipClass: string;
  reconnecting?: boolean;
  readonly stageRequest: StageRequestState;
}

export interface MessageReaction extends ReactionPresentation {
  count: number;
  active: boolean;
}

export interface CorrectionDiffPart {
  readonly text: string;
  readonly changed: boolean;
}

export interface MessageCorrection {
  readonly originalParts: readonly CorrectionDiffPart[];
  readonly correctedParts: readonly CorrectionDiffPart[];
  readonly tip?: string;
  readonly status: 'PENDING' | 'ACCEPTED' | 'DISMISSED';
  /** True only for the author of the corrected message while the suggestion is still pending. */
  readonly canResolve: boolean;
}

/** A private, per-reader translation of one message; never shared with the room. */
export interface MessageTranslation {
  readonly status: 'loading' | 'translated' | 'unavailable' | 'error';
  readonly text?: string;
  readonly targetLanguage: string;
}

export interface CommentMention {
  readonly userId: string;
  readonly offset: number;
  readonly length: number;
  readonly displayText: string;
}

export type CommentTextSegment =
  | { readonly kind: 'text'; readonly text: string }
  | {
      readonly kind: 'mention';
      readonly text: string;
      readonly mention: CommentMention;
    };

export interface RoomMentionCandidate {
  readonly userId: string;
  readonly displayName: string;
  readonly username: string;
  readonly handle: string;
  readonly avatarUrl: string | null;
  readonly avatarText: string;
  readonly avatarClass: string;
  readonly roleLabel: string;
}

export type RoomSystemMessageKind = 'hint' | 'result' | 'explanation';

export interface DiscussionMessage {
  id: string;
  authorId?: string;
  author: string;
  avatarUrl?: string | null;
  avatarText: string;
  avatarClass: string;
  isHost?: boolean;
  isYou?: boolean;
  isSystem?: boolean;
  systemKind?: RoomSystemMessageKind;
  isThreadReply?: boolean;
  replyToId?: string | null;
  threadRootId?: string | null;
  replyToAuthorId?: string | null;
  replyToAuthorName?: string | null;
  isDirectedToYou?: boolean;
  directedToYouReason?: 'reply' | 'mention' | null;
  correctionSourceText?: string;
  mentions?: readonly CommentMention[];
  timeLabel: string;
  createdAtMs?: number;
  text: string;
  gifUrl?: string;
  gifWidth?: number;
  gifHeight?: number;
  correction?: MessageCorrection;
  reactions: readonly MessageReaction[];
}

export interface DiscussionThreadGroup {
  readonly root: DiscussionMessage;
  readonly replies: readonly DiscussionMessage[];
  readonly replyCount: number;
  readonly isExpanded: boolean;
  readonly hasUnreadReplyToYou: boolean;
  readonly unreadReplyToYouCount: number;
}

export interface RoomChatNotification {
  readonly id: string;
  readonly kind: 'reply' | 'mention' | 'reaction';
  readonly commentId: string;
  readonly threadRootId: string | null;
  readonly actorName: string;
  readonly summary: string;
}

export interface StageInviteNotification {
  readonly id: string;
  readonly kind: 'declined' | 'cancelled' | 'expired' | 'settled';
  readonly message: string;
}
