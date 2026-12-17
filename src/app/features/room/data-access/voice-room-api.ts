import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import type { Observable } from 'rxjs';
import { API_BASE_URL } from '../../../core/http/api-base-url.token';
import type {
  AudiencePage,
  EngagementMode,
  EngagementUpdate,
  PollChoice,
  PollOpenOptions,
  BackendReaction,
  ChatStateDto,
  CommentTranslationDto,
  CorrectionStatus,
  NetworkMode,
  PostCommentPayload,
  RoomCommentDto,
  RoomSessionDto,
  RoomSnapshotDto,
  StoryConsent,
} from '../../../shared/models/voice-room.model';
import type { QueueJoinPayload } from '../models/live-room.model';

function queueJoinBody(payload?: QueueJoinPayload): Record<string, unknown> | undefined {
  if (!payload) return undefined;
  return {
    ...(payload.intent ? { intent: payload.intent.toUpperCase().replace('-', '_') } : {}),
    ...(payload.requestedMode ? { requestedMode: payload.requestedMode } : {}),
    shareIntent: payload.shareIntent ?? false,
  };
}

@Service()
export class VoiceRoomApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(API_BASE_URL)}/v1/voice-rooms`;

  private url(roomId: string, path: string): string {
    return `${this.base}/${encodeURIComponent(roomId)}/${path}`;
  }

  private mutate<T>(
    method: 'POST' | 'PUT' | 'DELETE',
    roomId: string,
    path: string,
    body?: unknown,
  ): Observable<T> {
    return this.http.request<T>(method, this.url(roomId, path), body !== undefined ? { body } : {});
  }

  getSnapshot(roomId: string): Observable<RoomSnapshotDto> {
    return this.http.get<RoomSnapshotDto>(this.url(roomId, 'participants/snapshot'));
  }

  getAudience(roomId: string, cursor: string | null): Observable<AudiencePage> {
    return this.http.get<AudiencePage>(this.url(roomId, 'participants/audience'), {
      ...(cursor ? { params: { cursor } } : {}),
    });
  }

  getChatState(roomId: string): Observable<ChatStateDto> {
    return this.http.get<ChatStateDto>(this.url(roomId, 'comments'));
  }

  join(roomId: string): Observable<RoomSessionDto> {
    return this.mutate('POST', roomId, 'participants/join');
  }

  keepalive(roomId: string): Observable<void> {
    return this.mutate('POST', roomId, 'keepalive');
  }

  roomInviteCandidates(roomId: string, recipientIds: readonly string[]): Observable<readonly string[]> {
    return this.http.post<readonly string[]>(this.url(roomId, 'invite-candidates'), { recipientIds });
  }

  inviteToRoom(roomId: string, targetUserId: string): Observable<void> {
    return this.mutate('POST', roomId, 'invites', { targetUserId });
  }

  /** A successful acknowledgement means an invitation exists; retries do not create another one. */
  inviteToChat(roomId: string, targetUserId: string, conversationId: string, clientMessageId: string): Observable<void> {
    return this.mutate('POST', roomId, 'chat-invites', { targetUserId, conversationId, clientMessageId });
  }

  leave(roomId: string, successorUserId?: string | null): Observable<void> {
    return this.mutate(
      'POST',
      roomId,
      'participants/leave',
      successorUserId ? { successorUserId } : undefined,
    );
  }

  kickParticipant(roomId: string, targetUserId: string): Observable<void> {
    return this.mutate('DELETE', roomId, `participants/${encodeURIComponent(targetUserId)}`);
  }

  claimStageSeat(roomId: string): Observable<RoomSessionDto> {
    return this.mutate('POST', roomId, 'stage/join');
  }

  leaveStageSeat(roomId: string): Observable<void> {
    return this.mutate('POST', roomId, 'stage/leave');
  }

  raiseHand(roomId: string, payload?: QueueJoinPayload): Observable<void> {
    return this.mutate('POST', roomId, 'stage/raise-hand', queueJoinBody(payload));
  }

  lowerHand(roomId: string): Observable<void> {
    return this.mutate('DELETE', roomId, 'stage/raise-hand');
  }

  dismissHandRaise(roomId: string, targetUserId: string): Observable<void> {
    return this.mutate('DELETE', roomId, `stage/raise-hand/${encodeURIComponent(targetUserId)}`);
  }

  promoteSpeaker(roomId: string, targetUserId: string): Observable<void> {
    return this.mutate('POST', roomId, `stage/promote/${encodeURIComponent(targetUserId)}`);
  }

  demoteSpeaker(roomId: string, targetUserId: string): Observable<void> {
    return this.mutate('POST', roomId, `stage/demote/${encodeURIComponent(targetUserId)}`);
  }

  grantModerator(roomId: string, targetUserId: string): Observable<void> {
    return this.mutate('POST', roomId, `moderators/${encodeURIComponent(targetUserId)}`);
  }

  revokeModerator(roomId: string, targetUserId: string): Observable<void> {
    return this.mutate('DELETE', roomId, `moderators/${encodeURIComponent(targetUserId)}`);
  }

  muteSpeaker(roomId: string, targetUserId: string): Observable<void> {
    return this.mutate('POST', roomId, `stage/mute/${encodeURIComponent(targetUserId)}`);
  }

  unmuteSpeaker(roomId: string, targetUserId: string): Observable<void> {
    return this.mutate('DELETE', roomId, `stage/mute/${encodeURIComponent(targetUserId)}`);
  }

  updateSelfMute(roomId: string, muted: boolean): Observable<void> {
    return this.mutate('PUT', roomId, 'stage/self-mute', { muted });
  }

  startActivity(
    roomId: string,
    payload: {
      readonly type: EngagementMode;
      readonly prompt?: string;
      readonly stem?: string;
      readonly speakerUserId?: string;
      readonly durationSeconds?: number;
      readonly statements?: readonly string[];
      readonly oddIndex?: number;
      readonly oddExplanation?: string;
      readonly options?: readonly string[];
      readonly answerIndex?: number;
      readonly explanation?: string;
      readonly answerText?: string;
      readonly flagAssetId?: string;
      readonly difficulty?: 'easy' | 'medium' | 'hard';
      readonly categoryLabel?: string;
      readonly packLabel?: string;
      readonly followUps?: readonly string[];
      readonly vocabHint?: string;
      readonly quizPackSelection?: {
        readonly packId: string;
        readonly questionIds: readonly string[];
      };
      readonly quizChain?: {
        readonly categoryLabel: string;
        readonly items: readonly {
          readonly prompt: string;
          readonly options: readonly string[];
          readonly answerIndex: number;
          readonly explanation?: string;
          readonly flagAssetId?: string;
        }[];
      };
      readonly wordChain?: {
        readonly categoryLabel: string;
        readonly items: readonly {
          readonly prompt: string;
          readonly answerText: string;
        }[];
      };
    },
  ): Observable<EngagementUpdate> {
    return this.mutate('POST', roomId, 'activity', payload);
  }

  advanceWordChain(roomId: string, activityId: string): Observable<EngagementUpdate> {
    return this.mutate('POST', roomId, 'activity/word-chain/next', { id: activityId });
  }

  submitStoryLine(
    roomId: string,
    text: string,
    id?: string,
    expectedTurn?: number,
  ): Observable<EngagementUpdate> {
    return this.mutate('POST', roomId, 'activity/story-line', {
      text,
      ...(id ? { id } : {}),
      ...(expectedTurn === undefined ? {} : { expectedTurn }),
    });
  }

  completeStory(roomId: string, id: string): Observable<EngagementUpdate> {
    return this.mutate('POST', roomId, 'activity/complete', { id });
  }

  submitStoryConsent(
    roomId: string,
    id: string,
    consent: StoryConsent,
  ): Observable<EngagementUpdate> {
    return this.mutate('POST', roomId, 'activity/story-consent', { id, consent });
  }

  submitWordGuess(roomId: string, guess: string, id?: string): Observable<EngagementUpdate> {
    return this.mutate('POST', roomId, 'activity/word-guess', { guess, ...(id ? { id } : {}) });
  }

  stopWordChain(roomId: string, activityId: string): Observable<EngagementUpdate> {
    return this.mutate('POST', roomId, 'activity/word-chain/stop', { id: activityId });
  }

  revealActivity(roomId: string, id: string): Observable<EngagementUpdate> {
    return this.mutate('POST', roomId, 'activity/reveal', { id });
  }

  revealWordHint(roomId: string, id: string): Observable<EngagementUpdate> {
    return this.mutate('POST', roomId, 'activity/word-hint', { id });
  }

  nextActivityTurn(
    roomId: string,
    id: string,
    speakerUserId?: string,
    expectedTurn?: number,
  ): Observable<EngagementUpdate> {
    return this.mutate('POST', roomId, 'activity/next-turn', {
      id,
      ...(speakerUserId ? { speakerUserId } : {}),
      ...(expectedTurn !== undefined ? { expectedTurn } : {}),
    });
  }

  submitStatements(
    roomId: string,
    payload: {
      readonly id: string;
      readonly statements: readonly string[];
      readonly oddIndex: number;
      readonly oddExplanation?: string;
    },
  ): Observable<EngagementUpdate> {
    return this.mutate('POST', roomId, 'activity/statements', payload);
  }

  guessActivity(roomId: string, id: string, choice: number): Observable<EngagementUpdate> {
    return this.mutate('POST', roomId, 'activity/guess', { id, choice });
  }

  clearActivity(roomId: string): Observable<void> {
    return this.mutate('DELETE', roomId, 'activity');
  }

  openPoll(
    roomId: string,
    question: string,
    optionA: string,
    optionB: string,
    options?: PollOpenOptions,
  ): Observable<EngagementUpdate> {
    return this.mutate('POST', roomId, 'activity/poll', { question, optionA, optionB, ...options });
  }

  votePoll(roomId: string, id: string, choice: PollChoice): Observable<EngagementUpdate> {
    return this.mutate('POST', roomId, 'activity/poll/vote', { id, choice });
  }

  closePoll(roomId: string, id: string): Observable<EngagementUpdate> {
    return this.mutate('DELETE', roomId, 'activity/poll', { id });
  }

  toggleMicroMic(roomId: string, enabled: boolean): Observable<void> {
    return this.mutate('POST', roomId, 'stage/micro-mic', { enabled });
  }

  joinMicroMic(roomId: string, payload?: QueueJoinPayload): Observable<void> {
    return this.mutate(
      'POST',
      roomId,
      'stage/micro-mic/join',
      queueJoinBody({
        ...payload,
        requestedMode: 'MICRO_MIC',
      }),
    );
  }

  promoteMicroMic(roomId: string, targetUserId: string): Observable<void> {
    return this.mutate('POST', roomId, `stage/promote/${encodeURIComponent(targetUserId)}`, {
      mode: 'MICRO_MIC',
    });
  }

  extendMicroMic(roomId: string, targetUserId: string): Observable<void> {
    return this.mutate(
      'POST',
      roomId,
      `stage/micro-mic/extend/${encodeURIComponent(targetUserId)}`,
    );
  }

  inviteToMic(roomId: string, targetUserId: string, note?: string): Observable<void> {
    return this.mutate('POST', roomId, `stage/invite/${encodeURIComponent(targetUserId)}`, {
      note,
    });
  }

  respondToMicInvite(roomId: string, id: string, accept: boolean): Observable<void> {
    return this.mutate('POST', roomId, 'stage/invite/respond', { id, accept });
  }

  updateNetworkMode(
    roomId: string,
    mode: NetworkMode,
    secondaryTrackSidsToDrop: readonly string[],
    primaryTrackSidsToKeep: readonly string[],
  ): Observable<void> {
    return this.mutate('POST', roomId, 'stage/network-mode', {
      mode,
      secondaryTrackSidsToDrop,
      primaryTrackSidsToKeep,
    });
  }

  postComment(roomId: string, payload: PostCommentPayload): Observable<RoomCommentDto> {
    return this.mutate('POST', roomId, 'comments', payload);
  }

  deleteComment(roomId: string, commentId: string): Observable<void> {
    return this.mutate('DELETE', roomId, `comments/${encodeURIComponent(commentId)}`);
  }

  reactToComment(roomId: string, commentId: string, reaction: BackendReaction): Observable<void> {
    return this.mutate('PUT', roomId, `comments/${encodeURIComponent(commentId)}/reaction`, {
      reaction,
    });
  }

  removeCommentReaction(roomId: string, commentId: string): Observable<void> {
    return this.mutate('DELETE', roomId, `comments/${encodeURIComponent(commentId)}/reaction`);
  }

  muteChatUser(roomId: string, targetUserId: string): Observable<void> {
    return this.mutate('POST', roomId, `comments/mute/${encodeURIComponent(targetUserId)}`);
  }

  unmuteChatUser(roomId: string, targetUserId: string): Observable<void> {
    return this.mutate('DELETE', roomId, `comments/mute/${encodeURIComponent(targetUserId)}`);
  }

  pinTopic(roomId: string, text: string): Observable<void> {
    return this.mutate('PUT', roomId, 'comments/topic', { text });
  }

  clearTopic(roomId: string): Observable<void> {
    return this.mutate('DELETE', roomId, 'comments/topic');
  }

  pinComment(roomId: string, commentId: string): Observable<void> {
    return this.mutate('PUT', roomId, `comments/${encodeURIComponent(commentId)}/pin`, {});
  }

  unpinComment(roomId: string, commentId: string): Observable<void> {
    return this.mutate('DELETE', roomId, `comments/${encodeURIComponent(commentId)}/pin`);
  }

  /** The corrected person's answer to a suggestion; the server refuses anyone else. */
  resolveCorrection(
    roomId: string,
    commentId: string,
    status: Exclude<CorrectionStatus, 'PENDING'>,
  ): Observable<void> {
    return this.mutate(
      'PUT',
      roomId,
      `comments/${encodeURIComponent(commentId)}/correction-resolution`,
      { status },
    );
  }

  /** This comment in the caller's language; status UNAVAILABLE while no provider is configured. */
  translateComment(
    roomId: string,
    commentId: string,
    targetLanguage: string,
  ): Observable<CommentTranslationDto> {
    return this.mutate('POST', roomId, `comments/${encodeURIComponent(commentId)}/translation`, {
      targetLanguage,
    });
  }

  transferHost(roomId: string, toUserId: string): Observable<void> {
    return this.mutate('POST', roomId, 'transfer-host', { toUserId });
  }

  sendReaction(roomId: string, reaction: BackendReaction): Observable<void> {
    return this.mutate('POST', roomId, 'reactions', { reaction });
  }

  inviteToStage(roomId: string, targetUserId: string): Observable<void> {
    return this.mutate('POST', roomId, `stage/invite/${encodeURIComponent(targetUserId)}`);
  }

  cancelStageInvite(roomId: string, targetUserId: string): Observable<void> {
    return this.mutate('DELETE', roomId, `stage/invite/${encodeURIComponent(targetUserId)}`);
  }

  acceptStageInvite(roomId: string): Observable<RoomSessionDto> {
    return this.mutate('POST', roomId, 'stage/invite/accept');
  }

  declineStageInvite(roomId: string): Observable<void> {
    return this.mutate('POST', roomId, 'stage/invite/decline');
  }
}
