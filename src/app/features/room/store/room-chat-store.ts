import { computed, DestroyRef, inject, Service, signal } from '@angular/core';
import { IdentityStore } from '../../../core/auth/identity';
import { errorMessage } from '../../../core/http/http-error.interceptor';
import {
  emojiForReaction,
  isBackendReaction,
  labelForReaction,
  type BackendReaction,
  type ChatRealtimeEvent,
  type ChatStateDto,
  type CommentMentionDto,
  type CommentReactionTallyDto,
  type RoomCommentDto,
} from '../../../shared/models/voice-room.model';
import { avatarChipClassFor } from '../../../shared/utils/avatar-chip.utils';
import { sanitizeUserText } from '../../../shared/utils/form-validators';
import { VoiceRoomApi } from '../data-access/voice-room-api';
import type {
  ActionFeedback,
  CommentMention,
  DiscussionMessage,
  MessageReaction,
  RoomChatNotification,
  RoomMentionCandidate,
} from '../models/live-room.model';
import { commentMentionsUser, formatMentionHandle } from '../utils/comment-mention.utils';
import { applyReactionDelta, normalizeReactionTally } from '../utils/comment-reaction.utils';
import { resolveRootParentId } from '../utils/comment-thread.utils';
import { computeCorrectionDiff } from '../utils/correction-diff.utils';
import { RoomStageStore } from './room-stage-store';

const REACTION_NOTIFICATION_BATCH_MS = 2500;
const REACTION_NOTIFICATION_COOLDOWN_MS = 4500;

const LOCAL_SELF_REACTION_KEY = '__self__';

interface PendingCommentReaction {
  confirmed: BackendReaction | null;
  desired: BackendReaction | null;
  inFlight: boolean;
  inFlightTarget: BackendReaction | null;
  readonly callbacks: ((res: ActionFeedback) => void)[];
}

interface ReactionEventWatermark {
  readonly timestamp: number;
  readonly reaction: BackendReaction | null;
  readonly previous: BackendReaction | null;
}

const EMPTY_REACTIONS: readonly MessageReaction[] = [];

