import { computed, DestroyRef, inject, Service, signal } from '@angular/core';
import { finalize, type Observable } from 'rxjs';
import { IdentityStore } from '../../../core/auth/identity';
import { ApiError, errorMessage } from '../../../core/http/http-error.interceptor';
import { GoogleAnalyticsService } from '../../../core/services/google-analytics';
import { languageNameFor } from '../../../core/utils/language-codes';
import { StageHandRaiseAlert } from '../services/stage-hand-raise-alert.service';
import {
  emojiForReaction,
  isBackendReaction,
  type EngagementSnapshot,
  type EngagementUpdate,
  type PollChoice,
  type RoomMicInvite,
  type BackendRoomRole,
  type ParticipantPreview,
  type RoomJoinSnapshot,
  type RoomRealtimeEvent,
  type RoomSessionDto,
  type RoomSnapshotDto,
  type StageDto,
  type StageInviteInfoDto,
  type VoiceRoomDto,
} from '../../../shared/models/voice-room.model';
import { avatarChipClassFor } from '../../../shared/utils/avatar-chip.utils';
import { AUDIENCE_INITIAL_LIMIT, DEFAULT_MAX_STAGE_SEATS } from '../constants/room.constants';
import type { LiveKitParticipantPresence } from '../models/livekit.model';
import { LiveKitAudioEngine } from '../data-access/livekit-audio-engine';
import { VoiceRoomApi } from '../data-access/voice-room-api';
import type {
  ActionFeedback,
  RoomListener,
  QueueJoinPayload,
  RoomSpeaker,
  StageInviteNotification,
  StageReaction,
  ToolbarPendingRequest,
} from '../models/live-room.model';
import type {
  ActiveStageInvite,
  StageRequestError,
  StageRequestPendingAction,
  StageRequestState,
} from '../models/stage-request.model';
import { deriveSpeakerMuteState, pruneHandRaiseQueue } from '../utils/room-moderation.utils';
import {
  computeGraceLeaseExpiryMs,
  DEFAULT_HOST_LEASE_MS,
  DEFAULT_SPEAKER_LEASE_MS,
  GRACE_LEASE_BUFFER_MS,
  isHumanParticipantKind,
  partitionRoomParticipants,
} from '../utils/room-presence.utils';
import {
  classifyStageProblem,
  deriveStageRequestState,
  hasPendingInvite,
  hasRaisedHand,
} from '../utils/stage-request.utils';
import {
  liveKitUserSummaries,
  previewUserSummaries,
  resolveRoomParticipantAvatar,
  resolveRoomParticipantName,
  sessionRoomUserSummaries,
} from '../utils/room-stage-participant.utils';

@Service()
export class RoomStageStore {
  private readonly destroyRef = inject(DestroyRef);
  private readonly voiceRoomApi = inject(VoiceRoomApi);
  private readonly identity = inject(IdentityStore);
  private readonly audio = inject(LiveKitAudioEngine);
  private readonly handRaiseAlert = inject(StageHandRaiseAlert);
  private readonly analytics = inject(GoogleAnalyticsService);

  // Quiz activity ids already reported, so a re-delivered engagement update
  // (reveal, timer tick) never double-counts an answer or a completion.
  private readonly reportedQuizAnswerIds = new Set<string>();
  private readonly reportedQuizCompletedIds = new Set<string>();
  // First-seen / first-guess timestamps per quiz activity id, for
  // response_sec. Bounded like the reported-id sets above.
  private readonly quizQuestionSeenAtMs = new Map<string, number>();
  private readonly quizGuessAtMs = new Map<string, number>();
  // Own answers in the current quiz chain, for score_pct. Reset when the
  // question number restarts; quizPoints alone cannot give a percentage
  // (points per correct answer are not known client-side).
  private quizChainAnswered = 0;
  private quizChainCorrect = 0;
  private quizChainLastQuestion = 0;

  private sessionGeneration = 0;
  private lastStageEventAt = 0;

  private readonly roomState = signal<VoiceRoomDto | null>(null);
  private readonly engagementState = signal<EngagementSnapshot | null>(null);
  private readonly activeMicInviteState = signal<RoomMicInvite | null>(null);
  readonly engagement = this.engagementState.asReadonly();
  readonly activeMicInvite = this.activeMicInviteState.asReadonly();
  private readonly roleState = signal<BackendRoomRole>('LISTENER');
  private readonly audienceCursor = signal<string | null>(null);
  private readonly audienceLimit = signal(AUDIENCE_INITIAL_LIMIT);

  private readonly stageState = signal<StageDto>({ speakers: [], handRaiseQueue: [] });
  private readonly graceLeaseExpiresAtState = signal<ReadonlyMap<string, number>>(new Map());
  private readonly claimingSeatState = signal(false);
  private readonly leavingStageState = signal(false);
  private readonly togglingHandState = signal(false);
  private readonly audienceIdsState = signal<readonly string[]>([]);
  private readonly audienceCountState = signal(0);
  private readonly hasMoreAudienceState = signal(false);
  private readonly audienceLoadingState = signal(false);
  private readonly stageReactionsState = signal<readonly StageReaction[]>([]);
  private readonly hostReconnectingState = signal(false);
  private readonly idleWarningState = signal(false);
  private readonly moderatorIdsState = signal<ReadonlySet<string>>(new Set());
  private readonly hostMutedIdsState = signal<ReadonlySet<string>>(new Set());
  private readonly pendingInviteIdsState = signal<ReadonlySet<string>>(new Set());
  private readonly inviteIdByUserState = signal<ReadonlyMap<string, string>>(new Map());
  private readonly inviteDetailsByUserState = signal<ReadonlyMap<string, StageInviteInfoDto>>(
    new Map(),
  );
  private readonly pendingActionByUserState = signal<
    ReadonlyMap<string, StageRequestPendingAction>
  >(new Map());
  private readonly errorByUserState = signal<ReadonlyMap<string, StageRequestError>>(new Map());
  private readonly acceptingInviteState = signal(false);
  private readonly decliningInviteState = signal(false);
  private readonly latestInviteNotificationState = signal<StageInviteNotification | null>(null);
  private readonly reactionTimers = new Map<number, ReturnType<typeof setTimeout>>();
  private readonly graceLeaseTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private hostGraceLeaseTimer: ReturnType<typeof setTimeout> | null = null;
  private nextReactionId = 0;
  private nextReactionLane = 0;
  private inviteNotificationSeq = 0;
  private inviteIdSeq = 0;

  private readonly partitionState = computed(() =>
    partitionRoomParticipants({
      connectedParticipants: this.audio.connectedParticipants(),
      fallbackStageSpeakers: this.stageState().speakers,
      fallbackAudienceIds: this.audienceIdsState(),
      graceLeaseExpiresAt: this.graceLeaseExpiresAtState(),
      lostConnectionIds: this.audio.lostParticipantIds(),
      handRaiseQueue: this.stageState().handRaiseQueue,
      hostId: this.room()?.hostId ?? null,
      nowMs: Date.now(),
    }),
  );

  readonly isLiveKitPresenceActive = computed(() => this.partitionState().usingLiveKitPresence);
  readonly room = this.roomState.asReadonly();
  readonly roomId = computed(() => this.room()?.id ?? null);
  readonly hostId = computed(() => this.partitionState().effectiveHostId);
  readonly currentUserId = computed(() => this.identity.userId() ?? '');
  readonly isHost = computed(() => {
    const myId = this.currentUserId();
    const effectiveHost = this.hostId();
    if (this.partitionState().usingLiveKitPresence && myId && effectiveHost) {
      return effectiveHost === myId;
    }
    return this.roleState() === 'HOST';
  });
  readonly moderatorIds = computed<ReadonlySet<string>>(() => {
    const base = this.moderatorIdsState();
    const fromAttrs = this.partitionState().attributeModeratorIds;
    if (fromAttrs.size === 0) return base;
    const merged = new Set(base);
    for (const uid of fromAttrs) merged.add(uid);
    return merged;
  });
  readonly hostMutedIds = this.hostMutedIdsState.asReadonly();
  readonly pendingInviteIds = this.pendingInviteIdsState.asReadonly();
  readonly isModerator = computed(() => this.moderatorIds().has(this.currentUserId()));
  readonly canModerate = computed(() => this.isHost() || this.isModerator());
  readonly isCurrentUserOnStage = computed(() => {
    const myId = this.currentUserId();
    return Boolean(myId && this.partitionState().stageIds.includes(myId));
  });
  readonly hotSeatTurnSpeakerId = computed(() => {
    const activity = this.engagement()?.activity;
    if (activity?.type !== 'HOT_SEAT') return null;
    return activity.speakerUserId ?? activity.authorId ?? this.hostId();
  });
  readonly micLockedByTurn = computed(() => {
    const myId = this.currentUserId();
    const turnSpeakerId = this.hotSeatTurnSpeakerId();
    return Boolean(
      myId &&
        turnSpeakerId &&
        this.isCurrentUserOnStage() &&
        !this.isHost() &&
        myId !== turnSpeakerId,
    );
  });

  readonly stageRequestByUser = computed<ReadonlyMap<string, StageRequestState>>(() => {
    const partition = this.partitionState();
    const speakerSet = new Set(partition.stageIds);
    const queuePosByUser = new Map<string, number>();
    partition.effectiveHandRaiseQueue.forEach((uid, index) => queuePosByUser.set(uid, index + 1));
    const queueByUser = new Map(
      (this.stageState().queue ?? []).map((entry) => [
        entry.userId,
        {
          intent: entry.intent
            ? (entry.intent.toLowerCase().replace('_', '-') as 'question' | 'pronunciation' | 'one-liner')
            : null,
          requestedMode: entry.requestedMode,
          shareIntent: entry.shareIntent,
        },
      ]),
    );
    const inviteIds = this.inviteIdByUserState();
    const pendingInvites = this.pendingInviteIdsState();
    const pendingActions = this.pendingActionByUserState();
    const errors = this.errorByUserState();

    const userIds = new Set<string>([
      ...partition.stageIds,
      ...partition.effectiveHandRaiseQueue,
      ...pendingInvites,
      ...partition.audienceIds,
      ...pendingActions.keys(),
      ...errors.keys(),
    ]);
    const myId = this.currentUserId();
    if (myId) userIds.add(myId);

    const states = new Map<string, StageRequestState>();
    for (const userId of userIds) {
      const inviteId = pendingInvites.has(userId) ? (inviteIds.get(userId) ?? null) : null;
      states.set(
        userId,
        deriveStageRequestState({
          onStage: speakerSet.has(userId),
          queuePosition: queuePosByUser.get(userId) ?? 0,
          queue: queueByUser.get(userId),
          inviteId,
          pending: pendingActions.get(userId),
          error: errors.get(userId),
        }),
      );
    }
    return states;
  });

  readonly currentUserStageRequest = computed<StageRequestState>(() => {
    const myId = this.currentUserId();
    if (!myId) return { kind: 'none' };
    return this.stageRequestByUser().get(myId) ?? { kind: 'none' };
  });

  readonly hasPendingStageInvite = computed(() =>
    hasPendingInvite(this.currentUserStageRequest()),
  );

  readonly activeSelfInvite = computed<ActiveStageInvite | null>(() => {
    const roomId = this.roomId();
    if (!roomId) return null;
    const state = this.currentUserStageRequest();
    if (state.kind !== 'invited' && state.kind !== 'handRaisedAndInvited') {
      return null;
    }
    const myId = this.currentUserId();
    const detail = myId ? this.inviteDetailsByUserState().get(myId) : undefined;
    const hostId = this.hostId();
    const inviterId = detail?.inviterId || null;
    let inviterLabel: string;
    let inviterAvatarUrl: string | null;
    let inviterChipClass: string;
    if (inviterId) {
      inviterLabel = this.resolveDisplayName(
        inviterId,
        inviterId === hostId ? 'Host' : 'Moderator',
      );
      inviterAvatarUrl = this.resolveAvatarUrl(inviterId);
      inviterChipClass = avatarChipClassFor(inviterId);
    } else {
      const onlyHostCanInvite = this.moderatorIdsState().size === 0 && Boolean(hostId);
      inviterLabel = onlyHostCanInvite ? this.hostName() : 'Host or moderator';
      inviterAvatarUrl = onlyHostCanInvite && hostId ? this.resolveAvatarUrl(hostId) : null;
      inviterChipClass = hostId ? avatarChipClassFor(hostId) : 'avatar-chip-blue';
    }
    const inviterInitial = (inviterLabel.trim()[0] ?? 'H').toUpperCase();
    const pending =
      state.pending === 'acceptingInvite' || state.pending === 'decliningInvite'
        ? state.pending
        : undefined;
    return {
      inviteId: state.inviteId,
      roomId,
      roomTitle: this.effectiveRoomTitle(),
      ...(inviterId ? { inviterId } : {}),
      inviterLabel,
      inviterAvatarUrl,
      inviterInitial,
      inviterChipClass,
      hasRaisedHand: state.kind === 'handRaisedAndInvited',
      ...(detail?.expiresAt ? { expiresAt: detail.expiresAt } : {}),
      ...(pending ? { pending } : {}),
      ...(state.error ? { error: state.error } : {}),
    };
  });

  readonly stage = this.stageState.asReadonly();
  readonly claimingSeat = this.claimingSeatState.asReadonly();
  readonly leavingStage = this.leavingStageState.asReadonly();
  readonly togglingHand = this.togglingHandState.asReadonly();
  readonly acceptingInvite = this.acceptingInviteState.asReadonly();
  readonly decliningInvite = this.decliningInviteState.asReadonly();
  readonly respondingInvite = computed(
    () => this.acceptingInviteState() || this.decliningInviteState(),
  );
  readonly latestInviteNotification = this.latestInviteNotificationState.asReadonly();
  readonly audienceIds = this.audienceIdsState.asReadonly();
  readonly audienceCount = computed(() => {
    const partition = this.partitionState();
    return partition.usingLiveKitPresence ? partition.audienceIds.length : this.audienceCountState();
  });
  readonly hasMoreAudience = computed(() =>
    this.partitionState().usingLiveKitPresence ? false : this.hasMoreAudienceState(),
  );
  readonly audienceLoading = this.audienceLoadingState.asReadonly();
  readonly stageReactions = this.stageReactionsState.asReadonly();
  readonly hostReconnecting = this.hostReconnectingState.asReadonly();
  readonly idleWarning = this.idleWarningState.asReadonly();
  readonly stageReaction = computed(() => this.stageReactionsState().at(-1) ?? null);
  readonly stageReactionKey = computed(() => this.stageReactionsState().at(-1)?.id ?? 0);
  readonly speakerReactions = computed<ReadonlyMap<string, string>>(() => {
    const map = new Map<string, string>();
    for (const reaction of this.stageReactionsState()) {
      map.set(reaction.userId, reaction.emoji);
    }
    return map;
  });

  readonly effectiveRoomTitle = computed(() => this.room()?.title || 'Live room');
  readonly effectiveMaxSeats = computed(
    () => this.room()?.maxStageSeats ?? DEFAULT_MAX_STAGE_SEATS,
  );
  readonly practiseLangLabel = computed(() => languageNameFor(this.room()?.targetLanguage));

  readonly hostName = computed(() => {
    const hostId = this.hostId();
    return hostId
      ? this.resolveDisplayName(hostId, 'Host')
      : (this.identity.me()?.displayName ?? 'Speaker');
  });

  readonly speakers = computed<readonly RoomSpeaker[]>(() => {
    const partition = this.partitionState();
    const hostId = partition.effectiveHostId;
    const myId = this.currentUserId();
    const activeIds = this.audio.speakingIdSet();
    const mutedIds = this.audio.mutedIdSet();
    const hostMutedIds = this.hostMutedIdsState();
    const turnSpeakerId = this.hotSeatTurnSpeakerId();
    const turnMutedIds = turnSpeakerId
      ? new Set(partition.stageIds.filter((userId) => userId !== hostId && userId !== turnSpeakerId))
      : new Set<string>();
    const localMicOn = this.audio.micOn();
    const localMutedByHost = this.audio.isMutedByHost();
    const reconnectingIds = partition.reconnectingIds;
    return partition.stageIds.map((userId) => {
      const isYou = userId === myId;
      const { muted, muteReason } = deriveSpeakerMuteState({
        userId,
        isYou,
        localMicOn,
        localMutedByHost,
        localMutedByTurn: this.micLockedByTurn(),
        hostMutedIds,
        turnMutedIds,
        remoteMutedIds: mutedIds,
      });
      const reconnecting = reconnectingIds.has(userId);
      const participant = this.audio.connectedParticipants().get(userId);
      return {
        ...this.resolveParticipantCard(userId, 'Speaker'),
        ...(participant?.seatMode ? { seatMode: participant.seatMode } : {}),
        ...(participant?.softExpiresAt ? { softExpiresAt: participant.softExpiresAt } : {}),
        role: hostId === userId ? 'host' : 'speaker',
        isYou,
        muted,
        ...(muteReason ? { muteReason } : {}),
        speaking: activeIds.has(userId) && !muted && !reconnecting,
        reconnecting,
      };
    });
  });

  readonly listeners = computed<readonly RoomListener[]>(() => {
    const partition = this.partitionState();
    const states = this.stageRequestByUser();
    const reconnectingIds = partition.reconnectingIds;
    return partition.audienceIds.map((userId) => ({
      ...this.resolveParticipantCard(userId, 'Listener'),
      reconnecting: reconnectingIds.has(userId),
      stageRequest: states.get(userId) ?? { kind: 'none' },
    }));
  });

  readonly pendingRequests = computed<readonly ToolbarPendingRequest[]>(() => {
    const partition = this.partitionState();
    const states = this.stageRequestByUser();
    return partition.effectiveHandRaiseQueue.map((userId, index) => ({
      ...this.resolveParticipantCard(userId, 'Listener'),
      position: index + 1,
      stageRequest: states.get(userId) ?? { kind: 'handRaised', queuePosition: index + 1 },
    }));
  });

  readonly handRaised = computed(() => hasRaisedHand(this.currentUserStageRequest()));

  readonly isStageFull = computed(
    () => this.partitionState().stageIds.length >= this.effectiveMaxSeats(),
  );

  readonly canClaimStageSeat = computed(
    () =>
      this.canModerate() &&
      !this.isCurrentUserOnStage() &&
      !this.isStageFull(),
  );

  constructor() {
    const unbindAudio = this.audio.onEvents({
      onParticipantsSnapshot: (participants) => this.handleLiveKitParticipantsSnapshot(participants),
      onParticipantConnected: (participant) => this.handleLiveKitParticipantConnected(participant),
      onParticipantUpdated: (participant) => this.handleLiveKitParticipantUpdated(participant),
    });
    this.destroyRef.onDestroy(() => {
      unbindAudio();
      this.clearReactionTimers();
      this.clearAllGraceLeases();
    });
  }

  generation(): number {
    return this.sessionGeneration;
  }

  bumpGeneration(): number {
    return ++this.sessionGeneration;
  }

  resolveDisplayName(userId: string, fallback: string): string {
    return resolveRoomParticipantName({
      userId,
      fallback,
      liveKitParticipant: this.audio.connectedParticipants().get(userId),
      directoryUser: this.identity.userDirectory().get(userId),
      currentUserId: this.currentUserId(),
      currentUserDisplayName: this.identity.me()?.displayName,
    });
  }

  resolveAvatarUrl(userId: string): string | null {
    return resolveRoomParticipantAvatar({
      userId,
      liveKitParticipant: this.audio.connectedParticipants().get(userId),
      directoryUser: this.identity.userDirectory().get(userId),
      currentUserId: this.currentUserId(),
      currentUserAvatarUrl: this.identity.me()?.avatarUrl,
    });
  }

  resolveMissingUsers(ids: readonly string[]): void {
    const directory = this.identity.userDirectory();
    const connected = this.audio.connectedParticipants();
    const missing = ids.filter((id) => {
      if (directory.get(id)?.displayName) return false;
      const lk = connected.get(id);
      return !(lk?.displayName?.trim() || lk?.name?.trim());
    });
    if (missing.length > 0) {
      void this.identity.resolveUsers(missing);
    }
  }

  runRoomCommand<T>(
    request: (roomId: string) => Observable<T>,
    failureMessage: string,
    onSuccess?: () => void,
    onDone?: (res: ActionFeedback) => void,
  ): void {
    const id = this.roomId();
    if (!id) {
      onDone?.({ ok: false, message: "You're not in a room anymore." });
      return;
    }
    request(id).subscribe({
      next: () => {
        onSuccess?.();
        onDone?.({ ok: true });
      },
      error: (err: unknown) => {
        onDone?.({ ok: false, message: errorMessage(err, failureMessage) });
      },
    });
  }

  applySessionStart(session: RoomSessionDto): void {
    this.roleState.set(session.role);
    const myId = this.currentUserId();
    this.moderatorIdsState.set(session.isModerator && myId ? new Set([myId]) : new Set());
    this.hostMutedIdsState.set(session.isMutedByHost && myId ? new Set([myId]) : new Set());
    this.pendingInviteIdsState.set(new Set());
    this.inviteIdByUserState.set(new Map());
    this.inviteDetailsByUserState.set(new Map());
    this.pendingActionByUserState.set(new Map());
    this.errorByUserState.set(new Map());
    this.acceptingInviteState.set(false);
    this.decliningInviteState.set(false);
    this.roomState.set(session.room);
    this.engagementState.set(null);
    this.activeMicInviteState.set(null);
    this.stageState.set({ speakers: session.room.speakers, handRaiseQueue: [] });
    const summaries = sessionRoomUserSummaries(session.room, this.identity.userDirectory());
    if (summaries.length > 0) {
      this.identity.mergeUserSummaries(summaries);
    }
  }