function formatTimeLabel(isoDate: string): string {
  const date = new Date(isoDate);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

@Service()
export class RoomChatStore {
  private readonly voiceRoomApi = inject(VoiceRoomApi);
  private readonly stageStore = inject(RoomStageStore);
  private readonly identity = inject(IdentityStore);
  private readonly destroyRef = inject(DestroyRef);

  private chatRevision = 0;
  private notificationSeq = 0;
  private readonly pendingCommentReactions = new Map<string, PendingCommentReaction>();
  private readonly userReactionsByComment = new Map<string, Map<string, BackendReaction | null>>();
  private readonly lastReactionEventByCommentUser = new Map<string, ReactionEventWatermark>();
  private readonly pendingDeleteCommentIds = new Set<string>();
  private readonly pendingMuteUserIds = new Set<string>();
  private readonly localCommentMentions = new Map<string, readonly CommentMentionDto[]>();
  private readonly emittedCommentNotificationIds = new Set<string>();
  private readonly reactionListCache = new Map<
    string,
    { readonly tally: CommentReactionTallyDto; readonly list: readonly MessageReaction[] }
  >();

  private reactionBatchTimer: ReturnType<typeof setTimeout> | null = null;
  private lastReactionNotificationAt = 0;
  private readonly reactionBatchActors = new Map<string, string>();
  private reactionBatchCount = 0;
  private reactionBatchEmoji = '';
  private reactionBatchCommentId = '';
  private reactionBatchThreadRootId: string | null = null;

  private readonly loadingState = signal(false);
  private readonly rawCommentsState = signal<readonly RoomCommentDto[]>([]);
  private readonly commentReactionsState = signal<ReadonlyMap<string, CommentReactionTallyDto>>(
    new Map(),
  );
  private readonly pinnedTopicState = signal<string | null>(null);
  private readonly pinnedCommentIds = signal<readonly string[]>([]);
  private readonly chatMutedUsersState = signal<ReadonlySet<string>>(new Set());
  private readonly isChatMutedState = signal(false);
  private readonly chatErrorState = signal(false);
  private readonly latestNotificationState = signal<RoomChatNotification | null>(null);

  readonly loading = this.loadingState.asReadonly();
  readonly rawComments = this.rawCommentsState.asReadonly();
  readonly commentReactions = this.commentReactionsState.asReadonly();
  readonly pinnedTopic = this.pinnedTopicState.asReadonly();
  readonly pinnedCommentId = computed(() => this.pinnedCommentIds()[0] ?? null);
  readonly chatMutedUsers = this.chatMutedUsersState.asReadonly();
  readonly isChatMuted = this.isChatMutedState.asReadonly();
  readonly chatError = this.chatErrorState.asReadonly();
  readonly latestNotification = this.latestNotificationState.asReadonly();

  private readonly reply = signal<{
    author: string;
    commentId: string | null;
    original: string | null;
  } | null>(null);
  readonly replyTarget = computed(() => this.reply()?.author ?? null);
  readonly replyTargetCommentId = computed(() => this.reply()?.commentId ?? null);
  readonly correcting = computed(() => this.reply()?.original != null);
  readonly correctingCommentId = computed(() =>
    this.reply()?.original != null ? (this.reply()?.commentId ?? null) : null,
  );

  readonly roomParticipants = computed<readonly RoomMentionCandidate[]>(() => {
    const directory = this.identity.userDirectory();
    const myProfile = this.identity.me();
    const myId = this.stageStore.currentUserId();
    const seen = new Set<string>();
    const list: RoomMentionCandidate[] = [];

    const addCandidate = (
      userId: string,
      fallbackName: string,
      roleLabel: string,
      avatarUrlOverride?: string | null,
    ): void => {
      if (!userId || seen.has(userId)) return;
      seen.add(userId);
      const summary = directory.get(userId);
      const isSelf = Boolean(myId && userId === myId);
      const displayName =
        summary?.displayName?.trim() ||
        (isSelf ? myProfile?.displayName?.trim() : undefined) ||
        fallbackName;
      const username =
        summary?.username?.trim() || (isSelf ? myProfile?.username?.trim() : undefined) || '';
      const handle = formatMentionHandle(username, displayName);
      const avatarUrl =
        summary?.avatarUrl ??
        avatarUrlOverride ??
        (isSelf ? (myProfile?.avatarUrl ?? null) : null);

      list.push({
        userId,
        displayName,
        username,
        handle,
        avatarUrl,
        avatarText: (displayName.trim()[0] ?? 'U').toUpperCase(),
        avatarClass: avatarChipClassFor(userId),
        roleLabel,
      });
    };

    for (const speaker of this.stageStore.speakers()) {
      addCandidate(
        speaker.id,
        speaker.name,
        speaker.role === 'host' ? 'Host' : 'Speaker',
        speaker.avatarUrl ?? null,
      );
    }
    for (const listener of this.stageStore.listeners()) {
      addCandidate(listener.id, listener.name, 'Listener', listener.avatarUrl ?? null);
    }
    for (const comment of this.rawComments()) {
      addCandidate(comment.authorId, 'Participant', 'Participant');
    }
    if (myId && !seen.has(myId)) {
      addCandidate(myId, myProfile?.displayName ?? 'You', 'You', myProfile?.avatarUrl ?? null);
    }

    return list;
  });

  readonly mentionCandidates = computed<readonly RoomMentionCandidate[]>(() => {
    const myId = this.stageStore.currentUserId();
    return this.roomParticipants().filter((p) => p.userId !== myId);
  });

  readonly messages = computed<readonly DiscussionMessage[]>(() => {
    const myId = this.stageStore.currentUserId();
    const hostId = this.stageStore.room()?.hostId ?? '';
    const reactionsMap = this.commentReactions();
    const raw = this.rawComments();
    const commentById = new Map<string, RoomCommentDto>(raw.map((c) => [c.id, c]));
    const myHandles = this.currentUserHandles();

    return raw.map((comment) => {
      const name = this.stageStore.resolveDisplayName(comment.authorId, 'Speaker');
      const tally = reactionsMap.get(comment.id);
      const reactions = this.resolveReactions(comment.id, tally);
      const isCorrection = comment.type === 'CORRECTION' && Boolean(comment.correctedContent);
      const diff = isCorrection
        ? computeCorrectionDiff(comment.content, comment.correctedContent!)
        : null;
      const text =
        comment.type === 'GIF'
          ? ''
          : isCorrection
            ? `${comment.content} → ${comment.correctedContent}`
            : comment.content;

      const replyToId = comment.replyTo ?? null;
      const threadRootId = resolveRootParentId(comment, commentById);
      const parentComment = replyToId ? commentById.get(replyToId) : undefined;
      const replyToAuthorId = parentComment?.authorId ?? null;
      const replyToAuthorName = replyToAuthorId
        ? this.stageStore.resolveDisplayName(replyToAuthorId, 'Speaker')
        : null;

      const rawMentions = comment.mentions ?? this.localCommentMentions.get(comment.id);
      const mentions = this.normalizeMentionsForText(comment.content, rawMentions);
      const isYou = comment.authorId === myId;
      const mentionsMe =
        Boolean(myId) &&
        !isYou &&
        comment.type !== 'GIF' &&
        commentMentionsUser(comment.content, rawMentions, myId, myHandles);
      const repliedToMe = Boolean(myId && !isYou && replyToAuthorId === myId);
      const isDirectedToYou = mentionsMe || repliedToMe;
      const directedToYouReason: 'mention' | 'reply' | null = mentionsMe
        ? 'mention'
        : repliedToMe
          ? 'reply'
          : null;

      return {
        id: comment.id,
        authorId: comment.authorId,
        author: name,
        avatarUrl: this.stageStore.resolveAvatarUrl(comment.authorId),
        avatarText: (name.trim()[0] ?? 'S').toUpperCase(),
        avatarClass: avatarChipClassFor(comment.authorId),
        isHost: comment.authorId === hostId,
        isYou,
        isThreadReply: Boolean(comment.replyTo),
        replyToId,
        threadRootId,
        replyToAuthorId,
        replyToAuthorName,
        isDirectedToYou,
        directedToYouReason,
        ...(mentions.length > 0 ? { mentions } : {}),
        timeLabel: formatTimeLabel(comment.createdAt),
        text,
        ...(comment.type === 'GIF' ? { gifUrl: comment.content } : {}),
        ...(diff
          ? {
              correction: {
                ...diff,
                ...(comment.tip ? { tip: comment.tip } : {}),
              },
            }
          : {}),
        reactions,
      };
    });
  });

  readonly pinnedMessage = computed<DiscussionMessage | null>(() => {
    const id = this.pinnedCommentId();
    const message = id ? (this.messages().find((m) => m.id === id) ?? null) : null;
    return message && !message.gifUrl ? message : null;
  });

  readonly commentCountLabel = computed(() => {
    const count = this.messages().length;
    return count === 1 ? '1 message' : `${count} messages`;
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.clearReactionNotificationBatch());
  }

  revision(): number {
    return this.chatRevision;
  }

  setChatMuted(muted: boolean): void {
    this.isChatMutedState.set(muted);
  }

  setChatError(hasError: boolean): void {
    this.chatErrorState.set(hasError);
  }

  applyChatState(chatState: ChatStateDto): void {
    this.rawCommentsState.set(chatState.comments);
    this.pinnedTopicState.set(chatState.topic);
    this.pinnedCommentIds.set(
      chatState.comments
        .flatMap(({ id, pinnedAt }) => (pinnedAt ? [{ id, at: Date.parse(pinnedAt) }] : []))
        .sort((a, b) => b.at - a.at)
        .map(({ id }) => id),
    );
    this.isChatMutedState.set(chatState.muted);
    this.chatMutedUsersState.set(new Set(chatState.mutedUsers));
    const myId = this.stageStore.currentUserId();
    const selfKey = this.selfReactionUserKey();
    const nextReactions = new Map<string, CommentReactionTallyDto>();
    const nextUserMap = new Map<string, Map<string, BackendReaction | null>>();

    for (const entry of chatState.reactions) {
      const normalized = normalizeReactionTally({
        counts: entry.counts,
        mine: entry.mine ?? null,
      });
      nextReactions.set(entry.commentId, normalized);
      const userMap = new Map<string, BackendReaction | null>();
      userMap.set(selfKey, normalized.mine);
      if (myId && myId !== selfKey) {
        userMap.set(myId, normalized.mine);
      }
      nextUserMap.set(entry.commentId, userMap);
    }

    for (const [commentId, pending] of this.pendingCommentReactions) {
      const base = nextReactions.get(commentId) ?? { counts: {}, mine: null };
      pending.confirmed = base.mine;
      if (pending.desired !== base.mine) {
        nextReactions.set(commentId, {
          counts: applyReactionDelta(base.counts, base.mine, pending.desired),
          mine: pending.desired,
        });
      }
      const userMap = nextUserMap.get(commentId) ?? new Map<string, BackendReaction | null>();
      userMap.set(selfKey, pending.desired);
      if (myId && myId !== selfKey) {
        userMap.set(myId, pending.desired);
      }
      nextUserMap.set(commentId, userMap);
    }

    this.userReactionsByComment.clear();
    for (const [commentId, userMap] of nextUserMap) {
      this.userReactionsByComment.set(commentId, userMap);
    }
    this.reactionListCache.clear();
    this.commentReactionsState.set(nextReactions);
    this.chatErrorState.set(false);
    const idsToResolve = new Set<string>();
    for (const c of chatState.comments) {
      idsToResolve.add(c.authorId);
      for (const m of c.mentions ?? []) {
        if (m.userId) idsToResolve.add(m.userId);
      }
    }
    this.stageStore.resolveMissingUsers([...idsToResolve]);
  }

  reloadMessages(onDone?: (ok: boolean) => void): void {
    const id = this.stageStore.roomId();
    if (!id) {
      onDone?.(false);
      return;
    }
    const generation = this.stageStore.generation();
    this.chatErrorState.set(false);
    this.loadingState.set(true);

    const fetchAttempt = (attempt: number): void => {
      const revisionBefore = this.chatRevision;
      this.voiceRoomApi.getChatState(id).subscribe({
        next: (chatState) => {
          if (generation !== this.stageStore.generation()) {
            onDone?.(false);
            return;
          }
          if (revisionBefore === this.chatRevision) {
            this.loadingState.set(false);
            this.applyChatState(chatState);
            onDone?.(true);
            return;
          }
          if (attempt + 1 < 2) {
            fetchAttempt(attempt + 1);
            return;
          }
          this.loadingState.set(false);
          this.chatErrorState.set(true);
          onDone?.(false);
        },
        error: () => {
          if (generation === this.stageStore.generation()) {
            this.loadingState.set(false);
            this.chatErrorState.set(true);
          }
          onDone?.(false);
        },
      });
    };

    fetchAttempt(0);
  }

  sendMessage(
    content: string,
    onDone?: (res: ActionFeedback) => void,
    tip?: string,
    mentions?: readonly CommentMentionDto[],
  ): void {
    const id = this.stageStore.roomId();
    if (!id) {
      onDone?.({ ok: false, message: 'No active room.' });
      return;
    }
    const trimmed = content.trim();
    if (!trimmed) {
      onDone?.({ ok: false, message: 'Write something first.' });
      return;
    }

    const reply = this.reply();
    const generation = this.stageStore.generation();
    const original = reply?.original ?? null;
    const cleanedTip = tip ? sanitizeUserText(tip) : '';
    const replyToId = reply?.commentId
      ? this.flattenReplyParentId(reply.commentId)
      : null;
    const cleanedMentions =
      original === null && mentions && mentions.length > 0 ? mentions : undefined;

    this.voiceRoomApi
      .postComment(id, {
        type: original === null ? 'TEXT' : 'CORRECTION',
        content: original ?? trimmed,
        ...(original !== null ? { correctedContent: trimmed } : {}),
        ...(original !== null && cleanedTip ? { tip: cleanedTip } : {}),
        ...(cleanedMentions ? { mentions: cleanedMentions } : {}),
        replyTo: replyToId,
      })
      .subscribe({
        next: (comment) => {
          if (generation === this.stageStore.generation()) {
            if (cleanedMentions && !comment.mentions?.length) {
              this.localCommentMentions.set(comment.id, cleanedMentions);
            }
            this.appendCommentIfNew(comment);
            if (this.reply() === reply) this.setReplyTarget(null);
          }
          onDone?.({ ok: true });
        },
        error: (err: unknown) => {
          onDone?.({ ok: false, message: errorMessage(err, 'Could not send message.') });
        },
      });
  }

  sendGif(gifUrl: string, onDone?: (res: ActionFeedback) => void): void {
    const id = this.stageStore.roomId();
    if (!id) {
      onDone?.({ ok: false, message: 'No active room.' });
      return;
    }
    const reply = this.reply();
    const generation = this.stageStore.generation();
    const replyToId = reply?.commentId
      ? this.flattenReplyParentId(reply.commentId)
      : null;
    this.voiceRoomApi
      .postComment(id, {
        type: 'GIF',
        content: gifUrl,
        replyTo: replyToId,
      })
      .subscribe({
        next: (comment) => {
          if (generation === this.stageStore.generation()) {
            this.appendCommentIfNew(comment);
            if (this.reply() === reply) this.setReplyTarget(null);
          }
          onDone?.({ ok: true });
        },
        error: (err: unknown) => {
          onDone?.({ ok: false, message: errorMessage(err, 'Could not send GIF.') });
        },
      });
  }

  deleteMessage(commentId: string, onDone?: (res: ActionFeedback) => void): void {
    if (this.pendingDeleteCommentIds.has(commentId)) return;
    this.pendingDeleteCommentIds.add(commentId);
    const generation = this.stageStore.generation();
    this.stageStore.runRoomCommand(
      (id) => this.voiceRoomApi.deleteComment(id, commentId),
      'Could not delete message.',
      () => {
        if (generation === this.stageStore.generation()) {
          this.applyChatRealtimeEvent({ type: 'COMMENT_DELETED', commentId });
        }
      },
      (res) => {
        this.pendingDeleteCommentIds.delete(commentId);
        onDone?.(res);
      },
    );
  }

  toggleReaction(
    commentId: string,
    reaction: BackendReaction,
    onDone?: (res: ActionFeedback) => void,
  ): void {
    const roomId = this.stageStore.roomId();
    if (!roomId) {
      onDone?.({ ok: false, message: 'No active room.' });
      return;
    }

    const existing = this.commentReactionsState().get(commentId);
    const currentMine = existing?.mine ?? null;
    const nextDesired: BackendReaction | null = currentMine === reaction ? null : reaction;

    let pending = this.pendingCommentReactions.get(commentId);
    if (!pending) {
      pending = {
        confirmed: currentMine,
        desired: nextDesired,
        inFlight: false,
        inFlightTarget: null,
        callbacks: [],
      };
      this.pendingCommentReactions.set(commentId, pending);
    } else {
      pending.desired = nextDesired;
    }
    if (onDone) {
      pending.callbacks.push(onDone);
    }

    this.applySelfReactionTransition(commentId, currentMine, nextDesired);
    this.flushPendingReaction(commentId);
  }

  pinMessage(commentId: string | null, onDone?: (res: ActionFeedback) => void): void {
    const generation = this.stageStore.generation();
    if (commentId) {
      const target = this.rawComments().find((c) => c.id === commentId);
      if (target?.type === 'GIF') {
        onDone?.({ ok: false, message: 'GIFs cannot be pinned to the stage.' });
        return;
      }
      this.stageStore.runRoomCommand(
        (id) => this.voiceRoomApi.pinComment(id, commentId),
        'Could not update pinned comment.',
        () => {
          if (generation === this.stageStore.generation()) {
            this.chatRevision++;
            this.updatePin(commentId, true);
          }
        },
        onDone,
      );
      return;
    }
    const pinned = this.pinnedCommentId();
    if (!pinned) {
      onDone?.({ ok: true });
      return;
    }
    this.stageStore.runRoomCommand(
      (id) => this.voiceRoomApi.unpinComment(id, pinned),
      'Could not update pinned comment.',
      () => {
        if (generation === this.stageStore.generation()) {
          this.chatRevision++;
          this.updatePin(pinned, false);
        }
      },
      onDone,
    );
  }

  setChatTopic(text: string, onDone?: (res: ActionFeedback) => void): void {
    const topic = sanitizeUserText(text);
    const previousTopic = this.pinnedTopic();
    const generation = this.stageStore.generation();
    this.stageStore.runRoomCommand(
      (id) => (topic ? this.voiceRoomApi.pinTopic(id, topic) : this.voiceRoomApi.clearTopic(id)),
      'Could not update chat topic.',
      () => {
        if (generation === this.stageStore.generation() && previousTopic === this.pinnedTopic()) {
          this.applyChatRealtimeEvent({ type: 'TOPIC_CHANGED', topic: topic || null });
        }
      },
      onDone,
    );
  }

  muteChatUser(targetUserId: string, onDone?: (res: ActionFeedback) => void): void {
    if (this.pendingMuteUserIds.has(targetUserId)) return;
    this.pendingMuteUserIds.add(targetUserId);
    const wasMuted = this.chatMutedUsers().has(targetUserId);
    const generation = this.stageStore.generation();
    this.stageStore.runRoomCommand(
      (id) =>
        wasMuted
          ? this.voiceRoomApi.unmuteChatUser(id, targetUserId)
          : this.voiceRoomApi.muteChatUser(id, targetUserId),
      wasMuted ? 'Could not unmute user in chat.' : 'Could not mute user in chat.',
      () => {
        if (generation === this.stageStore.generation()) {
          this.applyChatRealtimeEvent({
            type: wasMuted ? 'CHAT_UNMUTED' : 'CHAT_MUTED',
            targetUserId,
          });
        }
      },
      (res) => {
        this.pendingMuteUserIds.delete(targetUserId);
        onDone?.(res);
      },
    );
  }

  setReplyTarget(
    author: string | null,
    commentId: string | null = null,
    original: string | null = null,
  ): void {
    this.reply.set(author ? { author, commentId, original } : null);
  }

  applyChatRealtimeEvent(event: ChatRealtimeEvent): void {
    this.chatRevision++;
    switch (event.type) {
      case 'COMMENT_POSTED':
        if (event.comment) {
          const isNew = this.appendCommentIfNew(event.comment);
          const ids = [
            event.comment.authorId,
            ...(event.comment.mentions?.map((m) => m.userId) ?? []),
          ];
          this.stageStore.resolveMissingUsers(ids);
          if (isNew) {
            this.maybeNotifyPostedComment(event.comment);
          }
        }
        return;
      case 'COMMENT_DELETED': {
        const commentId = event.commentId;
        if (!commentId) return;
        this.rawCommentsState.update((list): readonly RoomCommentDto[] =>
          list.filter((c) => c.id !== commentId),
        );
        this.localCommentMentions.delete(commentId);
        this.clearCommentReactionTracking(commentId);
        this.commentReactionsState.update((prev): ReadonlyMap<string, CommentReactionTallyDto> => {
          if (!prev.has(commentId)) return prev;
          const next = new Map(prev);
          next.delete(commentId);
          return next;
        });
        this.updatePin(commentId, false);
        return;
      }
      case 'COMMENT_REACTED': {
        const activeRoomId = this.stageStore.roomId();
        if (event.roomId && activeRoomId && event.roomId !== activeRoomId) return;
        const commentId = event.commentId;
        const userId = event.targetUserId;
        if (!commentId || !userId) return;

        const reaction = isBackendReaction(event.reaction) ? event.reaction : null;
        const eventPrevious = isBackendReaction(event.previous) ? event.previous : null;
        const eventTs = event.timestamp ? Date.parse(event.timestamp) : NaN;
        const eventKey = `${commentId}:${userId}`;

        if (Number.isFinite(eventTs)) {
          const last = this.lastReactionEventByCommentUser.get(eventKey);
          if (last) {
            if (eventTs < last.timestamp) return;
            if (
              eventTs === last.timestamp &&
              last.reaction === reaction &&
              last.previous === eventPrevious
            ) {
              return;
            }
          }
          this.lastReactionEventByCommentUser.set(eventKey, {
            timestamp: eventTs,
            reaction,
            previous: eventPrevious,
          });
        }

        const myId = this.stageStore.currentUserId();
        const isSelf = Boolean(myId && userId === myId);
        const pending = isSelf ? this.pendingCommentReactions.get(commentId) : undefined;
        if (pending) {
          pending.confirmed = reaction;
          return;
        }

        const prevMap = this.commentReactionsState();
        const existing = prevMap.get(commentId) ?? { counts: {}, mine: null };
        const commentUsers = this.userReactionsByComment.get(commentId);
        const hasKnownUserReaction = commentUsers?.has(userId) ?? false;
        const knownPrev = hasKnownUserReaction
          ? (commentUsers?.get(userId) ?? null)
          : isSelf
            ? existing.mine
            : eventPrevious;

        if ((hasKnownUserReaction || isSelf) && knownPrev === reaction) {
          return;
        }

        this.setUserReaction(commentId, userId, reaction);
        if (knownPrev === reaction) {
          return;
        }

        const nextMap = new Map(prevMap);
        nextMap.set(commentId, {
          counts: applyReactionDelta(existing.counts, knownPrev, reaction),
          mine: isSelf ? reaction : existing.mine,
        });
        this.commentReactionsState.set(nextMap);
        if (!isSelf && reaction !== null) {
          this.maybeNotifyReaction(commentId, userId, reaction);
        }
        return;
      }
      case 'COMMENT_PINNED':
        if (event.commentId) this.updatePin(event.commentId, true);
        return;
      case 'COMMENT_UNPINNED':
        if (event.commentId) this.updatePin(event.commentId, false);
        return;
      case 'CHAT_MUTED': {
        const targetUserId = event.targetUserId;
        if (!targetUserId) return;
        this.chatMutedUsersState.update((prev): ReadonlySet<string> =>
          new Set(prev).add(targetUserId),
        );
        if (targetUserId === this.stageStore.currentUserId()) this.isChatMutedState.set(true);
        return;
      }
      case 'CHAT_UNMUTED': {
        const targetUserId = event.targetUserId;
        if (!targetUserId) return;
        this.chatMutedUsersState.update((prev): ReadonlySet<string> => {
          const next = new Set(prev);
          next.delete(targetUserId);
          return next;
        });
        if (targetUserId === this.stageStore.currentUserId()) this.isChatMutedState.set(false);
        return;
      }
      case 'TOPIC_CHANGED':
        this.pinnedTopicState.set(event.topic ?? null);
    }
  }

  reset(): void {
    this.clearReactionNotificationBatch();
    this.pendingCommentReactions.clear();
    this.userReactionsByComment.clear();
    this.lastReactionEventByCommentUser.clear();
    this.pendingDeleteCommentIds.clear();
    this.pendingMuteUserIds.clear();
    this.localCommentMentions.clear();
    this.emittedCommentNotificationIds.clear();
    this.reactionListCache.clear();
    this.loadingState.set(false);
    this.chatErrorState.set(false);
    this.latestNotificationState.set(null);
    this.setReplyTarget(null);
    this.rawCommentsState.set([]);
    this.commentReactionsState.set(new Map());
    this.pinnedTopicState.set(null);
    this.pinnedCommentIds.set([]);
    this.chatMutedUsersState.set(new Set());
    this.isChatMutedState.set(false);
  }

  private updatePin(id: string, pinned: boolean): void {
    this.pinnedCommentIds.update((ids): readonly string[] => {
      const remaining = ids.filter((existing) => existing !== id);
      return pinned ? [id, ...remaining] : remaining;
    });
  }

  private appendCommentIfNew(comment: RoomCommentDto): boolean {
    const comments = this.rawCommentsState();
    if (comments.some((existing) => existing.id === comment.id)) return false;
    this.chatRevision++;
    this.rawCommentsState.set([...comments, comment]);
    return true;
  }

  private flattenReplyParentId(commentId: string): string {
    const raw = this.rawCommentsState();
    const byId = new Map<string, RoomCommentDto>(raw.map((c) => [c.id, c]));
    const target = byId.get(commentId);
    if (!target) return commentId;
    return resolveRootParentId(target, byId) ?? target.id;
  }

  private currentUserHandles(): readonly string[] {
    const myId = this.stageStore.currentUserId();
    if (!myId) return [];
    const me = this.identity.me();
    const dir = this.identity.userDirectory().get(myId);
    const username = dir?.username || me?.username || '';
    const displayName = dir?.displayName || me?.displayName || '';
    const handles = new Set<string>();
    if (username.trim()) handles.add(username.trim());
    if (displayName.trim()) {
      handles.add(formatMentionHandle(username, displayName));
      handles.add(formatMentionHandle(null, displayName));
    }
    return [...handles];
  }

  private normalizeMentionsForText(
    text: string,
    rawMentions: readonly CommentMentionDto[] | undefined,
  ): readonly CommentMention[] {
    if (!rawMentions?.length || !text) return [];
    const result: CommentMention[] = [];
    for (const m of rawMentions) {
      if (
        !m.userId ||
        m.offset < 0 ||
        m.length <= 1 ||
        m.offset + m.length > text.length ||
        text[m.offset] !== '@'
      ) {
        continue;
      }
      result.push({
        userId: m.userId,
        offset: m.offset,
        length: m.length,
        displayText: text.slice(m.offset, m.offset + m.length),
      });
    }
    return result;
  }

  private maybeNotifyPostedComment(comment: RoomCommentDto): void {
    const myId = this.stageStore.currentUserId();
    if (!myId || comment.authorId === myId) return;
    if (this.emittedCommentNotificationIds.has(comment.id)) return;

    const raw = this.rawCommentsState();
    const byId = new Map<string, RoomCommentDto>(raw.map((c) => [c.id, c]));
    const parent = comment.replyTo ? byId.get(comment.replyTo) : undefined;
    const isReplyToYou = Boolean(parent && parent.authorId === myId);
    const myHandles = this.currentUserHandles();
    const isMention =
      comment.type !== 'GIF' &&
      commentMentionsUser(comment.content, comment.mentions, myId, myHandles);

    if (!isReplyToYou && !isMention) return;

    this.emittedCommentNotificationIds.add(comment.id);
    const actorName = this.stageStore.resolveDisplayName(comment.authorId, 'Someone');
    const threadRootId = resolveRootParentId(comment, byId);
    const kind: 'mention' | 'reply' = isMention ? 'mention' : 'reply';
    const summary = isMention
      ? `${actorName} mentioned you`
      : comment.type === 'CORRECTION'
        ? `${actorName} suggested a correction`
        : `${actorName} replied to your comment`;

    this.latestNotificationState.set({
      id: `notif-${++this.notificationSeq}`,
      kind,
      commentId: comment.id,
      threadRootId,
      actorName,
      summary,
    });
  }

  private maybeNotifyReaction(
    commentId: string,
    actorUserId: string,
    reaction: BackendReaction,
  ): void {
    const myId = this.stageStore.currentUserId();
    if (!myId || actorUserId === myId) return;

    const raw = this.rawCommentsState();
    const byId = new Map<string, RoomCommentDto>(raw.map((c) => [c.id, c]));
    const targetComment = byId.get(commentId);
    if (!targetComment || targetComment.authorId !== myId) return;

    const actorName = this.stageStore.resolveDisplayName(actorUserId, 'Someone');
    this.reactionBatchActors.set(actorUserId, actorName);
    this.reactionBatchCount++;
    this.reactionBatchEmoji = emojiForReaction(reaction);
    this.reactionBatchCommentId = commentId;
    this.reactionBatchThreadRootId = resolveRootParentId(targetComment, byId);

    if (this.reactionBatchTimer !== null) return;
    const elapsedSinceLast = Date.now() - this.lastReactionNotificationAt;
    const cooldownRemaining = Math.max(0, REACTION_NOTIFICATION_COOLDOWN_MS - elapsedSinceLast);
    const delayMs = Math.max(REACTION_NOTIFICATION_BATCH_MS, cooldownRemaining);

    this.reactionBatchTimer = setTimeout(() => {
      this.reactionBatchTimer = null;
      this.flushReactionNotificationBatch();
    }, delayMs);
  }

  private flushReactionNotificationBatch(): void {
    if (this.reactionBatchCount === 0) return;

    const actors = Array.from(this.reactionBatchActors.values());
    const count = this.reactionBatchCount;
    const emoji = this.reactionBatchEmoji;
    const commentId = this.reactionBatchCommentId;
    const threadRootId = this.reactionBatchThreadRootId;

    this.reactionBatchActors.clear();
    this.reactionBatchCount = 0;
    this.reactionBatchEmoji = '';
    this.reactionBatchCommentId = '';
    this.reactionBatchThreadRootId = null;

    if (actors.length === 0) return;
    this.lastReactionNotificationAt = Date.now();

    let summary: string;
    if (actors.length === 1 && count === 1) {
      summary = `${actors[0]} reacted ${emoji} to your comment`;
    } else if (actors.length === 1) {
      summary = `${actors[0]} reacted to your comments`;
    } else if (actors.length === 2) {
      summary = `${actors[0]} and ${actors[1]} reacted to your comments`;
    } else {
      summary = `${actors[0]} and ${actors.length - 1} others reacted to your comments`;
    }

    this.latestNotificationState.set({
      id: `notif-${++this.notificationSeq}`,
      kind: 'reaction',
      commentId,
      threadRootId,
      actorName: actors[0]!,
      summary,
    });
  }

  private clearReactionNotificationBatch(): void {
    if (this.reactionBatchTimer !== null) {
      clearTimeout(this.reactionBatchTimer);
      this.reactionBatchTimer = null;
    }
    this.reactionBatchActors.clear();
    this.reactionBatchCount = 0;
    this.reactionBatchEmoji = '';
    this.reactionBatchCommentId = '';
    this.reactionBatchThreadRootId = null;
    this.lastReactionNotificationAt = 0;
  }

  private resolveReactions(
    commentId: string,
    tally: CommentReactionTallyDto | undefined,
  ): readonly MessageReaction[] {
    if (!tally) {
      this.reactionListCache.delete(commentId);
      return EMPTY_REACTIONS;
    }
    const cached = this.reactionListCache.get(commentId);
    if (cached && cached.tally === tally) {
      return cached.list;
    }
    const list: MessageReaction[] = [];
    for (const [code, count] of Object.entries(tally.counts)) {
      if (isBackendReaction(code) && typeof count === 'number' && count > 0) {
        list.push({
          code,
          emoji: emojiForReaction(code),
          count,
          active: tally.mine === code,
          label: labelForReaction(code),
        });
      }
    }
    const result = list.length > 0 ? list : EMPTY_REACTIONS;
    this.reactionListCache.set(commentId, { tally, list: result });
    return result;
  }

  private selfReactionUserKey(): string {
    return this.stageStore.currentUserId() || LOCAL_SELF_REACTION_KEY;
  }

  private setUserReaction(
    commentId: string,
    userId: string,
    reaction: BackendReaction | null,
  ): void {
    let userMap = this.userReactionsByComment.get(commentId);
    if (!userMap) {
      userMap = new Map();
      this.userReactionsByComment.set(commentId, userMap);
    }
    userMap.set(userId, reaction);
  }

  private clearCommentReactionTracking(commentId: string): void {
    this.pendingCommentReactions.delete(commentId);
    this.userReactionsByComment.delete(commentId);
    this.reactionListCache.delete(commentId);
    const prefix = `${commentId}:`;
    for (const key of this.lastReactionEventByCommentUser.keys()) {
      if (key.startsWith(prefix)) {
        this.lastReactionEventByCommentUser.delete(key);
      }
    }
  }

  private applySelfReactionTransition(
    commentId: string,
    from: BackendReaction | null,
    to: BackendReaction | null,
  ): void {
    const selfKey = this.selfReactionUserKey();
    const myId = this.stageStore.currentUserId();
    this.setUserReaction(commentId, selfKey, to);
    if (myId && myId !== selfKey) {
      this.setUserReaction(commentId, myId, to);
    }

    const prevMap = this.commentReactionsState();
    const existing = prevMap.get(commentId) ?? { counts: {}, mine: null };
    if (from === to && existing.mine === to) {
      return;
    }
    const nextMap = new Map(prevMap);
    nextMap.set(commentId, {
      counts: applyReactionDelta(existing.counts, from, to),
      mine: to,
    });
    this.commentReactionsState.set(nextMap);
  }

  private settlePendingReaction(commentId: string, res: ActionFeedback): void {
    const pending = this.pendingCommentReactions.get(commentId);
    if (!pending) return;
    this.pendingCommentReactions.delete(commentId);
    for (const cb of pending.callbacks) {
      cb(res);
    }
  }

  private flushPendingReaction(commentId: string): void {
    const pending = this.pendingCommentReactions.get(commentId);
    if (!pending || pending.inFlight) return;

    const roomId = this.stageStore.roomId();
    const generation = this.stageStore.generation();
    if (!roomId) {
      this.settlePendingReaction(commentId, { ok: false, message: 'No active room.' });
      return;
    }

    if (pending.desired === pending.confirmed) {
      this.settlePendingReaction(commentId, { ok: true });
      return;
    }

    const target = pending.desired;
    pending.inFlight = true;
    pending.inFlightTarget = target;

    const request$ =
      target === null
        ? this.voiceRoomApi.removeCommentReaction(roomId, commentId)
        : this.voiceRoomApi.reactToComment(roomId, commentId, target);

    request$.subscribe({
      next: () => {
        if (generation !== this.stageStore.generation()) {
          this.settlePendingReaction(commentId, { ok: false });
          return;
        }
        const currentPending = this.pendingCommentReactions.get(commentId);
        if (!currentPending) return;

        currentPending.inFlight = false;
        currentPending.inFlightTarget = null;
        currentPending.confirmed = target;
        this.chatRevision++;

        if (currentPending.desired !== currentPending.confirmed) {
          this.flushPendingReaction(commentId);
          return;
        }
        this.settlePendingReaction(commentId, { ok: true });
      },
      error: (err: unknown) => {
        if (generation !== this.stageStore.generation()) {
          this.settlePendingReaction(commentId, { ok: false });
          return;
        }
        const currentPending = this.pendingCommentReactions.get(commentId);
        if (!currentPending) return;

        currentPending.inFlight = false;
        currentPending.inFlightTarget = null;
        const feedback: ActionFeedback = {
          ok: false,
          message: errorMessage(err, 'Could not update reaction.'),
        };

        if (currentPending.desired !== currentPending.confirmed) {
          const displayedMine = this.commentReactionsState().get(commentId)?.mine ?? null;
          if (displayedMine !== currentPending.confirmed) {
            this.applySelfReactionTransition(commentId, displayedMine, currentPending.confirmed);
          }
        }
        this.settlePendingReaction(commentId, feedback);
      },
    });
  }
}