  applyJoinSnapshot(snapshot: RoomJoinSnapshot): void {
    this.engagementState.set(snapshot.engagement ?? null);
    this.cachePreviews([
      ...snapshot.speakers,
      ...snapshot.audience.audiencePreview,
      ...(snapshot.handRaiseProfiles ?? []),
    ]);
    const speakerIds = snapshot.speakers.map(({ userId }) => userId);
    const speakerSet = new Set(speakerIds);
    const hostId = this.hostId();
    const excludeFromRequests = new Set(speakerIds);
    if (hostId) excludeFromRequests.add(hostId);
    const prunedQueue = pruneHandRaiseQueue(snapshot.handRaiseQueue, new Set(), excludeFromRequests);
    const pendingInvites = (snapshot.pendingInvites ?? []).filter(
      (id) => !excludeFromRequests.has(id),
    );
    const pendingInviteDetails = snapshot.pendingInviteDetails?.filter(
      (d) => !excludeFromRequests.has(d.userId),
    );
    this.syncSnapshotGraceLeases(snapshot.speakers);
    if (snapshot.moderators) {
      this.moderatorIdsState.set(new Set(snapshot.moderators));
    }
    if (snapshot.hostMuted) {
      const nextMuted = new Set(snapshot.hostMuted.filter((id) => speakerSet.has(id)));
      const myId = this.currentUserId();
      if (this.audio.isMutedByHost() && myId && speakerSet.has(myId)) {
        nextMuted.add(myId);
      }
      this.hostMutedIdsState.set(nextMuted);
    }
    this.replacePendingInviteIds(pendingInvites, pendingInviteDetails);
    this.stageState.set({
      speakers: speakerIds,
      handRaiseQueue: prunedQueue,
      queue: (snapshot.queue ?? []).filter((e) => prunedQueue.includes(e.userId)),
      ...(pendingInvites.length > 0 ? { pendingInvites } : {}),
      ...(pendingInviteDetails && pendingInviteDetails.length > 0 ? { pendingInviteDetails } : {}),
    });
    this.roomState.update((room): VoiceRoomDto | null =>
      room ? { ...room, speakers: speakerIds, handRaiseCount: prunedQueue.length } : null,
    );
    this.applySnapshotAudience(snapshot);
    const inviterIds = (pendingInviteDetails ?? [])
      .map((d) => d.inviterId)
      .filter((uid): uid is string => Boolean(uid));
    this.resolveMissingUsers([...prunedQueue, ...pendingInvites, ...inviterIds]);
  }

  applyResyncSnapshot(
    res: RoomSnapshotDto,
    before: { room: VoiceRoomDto; stage: StageDto; audience: readonly string[] },
  ): void {
    if (this.room() === before.room && this.stage() === before.stage) {
      this.roleState.set(res.role);
      const myId = this.currentUserId();
      if (res.snapshot.moderators) {
        this.moderatorIdsState.set(new Set(res.snapshot.moderators));
      } else if (res.isModerator !== undefined && myId) {
        this.moderatorIdsState.update((prev) => {
          const next = new Set(prev);
          if (res.isModerator) next.add(myId);
          else next.delete(myId);
          return next;
        });
      }
    }
    if (this.room() === before.room) {
      this.roomState.set(res.room);
    }
    this.cachePreviews([
      ...res.snapshot.speakers,
      ...res.snapshot.audience.audiencePreview,
      ...(res.snapshot.handRaiseProfiles ?? []),
    ]);
    if (this.stage() === before.stage) {
      const speakerIds = res.snapshot.speakers.map(({ userId }) => userId);
      const speakerSet = new Set(speakerIds);
      const hostId = res.room.hostId;
      const excludeFromRequests = new Set(speakerIds);
      if (hostId) excludeFromRequests.add(hostId);
      const prunedQueue = pruneHandRaiseQueue(
        res.snapshot.handRaiseQueue,
        new Set(),
        excludeFromRequests,
      );
      const pendingInvites = (res.snapshot.pendingInvites ?? []).filter(
        (id) => !excludeFromRequests.has(id),
      );
      const pendingInviteDetails = res.snapshot.pendingInviteDetails?.filter(
        (d) => !excludeFromRequests.has(d.userId),
      );
      this.syncSnapshotGraceLeases(res.snapshot.speakers);
      if (res.snapshot.hostMuted) {
        this.hostMutedIdsState.set(
          new Set(res.snapshot.hostMuted.filter((id) => speakerSet.has(id))),
        );
      }
      this.replacePendingInviteIds(pendingInvites, pendingInviteDetails);
      this.stageState.set({
        speakers: speakerIds,
        handRaiseQueue: prunedQueue,
        queue: (res.snapshot.queue ?? []).filter((e) => prunedQueue.includes(e.userId)),
        ...(pendingInvites.length > 0 ? { pendingInvites } : {}),
        ...(pendingInviteDetails && pendingInviteDetails.length > 0
          ? { pendingInviteDetails }
          : {}),
      });
      this.roomState.update((room): VoiceRoomDto | null =>
        room ? { ...room, speakers: speakerIds, handRaiseCount: prunedQueue.length } : null,
      );
      const inviterIds = (pendingInviteDetails ?? [])
        .map((d) => d.inviterId)
        .filter((uid): uid is string => Boolean(uid));
      this.resolveMissingUsers([...prunedQueue, ...pendingInvites, ...inviterIds]);
    }
    if (this.audienceIds() === before.audience) {
      this.applySnapshotAudience(res.snapshot);
    }
  }

  patchRoom(updated: Pick<VoiceRoomDto, 'title' | 'topic' | 'maxStageSeats'>): void {
    this.roomState.update((room): VoiceRoomDto | null =>
      room
        ? {
            ...room,
            title: updated.title,
            topic: updated.topic,
            maxStageSeats: updated.maxStageSeats,
          }
        : null,
    );
  }

  loadMoreAudience(onDone?: (res: ActionFeedback) => void): void {
    const roomId = this.roomId();
    const cursor = this.audienceCursor();
    if (!roomId || !this.hasMoreAudience() || this.audienceLoading()) {
      onDone?.({ ok: true });
      return;
    }
    const generation = this.sessionGeneration;
    this.audienceLoadingState.set(true);
    this.voiceRoomApi
      .getAudience(roomId, cursor)
      .pipe(
        finalize(() => {
          if (generation === this.sessionGeneration) this.audienceLoadingState.set(false);
        }),
      )
      .subscribe({
        next: (page) => {
          if (generation !== this.sessionGeneration || this.audienceCursor() !== cursor) {
            onDone?.({ ok: true });
            return;
          }
          this.cachePreviews(page.audiencePreview);
          this.audienceIdsState.update((ids): readonly string[] => {
            const existing = new Set(ids);
            return [
              ...ids,
              ...page.audiencePreview.map(({ userId }) => userId).filter((id) => !existing.has(id)),
            ];
          });
          this.audienceCursor.set(page.nextCursor);
          this.hasMoreAudienceState.set(page.hasMoreAudience);
          this.audienceLimit.update((limit): number => Math.max(limit, this.audienceIds().length));
          onDone?.({ ok: true });
        },
        error: (err: unknown) => {
          onDone?.({ ok: false, message: errorMessage(err, "Couldn't load more listeners.") });
        },
      });
  }

  claimStageSeat(onDone?: (res: ActionFeedback) => void): void {
    const id = this.roomId();
    if (!id) {
      onDone?.({ ok: false, message: "You're not in a room anymore." });
      return;
    }
    if (this.claimingSeatState()) return;
    const generation = this.sessionGeneration;
    const stage = this.stage();
    this.claimingSeatState.set(true);
    this.voiceRoomApi
      .claimStageSeat(id)
      .pipe(
        finalize(() => {
          if (generation === this.sessionGeneration) this.claimingSeatState.set(false);
        }),
      )
      .subscribe({
        next: (session) => {
          if (generation !== this.sessionGeneration) {
            onDone?.({ ok: false });
            return;
          }
          const myId = this.currentUserId();
          this.roleState.set(session.role);
          if (this.stage() === stage) {
            this.stageState.update((curr) => ({
              ...curr,
              speakers: session.room.speakers,
              handRaiseQueue: curr.handRaiseQueue.filter((userId) => userId !== myId),
            }));
          }
          if (myId) {
            this.settleUserOntoStage(myId);
          }
          if (!this.audio.canPublish()) {
            this.audio.connectSession({ ...session, isSelfMuted: true }, (connected) => {
              if (generation !== this.sessionGeneration) {
                onDone?.({ ok: false });
                return;
              }
              if (connected) {
                this.voiceRoomApi.updateSelfMute(id, true).subscribe({ error: () => undefined });
              }
              onDone?.(
                connected
                  ? { ok: true }
                  : { ok: false, message: "You're on stage, but audio didn't connect. Tap Retry audio." },
              );
            });
            return;
          }
          void this.audio.setMicrophone(false, true);
          this.voiceRoomApi.updateSelfMute(id, true).subscribe({ error: () => undefined });
          onDone?.({ ok: true });
        },
        error: (err: unknown) => {
          const { status, type } = this.readProblemInfo(err);
          const problem = classifyStageProblem(status, type);
          if (problem === 'stage-full') {
            onDone?.({
              ok: false,
              code: problem,
              message: 'The stage is full. Move a speaker off stage first.',
            });
            return;
          }
          if (problem === 'already-on-stage') {
            const myId = this.currentUserId();
            if (myId) this.settleUserOntoStage(myId);
            onDone?.({ ok: true, code: problem });
            return;
          }
          onDone?.({ ok: false, message: errorMessage(err, "Couldn't join the stage.") });
        },
      });
  }

  leaveStage(onDone?: (res: ActionFeedback) => void): void {
    if (this.leavingStageState()) return;
    const generation = this.sessionGeneration;
    this.leavingStageState.set(true);
    this.runRoomCommand(
      (id) => this.voiceRoomApi.leaveStageSeat(id),
      "Couldn't leave stage.",
      () => {
        if (generation === this.sessionGeneration) {
          void this.audio.setMicrophone(false);
        }
      },
      (res) => {
        if (generation === this.sessionGeneration) this.leavingStageState.set(false);
        onDone?.(res);
      },
    );
  }

  toggleHandRaised(onDone?: (res: ActionFeedback) => void, payload?: QueueJoinPayload): void {
    if (this.togglingHandState()) return;
    const generation = this.sessionGeneration;
    const wasRaised = this.handRaised();
    const myId = this.currentUserId();
    this.togglingHandState.set(true);
    this.runRoomCommand(
      (id) => (wasRaised ? this.voiceRoomApi.lowerHand(id) : this.voiceRoomApi.raiseHand(id, payload)),
      "Couldn't update your hand.",
      () => {
        if (generation !== this.sessionGeneration || !myId) return;
        this.stageState.update((curr) => {
          const nextQueue = wasRaised
            ? curr.handRaiseQueue.filter((uid) => uid !== myId)
            : curr.handRaiseQueue.includes(myId)
              ? curr.handRaiseQueue
              : [...curr.handRaiseQueue, myId];
          const queue = wasRaised
            ? (curr.queue ?? []).filter((e) => e.userId !== myId)
            : [
                ...(curr.queue ?? []).filter((e) => e.userId !== myId),
                {
                  userId: myId,
                  position: nextQueue.indexOf(myId) + 1,
                  intent: payload?.intent
                    ? (payload.intent.toUpperCase().replace('-', '_') as
                        | 'QUESTION'
                        | 'PRONUNCIATION'
                        | 'ONE_LINER')
                    : null,
                  requestedMode: payload?.requestedMode ?? 'STANDARD',
                  shareIntent: payload?.shareIntent ?? false,
                },
              ];
          return { ...curr, handRaiseQueue: nextQueue, queue };
        });
        this.syncRoomHandCount();
        // Only the raise is an event: lowering the hand ends the request.
        if (!wasRaised) {
          this.analytics.sendEvent('hand_raised', this.roomLanguageParam());
        }
      },
      (res) => {
        if (generation === this.sessionGeneration) this.togglingHandState.set(false);
        onDone?.(res);
      },
    );
  }

  dismissHandRaise(targetUserId: string, onDone?: (res: ActionFeedback) => void): void {
    const id = this.roomId();
    if (!id) {
      onDone?.({ ok: false, message: "You're not in a room anymore." });
      return;
    }
    if (this.pendingActionByUserState().has(targetUserId)) return;
    const generation = this.sessionGeneration;
    this.setUserPendingAction(targetUserId, 'decliningHand');
    this.clearUserError(targetUserId);
    this.voiceRoomApi
      .dismissHandRaise(id, targetUserId)
      .pipe(
        finalize(() => {
          if (generation === this.sessionGeneration) {
            this.setUserPendingAction(targetUserId, null);
          }
        }),
      )
      .subscribe({
        next: () => {
          if (generation !== this.sessionGeneration) {
            onDone?.({ ok: false });
            return;
          }
          this.stageState.update((curr) => ({
            ...curr,
            handRaiseQueue: curr.handRaiseQueue.filter((uid) => uid !== targetUserId),
          }));
          this.syncRoomHandCount();
          onDone?.({ ok: true });
        },
        error: (err: unknown) => {
          if (generation === this.sessionGeneration) {
            const { status, type } = this.readProblemInfo(err);
            const code = classifyStageProblem(status, type);
            if (code === 'not-in-room') {
              this.pruneDepartedUser(targetUserId);
            }
          }
          onDone?.({
            ok: false,
            message: errorMessage(err, "Couldn't dismiss the raised hand."),
          });
        },
      });
  }

  promoteToStage(targetUserId: string, onDone?: (res: ActionFeedback) => void): void {
    const id = this.roomId();
    if (!id) {
      onDone?.({ ok: false, message: "You're not in a room anymore." });
      return;
    }
    if (this.stageState().speakers.includes(targetUserId)) {
      this.settleUserOntoStage(targetUserId);
      onDone?.({ ok: true, code: 'already-on-stage' });
      return;
    }
    if (this.pendingActionByUserState().has(targetUserId)) return;
    if (this.isStageFull()) {
      onDone?.({
        ok: false,
        code: 'stage-full',
        message: 'The stage is full. Move a speaker off stage first.',
      });
      return;
    }
    const generation = this.sessionGeneration;
    this.setUserPendingAction(targetUserId, 'acceptingHand');
    this.clearUserError(targetUserId);
    this.voiceRoomApi
      .promoteSpeaker(id, targetUserId)
      .pipe(
        finalize(() => {
          if (generation === this.sessionGeneration) {
            this.setUserPendingAction(targetUserId, null);
          }
        }),
      )
      .subscribe({
        next: () => {
          if (generation !== this.sessionGeneration) {
            onDone?.({ ok: false });
            return;
          }
          this.settleUserOntoStage(targetUserId);
          onDone?.({ ok: true });
        },
        error: (err: unknown) => {
          if (generation === this.sessionGeneration) {
            const { status, type } = this.readProblemInfo(err);
            const code = classifyStageProblem(status, type);
            if (code === 'already-on-stage') {
              this.settleUserOntoStage(targetUserId);
              onDone?.({ ok: true, code });
              return;
            }
            if (code === 'not-in-room') {
              this.pruneDepartedUser(targetUserId);
              onDone?.({
                ok: false,
                code,
                message: "They aren't in the room anymore.",
              });
              return;
            }
            if (code === 'stage-full') {
              this.replacePendingInviteIds([]);
              const message = errorMessage(err, 'The stage is full. Move a speaker off stage first.');
              this.setUserError(targetUserId, { code, message });
              onDone?.({ ok: false, code, message });
              return;
            }
            const message = errorMessage(err, "Couldn't bring them to the stage.");
            this.setUserError(targetUserId, { code, message });
            onDone?.({ ok: false, code, message });
            return;
          }
          onDone?.({ ok: false, message: errorMessage(err, "Couldn't bring them to the stage.") });
        },
      });
  }

  inviteToStage(targetUserId: string, onDone?: (res: ActionFeedback) => void): void {
    const id = this.roomId();
    if (!id) {
      onDone?.({ ok: false, message: "You're not in a room anymore." });
      return;
    }
    if (this.stageState().speakers.includes(targetUserId)) {
      onDone?.({ ok: false, code: 'already-on-stage', message: "They're already on stage." });
      return;
    }
    if (
      this.pendingInviteIdsState().has(targetUserId) ||
      this.pendingActionByUserState().has(targetUserId)
    ) {
      onDone?.({
        ok: false,
        code: 'invite-already-pending',
        message: 'An invitation is already pending for them.',
      });
      return;
    }
    if (this.isStageFull()) {
      onDone?.({ ok: false, code: 'stage-full', message: 'The stage is full right now.' });
      return;
    }
    const generation = this.sessionGeneration;
    this.setUserPendingAction(targetUserId, 'inviting');
    this.clearUserError(targetUserId);
    this.voiceRoomApi
      .inviteToStage(id, targetUserId)
      .pipe(
        finalize(() => {
          if (generation === this.sessionGeneration) {
            this.setUserPendingAction(targetUserId, null);
          }
        }),
      )
      .subscribe({
        next: () => {
          if (generation !== this.sessionGeneration) {
            onDone?.({ ok: false });
            return;
          }
          this.updatePendingInviteId(targetUserId, true);
          this.analytics.sendEvent('room_invite_sent', this.roomLanguageParam());
          onDone?.({ ok: true });
        },
        error: (err: unknown) => {
          if (generation === this.sessionGeneration) {
            const { status, type } = this.readProblemInfo(err);
            const code = classifyStageProblem(status, type);
            if (code === 'invite-already-pending') {
              this.updatePendingInviteId(targetUserId, true);
            } else if (code === 'already-on-stage') {
              this.settleUserOntoStage(targetUserId);
            } else if (code === 'not-in-room') {
              this.pruneDepartedUser(targetUserId);
            } else if (code === 'stage-full') {
              this.replacePendingInviteIds([]);
            }
            const message = errorMessage(err, "Couldn't send the stage invitation.");
            onDone?.({ ok: false, code, message });
            return;
          }
          onDone?.({ ok: false, message: errorMessage(err, "Couldn't send the stage invitation.") });
        },
      });
  }

  cancelStageInvite(targetUserId: string, onDone?: (res: ActionFeedback) => void): void {
    const id = this.roomId();
    if (!id) {
      onDone?.({ ok: false, message: "You're not in a room anymore." });
      return;
    }
    if (this.pendingActionByUserState().has(targetUserId)) return;
    const generation = this.sessionGeneration;
    this.setUserPendingAction(targetUserId, 'cancellingInvite');
    this.clearUserError(targetUserId);
    this.voiceRoomApi
      .cancelStageInvite(id, targetUserId)
      .pipe(
        finalize(() => {
          if (generation === this.sessionGeneration) {
            this.setUserPendingAction(targetUserId, null);
          }
        }),
      )
      .subscribe({
        next: () => {
          if (generation !== this.sessionGeneration) {
            onDone?.({ ok: false });
            return;
          }
          this.updatePendingInviteId(targetUserId, false);
          onDone?.({ ok: true });
        },
        error: (err: unknown) => {
          if (generation === this.sessionGeneration) {
            const { status, type } = this.readProblemInfo(err);
            const code = classifyStageProblem(status, type);
            if (code === 'invite-not-found') {
              this.updatePendingInviteId(targetUserId, false);
            } else if (code === 'not-in-room') {
              this.pruneDepartedUser(targetUserId);
            }
            onDone?.({
              ok: false,
              code,
              message: errorMessage(err, "Couldn't cancel the stage invitation."),
            });
            return;
          }
          onDone?.({
            ok: false,
            message: errorMessage(err, "Couldn't cancel the stage invitation."),
          });
        },
      });
  }

  acceptStageInvite(onDone?: (res: ActionFeedback) => void): void {
    const id = this.roomId();
    if (!id) {
      onDone?.({ ok: false, message: "You're not in a room anymore." });
      return;
    }
    if (this.respondingInvite()) return;
    const generation = this.sessionGeneration;
    const myId = this.currentUserId();
    const stageBefore = this.stage();
    this.acceptingInviteState.set(true);
    if (myId) {
      this.setUserPendingAction(myId, 'acceptingInvite');
      this.clearUserError(myId);
    }
    this.voiceRoomApi
      .acceptStageInvite(id)
      .pipe(
        finalize(() => {
          if (generation === this.sessionGeneration) {
            this.acceptingInviteState.set(false);
            if (myId) this.setUserPendingAction(myId, null);
          }
        }),
      )
      .subscribe({
        next: (session) => {
          if (generation !== this.sessionGeneration) {
            onDone?.({ ok: false });
            return;
          }
          if (myId) {
            this.updatePendingInviteId(myId, false);
            this.updateHostMutedId(myId, false);
          }
          this.roleState.set(session.role);
          if (this.stage() === stageBefore) {
            this.stageState.set({
              speakers: session.room.speakers,
              handRaiseQueue: stageBefore.handRaiseQueue.filter((userId) => userId !== myId),
            });
          }
          if (myId) {
            this.audienceIdsState.update((ids) => ids.filter((uid) => uid !== myId));
          }
          this.syncRoomHandCount();
          if (!this.audio.canPublish()) {
            this.audio.connectSession({ ...session, isSelfMuted: true }, (connected) => {
              if (generation !== this.sessionGeneration) {
                onDone?.({ ok: false });
                return;
              }
              if (connected) {
                this.voiceRoomApi.updateSelfMute(id, true).subscribe({ error: () => undefined });
              }
              onDone?.(
                connected
                  ? { ok: true }
                  : { ok: false, message: "You're on stage, but audio didn't connect. Tap Retry audio." },
              );
            });
            return;
          }
          void this.audio.setMicrophone(false, true);
          this.voiceRoomApi.updateSelfMute(id, true).subscribe({ error: () => undefined });
          onDone?.({ ok: true });
        },
        error: (err: unknown) => {
          if (generation === this.sessionGeneration && myId) {
            const { status, type } = this.readProblemInfo(err);
            const code = classifyStageProblem(status, type);
            if (code === 'already-on-stage') {
              this.settleUserOntoStage(myId);
              onDone?.({ ok: true, code });
              return;
            }
            if (code === 'invite-not-found' || code === 'stage-full') {
              this.updatePendingInviteId(myId, false);
            }
            const message = errorMessage(err, "Couldn't accept the stage invitation.");
            if (code === 'unknown') {
              this.setUserError(myId, { code, message });
            }
            onDone?.({ ok: false, code, message });
            return;
          }
          onDone?.({
            ok: false,
            message: errorMessage(err, "Couldn't accept the stage invitation."),
          });
        },
      });
  }

  declineStageInvite(onDone?: (res: ActionFeedback) => void): void {
    const id = this.roomId();
    if (!id) {
      onDone?.({ ok: false, message: "You're not in a room anymore." });
      return;
    }
    if (this.respondingInvite()) return;
    const generation = this.sessionGeneration;
    const myId = this.currentUserId();
    this.decliningInviteState.set(true);
    if (myId) {
      this.setUserPendingAction(myId, 'decliningInvite');
      this.clearUserError(myId);
    }
    this.voiceRoomApi
      .declineStageInvite(id)
      .pipe(
        finalize(() => {
          if (generation === this.sessionGeneration) {
            this.decliningInviteState.set(false);
            if (myId) this.setUserPendingAction(myId, null);
          }
        }),
      )
      .subscribe({
        next: () => {
          if (generation !== this.sessionGeneration) {
            onDone?.({ ok: false });
            return;
          }
          if (myId) {
            this.updatePendingInviteId(myId, false);
          }
          onDone?.({ ok: true });
        },
        error: (err: unknown) => {
          if (generation === this.sessionGeneration && myId) {
            const { status, type } = this.readProblemInfo(err);
            const code = classifyStageProblem(status, type);
            if (code === 'invite-not-found') {
              this.updatePendingInviteId(myId, false);
            }
            onDone?.({
              ok: false,
              code,
              message: errorMessage(err, "Couldn't decline the stage invitation."),
            });
            return;
          }
          onDone?.({
            ok: false,
            message: errorMessage(err, "Couldn't decline the stage invitation."),
          });
        },
      });
  }

  setSpeakerHostMuted(
    targetUserId: string,
    muted: boolean,
    onDone?: (res: ActionFeedback) => void,
  ): void {
    const generation = this.sessionGeneration;
    this.runRoomCommand(
      (id) =>
        muted
          ? this.voiceRoomApi.muteSpeaker(id, targetUserId)
          : this.voiceRoomApi.unmuteSpeaker(id, targetUserId),
      muted ? "Couldn't mute speaker." : "Couldn't unmute speaker.",
      () => {
        if (generation !== this.sessionGeneration) return;
        this.updateHostMutedId(targetUserId, muted);
      },
      onDone,
    );
  }

  /** { language } for the current room, or no params when unknown. */
  private roomLanguageParam(): { language: string } | undefined {
    const language = this.room()?.targetLanguage?.trim();
    return language ? { language } : undefined;
  }

  /**
   * Quiz answers and completions are only knowable at reveal time: the
   * activity carries answerIndex and per-user outcomes once the round is
   * revealed, and the chain completes when the revealed last question has
   * no questions left. Called after every engagement update; each activity
   * id is reported once, so re-delivered updates never double-count, and a
   * reveal that arrives before its outcomes simply waits for the next one.
   */
  private trackQuizReveal(): void {
    const snapshot = this.engagementState();
    const activity = snapshot?.activity;
    if (!activity || activity.type !== 'QUIZ_ROUND' || activity.answerIndex == null) return;
    const myId = this.currentUserId();
    if (!myId) return;
    const myGuess = snapshot.myGuess;
    const outcome = activity.outcomes?.find((item) => item.userId === myId);
    const chain = activity.quizChain;
    const questionNumber = chain?.currentNumber ?? null;

    if (
      myGuess !== null &&
      myGuess !== undefined &&
      outcome &&
      !this.reportedQuizAnswerIds.has(activity.id)
    ) {
      this.reportedQuizAnswerIds.add(activity.id);
      if (this.reportedQuizAnswerIds.size > 200) {
        const oldest = this.reportedQuizAnswerIds.values().next().value;
        if (oldest !== undefined) this.reportedQuizAnswerIds.delete(oldest);
      }
      if (questionNumber !== null && questionNumber <= this.quizChainLastQuestion) {
        this.quizChainAnswered = 0;
        this.quizChainCorrect = 0;
      }
      if (questionNumber !== null) this.quizChainLastQuestion = questionNumber;
      this.quizChainAnswered += 1;
      if (outcome.correct) this.quizChainCorrect += 1;
      const seenAt = this.quizQuestionSeenAtMs.get(activity.id);
      const guessAt = this.quizGuessAtMs.get(activity.id);
      const responseSec =
        seenAt !== undefined && guessAt !== undefined && guessAt >= seenAt
          ? Math.min(3600, Math.round((guessAt - seenAt) / 1000))
          : null;
      try {
        this.analytics.sendEvent('quiz_answered', {
          ...(questionNumber !== null ? { question_number: questionNumber } : {}),
          correct: outcome.correct ? 1 : 0,
          ...(responseSec !== null ? { response_sec: responseSec } : {}),
        });
      } catch {
        // Analytics is best-effort; never break engagement updates.
      }
    }

    if (chain && chain.remainingCount === 0 && !this.reportedQuizCompletedIds.has(activity.id)) {
      this.reportedQuizCompletedIds.add(activity.id);
      if (this.reportedQuizCompletedIds.size > 200) {
        const oldest = this.reportedQuizCompletedIds.values().next().value;
        if (oldest !== undefined) this.reportedQuizCompletedIds.delete(oldest);
      }
      const category = chain.categoryLabel;
      const player = snapshot.gamification?.players?.find((item) => item.userId === myId);
      const score = player?.quizPoints ?? 0;
      const questionsTotal =
        questionNumber !== null && questionNumber > 0
          ? Math.min(200, questionNumber)
          : this.quizChainAnswered > 0
            ? this.quizChainAnswered
            : null;
      // Only claim a percentage when every question was answered here;
      // joining mid-chain would understate it.
      const scorePct =
        questionsTotal !== null && this.quizChainAnswered >= questionsTotal
          ? Math.min(100, Math.max(0, Math.round((100 * this.quizChainCorrect) / questionsTotal)))
          : null;
      try {
        this.analytics.sendEvent('quiz_completed', {
          score,
          quiz_category: category,
          ...(questionsTotal !== null ? { questions_total: questionsTotal } : {}),
          ...(scorePct !== null ? { score_pct: scorePct } : {}),
        });
      } catch {
        // Analytics is best-effort.
      }
      this.quizChainAnswered = 0;
      this.quizChainCorrect = 0;
      this.quizChainLastQuestion = 0;
      this.analytics.sendEvent('post_score', { score, level: category });
      this.analytics.sendEvent('level_end', {
        level_name: category,
        success: outcome?.correct ? 1 : 0,
      });
    }
  }

  applyEngagementUpdate(update: EngagementUpdate): void {
    this.engagementState.update((previous) => {
      const current: EngagementSnapshot = previous ?? {
        revision: 0,
        serverNow: update.serverNow,
        microMicEnabled: false,
      };
      if (update.revision < current.revision) return current;
      const hasActivity = Object.hasOwn(update, 'activity');
      const hasPoll = Object.hasOwn(update, 'poll');
      const activityChanged = hasActivity && (update.activity?.id ?? null) !== (current.activity?.id ?? null);
      const pollChanged = hasPoll && (update.poll?.id ?? null) !== (current.poll?.id ?? null);
      return {
        ...current,
        revision: update.revision,
        serverNow: update.serverNow,
        ...(hasActivity ? { activity: update.activity ?? null } : {}),
        ...(hasPoll ? { poll: update.poll ?? null } : {}),
        ...(Object.hasOwn(update, 'gamification')
          ? { gamification: update.gamification ?? null }
          : {}),
        progressEvents: update.progressEvents ?? [],
        ...(activityChanged ? { myGuess: null } : {}),
        ...(pollChanged ? { myPollVote: null } : {}),
        ...(update.microMicEnabled !== undefined && update.microMicEnabled !== null
          ? { microMicEnabled: update.microMicEnabled }
          : {}),
      };
    });
    const activity = this.engagementState()?.activity;
    if (activity?.type === 'QUIZ_ROUND' && !this.quizQuestionSeenAtMs.has(activity.id)) {
      this.quizQuestionSeenAtMs.set(activity.id, Date.now());
      if (this.quizQuestionSeenAtMs.size > 200) {
        const oldest = this.quizQuestionSeenAtMs.keys().next().value;
        if (oldest !== undefined) this.quizQuestionSeenAtMs.delete(oldest);
      }
    }
    this.trackQuizReveal();
  }

  setMyActivityGuess(guess: number | null): void {
    if (guess !== null) {
      const activity = this.engagementState()?.activity;
      if (activity?.type === 'QUIZ_ROUND' && !this.quizGuessAtMs.has(activity.id)) {
        this.quizGuessAtMs.set(activity.id, Date.now());
        if (this.quizGuessAtMs.size > 200) {
          const oldest = this.quizGuessAtMs.keys().next().value;
          if (oldest !== undefined) this.quizGuessAtMs.delete(oldest);
        }
      }
    }
    this.engagementState.update((state) => state ? { ...state, myGuess: guess } : state);
  }

  setMyPollVote(vote: PollChoice): void {
    this.engagementState.update((state) => state ? { ...state, myPollVote: vote } : state);
  }

  clearMicInvite(): void {
    this.activeMicInviteState.set(null);
  }

  applyRoomRealtimeEvent(event: RoomRealtimeEvent): void {
    switch (event.type) {
      case 'ACTIVITY_UPDATED':
      case 'ACTIVITY_REVEALED':
      case 'POLL_OPENED':
      case 'POLL_UPDATED':
      case 'POLL_CLOSED':
      case 'MICRO_MIC_UPDATED': {
        if (event.engagement) this.applyEngagementUpdate(event.engagement);
        return;
      }
      case 'ACTIVITY_CLEARED': {
        const update = event.engagement;
        const current = this.engagementState();
        if (update && current && update.revision < current.revision) return;
        if (update) this.applyEngagementUpdate(update);
        this.engagementState.update((state) => {
          const snapshot: EngagementSnapshot = state ?? {
            revision: update?.revision ?? 0,
            serverNow: update?.serverNow ?? Date.now(),
            microMicEnabled: update?.microMicEnabled ?? false,
          };
          return {
            ...snapshot,
            revision: update?.revision ?? snapshot.revision,
            serverNow: update?.serverNow ?? snapshot.serverNow,
            activity: null,
            myGuess: null,
          };
        });
        return;
      }
      case 'MIC_INVITE': {
        this.activeMicInviteState.set(event.engagement?.invite ?? null);
        return;
      }
      case 'MIC_INVITE_DECLINED': {
        if (this.canModerate()) this.pushInviteNotification('declined', 'A listener declined the mic invitation.');
        return;
      }
      case 'STAGE_UPDATED':
      case 'HAND_LOWERED': {
        this.applyStageEventPayload(event.stage, event.timestamp);
        return;
      }
      case 'HAND_RAISED': {
        this.applyStageEventPayload(event.stage, event.timestamp, true);
        return;
      }
      case 'HAND_RAISE_APPROVED': {
        if (event.stage) {
          this.applyStageEventPayload(event.stage, event.timestamp);
        }
        return;
      }
      case 'STAGE_INVITED': {
        if (event.stage) {
          this.applyStageEventPayload(event.stage, event.timestamp);
        } else if (event.targetUserId) {
          this.updatePendingInviteId(event.targetUserId, true);
          this.resolveMissingUsers([event.targetUserId]);
        }
        return;
      }
      case 'STAGE_INVITE_DECLINED': {
        const myId = this.currentUserId();
        const targetId = event.targetUserId;
        if (event.stage) {
          this.applyStageEventPayload(event.stage, event.timestamp);
        } else if (targetId) {
          this.updatePendingInviteId(targetId, false);
        }
        if (this.canModerate() && targetId && targetId !== myId) {
          const name = this.resolveDisplayName(targetId, 'Listener');
          this.pushInviteNotification('declined', `${name} declined the stage invitation.`);
        }
        return;
      }
      case 'STAGE_INVITE_CANCELLED': {
        const myId = this.currentUserId();
        const targetId = event.targetUserId;
        const wasMyInvitePending = Boolean(
          myId && targetId === myId && this.pendingInviteIdsState().has(myId),
        );
        if (event.stage) {
          this.applyStageEventPayload(event.stage, event.timestamp);
        } else if (targetId) {
          this.updatePendingInviteId(targetId, false);
        }
        if (wasMyInvitePending) {
          this.pushInviteNotification(
            'cancelled',
            this.isStageFull()
              ? 'Your stage invitation was cancelled because the stage is full.'
              : 'Your stage invitation was cancelled.',
          );
        }
        return;
      }
      case 'STAGE_INVITE_EXPIRED': {
        const myId = this.currentUserId();
        const targetId = event.targetUserId;
        const wasMyInvitePending = Boolean(
          myId && targetId === myId && this.pendingInviteIdsState().has(myId),
        );
        if (event.stage) {
          this.applyStageEventPayload(event.stage, event.timestamp);
        } else if (targetId) {
          this.updatePendingInviteId(targetId, false);
        }
        if (wasMyInvitePending) {
          this.pushInviteNotification('expired', 'Your stage invitation expired.');
        } else if (this.canModerate() && targetId && targetId !== myId) {
          const name = this.resolveDisplayName(targetId, 'Listener');
          this.pushInviteNotification('expired', `The stage invitation to ${name} expired.`);
        }
        return;
      }
      case 'SPEAKER_MUTED': {
        const userId = event.targetUserId;
        if (!userId) return;
        this.updateHostMutedId(userId, true);
        if (userId === this.currentUserId()) {
          this.audio.applyHostMute(true);
        }
        return;
      }
      case 'SPEAKER_UNMUTED': {
        const userId = event.targetUserId;
        if (!userId) return;
        this.updateHostMutedId(userId, false);
        if (userId === this.currentUserId()) {
          this.audio.applyHostMute(false);
        }
        return;
      }
      case 'PRESENCE_CHANGED': {
        const presence = event.presence;
        if (!presence) return;
        const speakers = new Set(this.stage().speakers);
        const connected = this.audio.connectedParticipants();
        const leftSet = new Set(presence.left.filter((uid) => !connected.has(uid)));
        if (presence.audienceCount !== undefined && connected.size === 0)
          this.audienceCountState.set(presence.audienceCount);

        let prunedHandCount = this.stage().handRaiseQueue.length;
        if (leftSet.size > 0) {
          const nextQueue = pruneHandRaiseQueue(this.stage().handRaiseQueue, leftSet, speakers);
          prunedHandCount = nextQueue.length;
          if (nextQueue !== this.stage().handRaiseQueue) {
            this.stageState.update((curr) => ({ ...curr, handRaiseQueue: nextQueue }));
          }
          this.hostMutedIdsState.update((prev) => {
            let changed = false;
            const next = new Set(prev);
            for (const uid of leftSet) {
              if (next.delete(uid)) changed = true;
            }
            return changed ? next : prev;
          });
          for (const uid of leftSet) {
            this.clearGraceLease(uid);
          }
          const remainingInvites = [...this.pendingInviteIdsState()].filter(
            (uid) => !leftSet.has(uid),
          );
          if (remainingInvites.length !== this.pendingInviteIdsState().size) {
            this.replacePendingInviteIds(remainingInvites);
          }
          for (const uid of leftSet) {
            this.setUserPendingAction(uid, null);
            this.clearUserError(uid);
          }
        }

        this.roomState.update((curr): VoiceRoomDto | null =>
          curr
            ? {
                ...curr,
                participantCount: presence.participantCount,
                handRaiseCount: prunedHandCount,
              }
            : curr,
        );
        const kept = this.audienceIds().filter((uid) => !leftSet.has(uid) && !speakers.has(uid));
        const existingIds = new Set(kept);
        const additions = presence.joined.filter(
          (uid) => !existingIds.has(uid) && !speakers.has(uid),
        );
        const nextAudience = [...kept, ...additions].slice(0, this.audienceLimit());
        this.audienceIdsState.set(nextAudience);
        const addedVisible = nextAudience.slice(kept.length);
        if (addedVisible.length > 0) this.resolveMissingUsers(addedVisible);
        return;
      }
      case 'ROOM_UPDATED': {
        const settings = event.settings;
        if (!settings) return;
        const previousHostId = this.hostId();
        const nextHostId = settings.hostId;
        if (nextHostId === this.currentUserId()) this.roleState.set('HOST');
        else if (nextHostId && this.isHost()) {
          this.roleState.set(
            this.stage().speakers.includes(this.currentUserId()) ? 'SPEAKER' : 'LISTENER',
          );
        }
        this.roomState.update((curr): VoiceRoomDto | null =>
          curr
            ? {
                ...curr,
                title: settings.title,
                topic: settings.topic ?? '',
                maxStageSeats: settings.maxStageSeats,
                ...(nextHostId ? { hostId: nextHostId } : {}),
              }
            : curr,
        );
        if (nextHostId && nextHostId !== previousHostId) {
          this.clearStageRequestForUser(nextHostId);
        }
        return;
      }
      case 'REACTIONS': {
        for (const item of event.reactions ?? []) {
          if (isBackendReaction(item.reaction)) {
            const reactorName =
              item.userId === this.currentUserId()
                ? 'You'
                : this.resolveDisplayName(item.userId, 'Listener');
            this.flashStageReaction(item.userId, emojiForReaction(item.reaction), reactorName);
          }
        }
        return;
      }
      case 'PARTICIPANT_PROFILE_UPDATED':
        if (event.profileUpdate) {
          this.identity.updateCachedProfile(event.profileUpdate.userId, {
            avatarUrl: event.profileUpdate.avatarUrl,
            displayName: event.profileUpdate.displayName,
          });
        }
        return;
      case 'SPEAKER_RECONNECTING': {
        const userId = event.targetUserId;
        if (userId) {
          const expireAtMs = computeGraceLeaseExpiryMs(
            event.expiresAt,
            Date.now(),
            DEFAULT_SPEAKER_LEASE_MS,
          );
          this.setGraceLease(userId, expireAtMs);
        }
        return;
      }
      case 'SPEAKER_RECONNECTED': {
        const userId = event.targetUserId;
        if (userId) {
          this.clearGraceLease(userId);
        }
        return;
      }
      case 'COMMENT_PINNED':
      case 'COMMENT_UNPINNED':
        return;
      case 'HOST_RECONNECTING': {
        this.hostReconnectingState.set(true);
        const expireAtMs = computeGraceLeaseExpiryMs(
          event.expiresAt,
          Date.now(),
          DEFAULT_HOST_LEASE_MS,
        );
        this.scheduleHostGraceLeaseExpiry(expireAtMs);
        const hostId = this.hostId();
        if (hostId && (this.stage().speakers.includes(hostId) || this.speakers().some((s) => s.id === hostId))) {
          this.setGraceLease(hostId, expireAtMs);
        }
        return;
      }
      case 'HOST_RECONNECTED': {
        this.clearHostGraceLeaseTimer();
        this.hostReconnectingState.set(false);
        const hostId = this.hostId();
        if (hostId) {
          this.clearGraceLease(hostId);
        }
        return;
      }
      case 'HOST_TRANSFERRED': {
        this.clearHostGraceLeaseTimer();
        this.hostReconnectingState.set(false);
        const newHostId = event.targetUserId;
        if (newHostId) {
          this.roomState.update((curr) => (curr ? { ...curr, hostId: newHostId } : curr));
          this.moderatorIdsState.update((prev) => {
            if (!prev.has(newHostId)) return prev;
            const next = new Set(prev);
            next.delete(newHostId);
            return next;
          });
          if (newHostId === this.currentUserId()) {
            this.roleState.set('HOST');
          } else if (this.roleState() === 'HOST') {
            this.roleState.set(
              this.stage().speakers.includes(this.currentUserId()) ? 'SPEAKER' : 'LISTENER',
            );
          }
          this.clearStageRequestForUser(newHostId);
        }
        return;
      }
      case 'MODERATOR_ASSIGNED': {
        const targetId = event.targetUserId;
        if (targetId) {
          this.moderatorIdsState.update((prev) => new Set(prev).add(targetId));
        }
        return;
      }
      case 'MODERATOR_REVOKED': {
        const targetId = event.targetUserId;
        if (targetId) {
          this.moderatorIdsState.update((prev) => {
            if (!prev.has(targetId)) return prev;
            const next = new Set(prev);
            next.delete(targetId);
            return next;
          });
        }
        return;
      }
      case 'ROOM_IDLE_WARNING':
        if (this.isHost()) {
          this.idleWarningState.set(true);
        }
        return;
      case 'ROOM_CLOSED_HOST_ABSENT':
        return;
    }
  }

  reset(): void {
    this.sessionGeneration++;
    this.engagementState.set(null);
    this.activeMicInviteState.set(null);
    this.audienceLoadingState.set(false);
    this.claimingSeatState.set(false);
    this.leavingStageState.set(false);
    this.togglingHandState.set(false);
    this.acceptingInviteState.set(false);
    this.decliningInviteState.set(false);
    this.latestInviteNotificationState.set(null);
    this.inviteIdByUserState.set(new Map());
    this.inviteDetailsByUserState.set(new Map());
    this.pendingActionByUserState.set(new Map());
    this.errorByUserState.set(new Map());
    this.clearAllGraceLeases();
    this.clearReactionTimers();
    this.stageReactionsState.set([]);
    this.hostReconnectingState.set(false);
    this.idleWarningState.set(false);
    this.moderatorIdsState.set(new Set());
    this.hostMutedIdsState.set(new Set());
    this.pendingInviteIdsState.set(new Set());
    this.roleState.set('LISTENER');
    this.roomState.set(null);
    this.audienceIdsState.set([]);
    this.audienceCountState.set(0);
    this.audienceCursor.set(null);
    this.hasMoreAudienceState.set(false);
    this.audienceLimit.set(AUDIENCE_INITIAL_LIMIT);
    this.stageState.set({ speakers: [], handRaiseQueue: [] });
    this.lastStageEventAt = 0;
  }

  private applyStageEventPayload(
    nextStage: StageDto | null | undefined,
    timestamp?: string,
    alertOnNewHands = false,
  ): void {
    if (!nextStage) return;
    const at = timestamp ? Date.parse(timestamp) : NaN;
    if (Number.isFinite(at) && at < this.lastStageEventAt) return;
    if (Number.isFinite(at)) this.lastStageEventAt = at;

    const wasHost = this.isHost();
    const previousQueue = new Set(this.stageState().handRaiseQueue);
    const prevSpeakers = this.stage().speakers;
    const prevSpeakerSet = new Set(prevSpeakers);
    const nextSpeakerSet = new Set(nextStage.speakers);
    const myId = this.currentUserId();
    const wasMyInvitePending = Boolean(
      myId && !prevSpeakerSet.has(myId) && this.pendingInviteIdsState().has(myId),
    );
    const wasMyHandRaised = Boolean(myId && this.stageState().handRaiseQueue.includes(myId));
    const hostId = this.hostId();
    const excludeFromRequests = new Set(nextStage.speakers);
    if (hostId) excludeFromRequests.add(hostId);
    const prunedQueue = pruneHandRaiseQueue(nextStage.handRaiseQueue, new Set(), excludeFromRequests);
    const pendingInvites = (nextStage.pendingInvites ?? []).filter(
      (id) => !excludeFromRequests.has(id),
    );
    const pendingInviteDetails = nextStage.pendingInviteDetails?.filter(
      (d) => !excludeFromRequests.has(d.userId),
    );
    const normalizedStage: StageDto = {
      ...nextStage,
      handRaiseQueue: prunedQueue,
      queue: (nextStage.queue ?? [])
        .filter((e) => prunedQueue.includes(e.userId))
        .map((e) => ({ ...e, position: prunedQueue.indexOf(e.userId) + 1 })),
      ...(pendingInvites.length > 0 ? { pendingInvites } : {}),
      ...(pendingInviteDetails && pendingInviteDetails.length > 0 ? { pendingInviteDetails } : {}),
    };
    const newlyRaisedHands = normalizedStage.handRaiseQueue.filter((id) => !previousQueue.has(id));
    const demoted = prevSpeakers.filter((id) => !nextSpeakerSet.has(id));
    const promotedCount = nextStage.speakers.filter((id) => !prevSpeakerSet.has(id)).length;

    this.stageState.set(normalizedStage);
    const activeRoomId = this.roomId();
    if (
      alertOnNewHands &&
      wasHost &&
      this.audio.status() === 'connected' &&
      activeRoomId &&
      newlyRaisedHands.length > 0
    ) {
      this.handRaiseAlert.notify(newlyRaisedHands.length);
    }
    this.replacePendingInviteIds(pendingInvites, pendingInviteDetails);
    for (const leasedId of [...this.graceLeaseExpiresAtState().keys()]) {
      if (!nextSpeakerSet.has(leasedId)) {
        this.clearGraceLease(leasedId);
      }
    }
    if (wasMyInvitePending && myId && nextSpeakerSet.has(myId) && !this.acceptingInviteState()) {
      this.pushInviteNotification(
        'settled',
        wasMyHandRaised
          ? "Hand accepted — you're on stage."
          : "You're on stage now.",
      );
    }
    if (nextStage.moderators) {
      this.moderatorIdsState.set(new Set(nextStage.moderators));
    }
    if (nextStage.hostMuted) {
      this.hostMutedIdsState.set(
        new Set(nextStage.hostMuted.filter((id) => nextSpeakerSet.has(id))),
      );
    } else {
      this.hostMutedIdsState.update((prev) => {
        const kept = new Set([...prev].filter((id) => nextSpeakerSet.has(id)));
        return kept.size === prev.size ? prev : kept;
      });
    }
    if (!this.isHost()) {
      const onStage = nextSpeakerSet.has(this.currentUserId());
      this.roleState.set(onStage ? 'SPEAKER' : 'LISTENER');
      if (!onStage) {
        void this.audio.setMicrophone(false, false);
      }
    }
    if (demoted.length > 0 || promotedCount > 0) {
      this.audienceIdsState.update((ids) => {
        const kept = ids.filter((id) => !nextSpeakerSet.has(id));
        const seen = new Set(kept);
        const added = demoted.filter((id) => !seen.has(id));
        return [...kept, ...added].slice(0, this.audienceLimit());
      });
      this.audienceCountState.update((count) =>
        Math.max(0, count - promotedCount + demoted.length),
      );
    }
    this.roomState.update((room): VoiceRoomDto | null =>
      room
        ? {
            ...room,
            speakers: normalizedStage.speakers,
            handRaiseCount: prunedQueue.length,
          }
        : null,
    );
    const inviterIds = (pendingInviteDetails ?? [])
      .map((d) => d.inviterId)
      .filter((uid): uid is string => Boolean(uid));
    this.resolveMissingUsers([
      ...normalizedStage.speakers,
      ...prunedQueue,
      ...pendingInvites,
      ...inviterIds,
      ...demoted,
    ]);
  }

  private readProblemInfo(err: unknown): { status?: number; type?: string } {
    if (err instanceof ApiError) {
      return { status: err.status, type: err.type };
    }
    if (typeof err !== 'object' || err === null) return {};
    const status = Reflect.get(err, 'status');
    const body = Reflect.get(err, 'error');
    const type =
      typeof body === 'object' && body !== null ? Reflect.get(body, 'type') : undefined;
    return {
      status: typeof status === 'number' ? status : undefined,
      type: typeof type === 'string' ? type : undefined,
    };
  }

  private replacePendingInviteIds(
    userIds: readonly string[],
    details?: readonly StageInviteInfoDto[],
  ): void {
    const nextSet = new Set(userIds);
    this.pendingInviteIdsState.set(nextSet);

    const prevDetails = this.inviteDetailsByUserState();
    const nextDetails = new Map<string, StageInviteInfoDto>();
    if (details !== undefined) {
      for (const item of details) {
        if (nextSet.has(item.userId)) {
          nextDetails.set(item.userId, item);
        }
      }
    } else {
      for (const uid of nextSet) {
        const existingDetail = prevDetails.get(uid);
        if (existingDetail) {
          nextDetails.set(uid, existingDetail);
        }
      }
    }
    this.inviteDetailsByUserState.set(nextDetails);

    this.inviteIdByUserState.update((prev): ReadonlyMap<string, string> => {
      const roomKey = this.roomId() ?? 'room';
      let changed = prev.size !== nextSet.size;
      const next = new Map<string, string>();
      for (const uid of nextSet) {
        const serverInviteId = nextDetails.get(uid)?.inviteId?.trim();
        const existing = prev.get(uid);
        const resolved = serverInviteId || existing || `${roomKey}:${uid}:${++this.inviteIdSeq}`;
        if (resolved !== existing) {
          changed = true;
        }
        next.set(uid, resolved);
      }
      return changed ? next : prev;
    });
  }

  private updatePendingInviteId(userId: string, pending: boolean): void {
    const current = this.pendingInviteIdsState();
    if (pending && current.has(userId)) return;
    if (!pending && !current.has(userId)) return;
    const next = new Set(current);
    if (pending) {
      next.add(userId);
    } else {
      next.delete(userId);
    }
    this.replacePendingInviteIds([...next]);
  }

  private settleUserOntoStage(targetUserId: string): void {
    this.updateHostMutedId(targetUserId, false);
    this.updatePendingInviteId(targetUserId, false);
    this.clearUserError(targetUserId);
    this.stageState.update((curr) => {
      const speakers = curr.speakers.includes(targetUserId)
        ? curr.speakers
        : [...curr.speakers, targetUserId];
      const handRaiseQueue = curr.handRaiseQueue.filter((uid) => uid !== targetUserId);
      const pendingInvites = curr.pendingInvites?.filter((uid) => uid !== targetUserId);
      return {
        ...curr,
        speakers,
        handRaiseQueue,
        ...(pendingInvites && pendingInvites.length > 0
          ? { pendingInvites }
          : { pendingInvites: undefined }),
      };
    });
    this.audienceIdsState.update((ids) => ids.filter((uid) => uid !== targetUserId));
    this.syncRoomHandCount();
  }

  private pruneDepartedUser(targetUserId: string): void {
    this.clearStageRequestForUser(targetUserId);
    this.audienceIdsState.update((ids) => ids.filter((uid) => uid !== targetUserId));
  }

  private clearStageRequestForUser(targetUserId: string): void {
    this.updatePendingInviteId(targetUserId, false);
    this.setUserPendingAction(targetUserId, null);
    this.clearUserError(targetUserId);
    this.stageState.update((curr) => {
      const nextQueue = curr.handRaiseQueue.filter((uid) => uid !== targetUserId);
      const nextInvites = curr.pendingInvites?.filter((uid) => uid !== targetUserId);
      if (
        nextQueue.length === curr.handRaiseQueue.length &&
        (nextInvites?.length ?? 0) === (curr.pendingInvites?.length ?? 0)
      ) {
        return curr;
      }
      return {
        ...curr,
        handRaiseQueue: nextQueue,
        ...(nextInvites && nextInvites.length > 0
          ? { pendingInvites: nextInvites }
          : { pendingInvites: undefined }),
      };
    });
    this.syncRoomHandCount();
  }

  private setUserPendingAction(
    userId: string,
    action: StageRequestPendingAction | null,
  ): void {
    this.pendingActionByUserState.update((prev): ReadonlyMap<string, StageRequestPendingAction> => {
      if (action === null) {
        if (!prev.has(userId)) return prev;
        const next = new Map(prev);
        next.delete(userId);
        return next;
      }
      if (prev.get(userId) === action) return prev;
      const next = new Map(prev);
      next.set(userId, action);
      return next;
    });
  }

  private setUserError(userId: string, error: StageRequestError): void {
    this.errorByUserState.update((prev): ReadonlyMap<string, StageRequestError> => {
      const next = new Map(prev);
      next.set(userId, error);
      return next;
    });
  }

  private clearUserError(userId: string): void {
    this.errorByUserState.update((prev): ReadonlyMap<string, StageRequestError> => {
      if (!prev.has(userId)) return prev;
      const next = new Map(prev);
      next.delete(userId);
      return next;
    });
  }

  private pushInviteNotification(
    kind: StageInviteNotification['kind'],
    message: string,
  ): void {
    this.latestInviteNotificationState.set({
      id: `stage-invite-${++this.inviteNotificationSeq}`,
      kind,
      message,
    });
  }

  private updateHostMutedId(userId: string, muted: boolean): void {
    this.hostMutedIdsState.update((prev): ReadonlySet<string> => {
      if (muted) {
        if (prev.has(userId)) return prev;
        return new Set(prev).add(userId);
      }
      if (!prev.has(userId)) return prev;
      const next = new Set(prev);
      next.delete(userId);
      return next;
    });
  }

  private syncRoomHandCount(): void {
    const count = this.stageState().handRaiseQueue.length;
    this.roomState.update((room): VoiceRoomDto | null =>
      room ? { ...room, handRaiseCount: count } : null,
    );
  }

  private applySnapshotAudience(snapshot: RoomJoinSnapshot): void {
    this.audienceIdsState.set(snapshot.audience.audiencePreview.map(({ userId }) => userId));
    this.audienceCountState.set(snapshot.audienceCount);
    this.audienceCursor.set(snapshot.audience.nextCursor);
    this.hasMoreAudienceState.set(snapshot.audience.hasMoreAudience);
    this.audienceLimit.set(AUDIENCE_INITIAL_LIMIT);
  }

  private cachePreviews(previews: readonly ParticipantPreview[]): void {
    const summaries = previewUserSummaries(previews, this.identity.userDirectory());
    this.identity.mergeUserSummaries(summaries);
  }

  private resolveParticipantCard(userId: string, fallback: 'Speaker' | 'Listener') {
    const name = this.resolveDisplayName(userId, fallback);
    return {
      id: userId,
      avatarUrl: this.resolveAvatarUrl(userId),
      name,
      initial: (name.trim()[0] ?? fallback.charAt(0)).toUpperCase(),
      chipClass: avatarChipClassFor(userId),
    };
  }

  dismissIdleWarning(): void {
    this.idleWarningState.set(false);
  }

  private flashStageReaction(userId: string, emoji: string, reactorName: string): void {
    const id = ++this.nextReactionId;
    const current = this.stageReactionsState();
    const existing = current.find((item) => item.userId === userId && item.emoji === emoji);

    let next: readonly StageReaction[];
    if (existing) {
      this.clearReactionTimer(existing.id);
      const updated: StageReaction = {
        ...existing,
        id,
        reactorName,
        count: existing.count + 1,
      };
      next = [...current.filter((item) => item.id !== existing.id), updated];
    } else {
      const created: StageReaction = {
        id,
        userId,
        emoji,
        reactorName,
        count: 1,
        lane: this.nextReactionLane++ % 4,
      };
      const combined = [...current, created];
      if (combined.length > 4) {
        const evicted = combined[0];
        if (evicted) this.clearReactionTimer(evicted.id);
        next = combined.slice(combined.length - 4);
      } else {
        next = combined;
      }
    }

    this.stageReactionsState.set(next);
    const timer = setTimeout(() => {
      this.reactionTimers.delete(id);
      this.stageReactionsState.update((list) => list.filter((item) => item.id !== id));
    }, 2400);
    this.reactionTimers.set(id, timer);
  }

  private clearReactionTimer(id: number): void {
    const timer = this.reactionTimers.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.reactionTimers.delete(id);
    }
  }

  private clearReactionTimers(): void {
    for (const timer of this.reactionTimers.values()) {
      clearTimeout(timer);
    }
    this.reactionTimers.clear();
  }

  private handleLiveKitParticipantsSnapshot(
    participants: readonly LiveKitParticipantPresence[],
  ): void {
    const humans = participants.filter(
      (p) => Boolean(p.identity.trim()) && isHumanParticipantKind(p.kind),
    );
    this.syncLiveKitProfilesToDirectory(humans);
    const currentHostId = this.room()?.hostId ?? null;
    for (const participant of humans) {
      this.clearGraceLease(participant.identity);
      if (currentHostId && participant.identity === currentHostId) {
        this.clearHostGraceLeaseTimer();
        this.hostReconnectingState.set(false);
      }
      this.syncLiveKitParticipantMetadata(participant);
    }
  }

  private handleLiveKitParticipantConnected(participant: LiveKitParticipantPresence): void {
    if (!participant.identity.trim() || !isHumanParticipantKind(participant.kind)) return;
    this.clearGraceLease(participant.identity);
    if (participant.identity === this.hostId()) {
      this.clearHostGraceLeaseTimer();
      this.hostReconnectingState.set(false);
    }
    this.syncLiveKitProfilesToDirectory([participant]);
    this.syncLiveKitParticipantMetadata(participant);
  }

  private handleLiveKitParticipantUpdated(participant: LiveKitParticipantPresence): void {
    if (!participant.identity.trim() || !isHumanParticipantKind(participant.kind)) return;
    this.syncLiveKitProfilesToDirectory([participant]);
    this.syncLiveKitParticipantMetadata(participant);
  }

  private syncLiveKitProfilesToDirectory(
    participants: readonly LiveKitParticipantPresence[],
  ): void {
    const summaries = liveKitUserSummaries(participants, this.identity.userDirectory());
    if (summaries.length > 0) {
      this.identity.mergeUserSummaries(summaries);
    }
  }

  private syncLiveKitParticipantMetadata(participant: LiveKitParticipantPresence): void {
    const uid = participant.identity;
    const myId = this.currentUserId();

    if (participant.authority === 'HOST') {
      if (this.room()?.hostId !== uid) {
        this.roomState.update((room) => (room ? { ...room, hostId: uid } : room));
        this.clearStageRequestForUser(uid);
      }
      this.moderatorIdsState.update((prev) => {
        if (!prev.has(uid)) return prev;
        const next = new Set(prev);
        next.delete(uid);
        return next;
      });
      if (uid === myId) {
        this.roleState.set('HOST');
      }
    } else if (participant.authority === 'MODERATOR') {
      this.moderatorIdsState.update((prev) => (prev.has(uid) ? prev : new Set(prev).add(uid)));
      if (uid === myId && this.roleState() === 'HOST') {
        this.roleState.set(participant.position === 'ON_STAGE' ? 'SPEAKER' : 'LISTENER');
      }
    } else if (participant.authority === 'MEMBER') {
      this.moderatorIdsState.update((prev) => {
        if (!prev.has(uid)) return prev;
        const next = new Set(prev);
        next.delete(uid);
        return next;
      });
      if (uid === myId) {
        this.roleState.set(participant.position === 'ON_STAGE' ? 'SPEAKER' : 'LISTENER');
      }
    }

    if (participant.position === 'ON_STAGE') {
      const wasPendingInvite = Boolean(
        uid === myId && this.pendingInviteIdsState().has(uid) && !this.acceptingInviteState(),
      );
      const wasHandRaised = Boolean(
        uid === myId && this.stageState().handRaiseQueue.includes(uid),
      );
      this.clearStageRequestForUser(uid);
      if (wasPendingInvite) {
        this.pushInviteNotification(
          'settled',
          wasHandRaised
            ? "Hand accepted — you're on stage."
            : "You're on stage now.",
        );
      }
    } else if (participant.position === 'AUDIENCE' || participant.position === 'QUEUED') {
      this.updateHostMutedId(uid, false);
      if (uid === myId && participant.authority !== 'HOST') {
        this.roleState.set('LISTENER');
      }
      if (participant.position === 'AUDIENCE') {
        this.stageState.update((curr) =>
          curr.handRaiseQueue.includes(uid)
            ? { ...curr, handRaiseQueue: curr.handRaiseQueue.filter((id) => id !== uid) }
            : curr,
        );
      } else if (participant.position === 'QUEUED') {
        this.stageState.update((curr) =>
          curr.handRaiseQueue.includes(uid)
            ? curr
            : { ...curr, handRaiseQueue: [...curr.handRaiseQueue, uid] },
        );
      }
    }
  }

  private syncSnapshotGraceLeases(speakers: readonly ParticipantPreview[]): void {
    const connected = this.audio.connectedParticipants();
    const reconnectingSet = new Set(
      speakers.filter((s) => s.isReconnecting && !connected.has(s.userId)).map((s) => s.userId),
    );
    for (const existingId of [...this.graceLeaseExpiresAtState().keys()]) {
      if (!reconnectingSet.has(existingId)) {
        this.clearGraceLease(existingId);
      }
    }
    const now = Date.now();
    for (const uid of reconnectingSet) {
      if (!this.graceLeaseExpiresAtState().has(uid)) {
        this.setGraceLease(uid, now + DEFAULT_SPEAKER_LEASE_MS + GRACE_LEASE_BUFFER_MS);
      }
    }
  }

  private setGraceLease(userId: string, expireAtMs: number): void {
    this.graceLeaseExpiresAtState.update((prev) => {
      const next = new Map(prev);
      next.set(userId, expireAtMs);
      return next;
    });
    const prevTimer = this.graceLeaseTimers.get(userId);
    if (prevTimer !== undefined) {
      clearTimeout(prevTimer);
      this.graceLeaseTimers.delete(userId);
    }
    const delayMs = Math.max(0, expireAtMs - Date.now());
    const timer = setTimeout(() => {
      this.graceLeaseTimers.delete(userId);
      this.clearGraceLease(userId);
    }, delayMs);
    this.graceLeaseTimers.set(userId, timer);
  }

  private clearGraceLease(userId: string): void {
    const timer = this.graceLeaseTimers.get(userId);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.graceLeaseTimers.delete(userId);
    }
    this.graceLeaseExpiresAtState.update((prev) => {
      if (!prev.has(userId)) return prev;
      const next = new Map(prev);
      next.delete(userId);
      return next;
    });
  }

  private scheduleHostGraceLeaseExpiry(expireAtMs: number): void {
    this.clearHostGraceLeaseTimer();
    const delayMs = Math.max(0, expireAtMs - Date.now());
    this.hostGraceLeaseTimer = setTimeout(() => {
      this.hostGraceLeaseTimer = null;
      this.hostReconnectingState.set(false);
    }, delayMs);
  }

  private clearHostGraceLeaseTimer(): void {
    if (this.hostGraceLeaseTimer !== null) {
      clearTimeout(this.hostGraceLeaseTimer);
      this.hostGraceLeaseTimer = null;
    }
  }

  private clearAllGraceLeases(): void {
    this.clearHostGraceLeaseTimer();
    for (const timer of this.graceLeaseTimers.values()) {
      clearTimeout(timer);
    }
    this.graceLeaseTimers.clear();
    this.graceLeaseExpiresAtState.set(new Map());
  }
}
