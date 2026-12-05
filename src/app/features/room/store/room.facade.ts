import {
  computed,
  DestroyRef,
  effect,
  inject,
  Service,
  type Signal,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { errorMessage } from '../../../core/http/http-error.interceptor';
import { AppTitleStrategy } from '../../../core/routing/app-title-strategy';
import { PwaService } from '../../../core/services/pwa';
import { ThemeService } from '../../../core/services/theme';
import { ToastNotifier } from '../../../core/services/toast-notifier';
import type {
  BackendReaction,
  EngagementMode,
  EngagementSnapshot,
  EngagementUpdate,
  PollChoice,
  RoomMicInvite,
  CommentMentionDto,
  GifItem,
  UpdateVoiceRoomPayload,
  WordChainProgress,
} from '../../../shared/models/voice-room.model';
import { EngagementAchievementsService } from '../../../shared/services/engagement-achievements.service';
import { ProfilePreviewService } from '../../../shared/services/profile-preview';
import type { EngagementBadgeDefinition } from '../../../shared/utils/engagement-badges.utils';
import { KlipyGifSearch, klipyLocaleForLanguage } from '../data-access/klipy-gifs';
import { VoiceRoomApi } from '../data-access/voice-room-api';
import type {
  ActionFeedback,
  DiscussionMessage,
  HostProfileDialogData,
  ListenerMenuAction,
  ProfilePreviewTarget,
  RoomListener,
  RoomMentionCandidate,
  RoomSessionRecap,
  StageReaction,
  RoomSpeaker,
  SpeakerMenuAction,
} from '../models/live-room.model';
import type { ActiveStageInvite, StageRequestState } from '../models/stage-request.model';
import { resolveReplySelection } from '../utils/comment-thread.utils';
import type {
  AudioDeviceOption,
  AudioQualityLevel,
  AudioSessionState,
  LiveKitConnectionStatus,
  NoiseIsolationMode,
} from '../models/livekit.model';
import { DocumentPipService } from '../services/document-pip';
import { RoomRecapService } from '../services/room-recap.service';
import { finalize, type Observable } from 'rxjs';
import {
  EngagementContentCatalog,
  type EngagementContentFetchOptions,
} from '../data-access/engagement-content-catalog';
import type { EngagementSuggestion } from '../models/engagement-suggestion.model';
import {
  createWordChainState,
  normalizeSuggestionQueryContext,
  popNextWordFromChain,
  suggestionCacheKey,
  type QuizChainItem,
  type WordChainItem,
  type WordChainState,
} from '../utils/engagement-categories';
import {
  formatWordGuessMessage,
  formatWordHintMessage,
  formatWordSolveAnnouncement,
} from '../utils/word-clue-game.utils';
import { extractTruthsRevealExplanation } from '../utils/room-engagement-suggestions';
import { LiveRoomStore } from './live-room-store';
import { RoomChatStore } from './room-chat-store';
import { RoomStageStore } from './room-stage-store';

const ENGAGEMENT_SUGGESTION_LANGUAGE = 'en';

@Service()
export class RoomFacade {
  private readonly roomStore = inject(LiveRoomStore);
  private readonly stageStore = inject(RoomStageStore);
  private readonly chatStore = inject(RoomChatStore);
  private readonly klipy = inject(KlipyGifSearch);
  private readonly voiceRoomApi = inject(VoiceRoomApi);
  private readonly engagementContentCatalog = inject(EngagementContentCatalog);
  private readonly profilePreviews = inject(ProfilePreviewService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastNotifier);
  private readonly destroyRef = inject(DestroyRef);
  private readonly titleStrategy = inject(AppTitleStrategy);
  private readonly pwa = inject(PwaService);
  private readonly theme = inject(ThemeService);
  private readonly documentPip = inject(DocumentPipService);
  private readonly recap = inject(RoomRecapService);
  private readonly achievements = inject(EngagementAchievementsService);

  readonly liveRecap = this.recap.liveRecap;
  readonly liveRecapHighlightCount = this.recap.liveHighlightCount;
  readonly savedCorrectionIds = this.recap.savedCorrectionIds;

  private readonly sendingCommentState = signal(false);
  readonly sendingComment: Signal<boolean> = this.sendingCommentState.asReadonly();
  private readonly reconnectingAudioState = signal(false);
  private readonly leavingRoomState = signal(false);
  readonly leavingRoom = this.leavingRoomState.asReadonly();
  readonly reconnectingAudio: Signal<boolean> = this.reconnectingAudioState.asReadonly();

  readonly roomId: Signal<string | null> = this.roomStore.roomId;
  readonly targetLanguageCode: Signal<string> = computed(
    () => this.stageStore.room()?.targetLanguage ?? '',
  );
  private readonly engagementContentState = signal<readonly EngagementSuggestion[]>([]);
  private readonly engagementContentLoadingState = signal(false);
  readonly engagementContentSuggestions = this.engagementContentState.asReadonly();
  readonly engagementContentLoading = this.engagementContentLoadingState.asReadonly();
  private loadedSuggestionContext = '';
  private suggestionRequestSeq = 0;

  readonly quizChainProgress = computed(() => {
    const activity = this.stageStore.engagement()?.activity;
    return activity?.type === 'QUIZ_ROUND' ? (activity.quizChain ?? null) : null;
  });
  private readonly wordChainState = signal<WordChainState | null>(null);
  readonly wordChainProgress = computed<WordChainProgress | null>(() => {
    const state = this.wordChainState();
    const activity = this.stageStore.engagement()?.activity;
    if (!state || activity?.type !== 'WORD_CHALLENGE') return null;
    if (activity.prompt && state.activePrompt && activity.prompt !== state.activePrompt) {
      return null;
    }
    return {
      currentNumber: state.currentIndex,
      totalCount: state.totalCount,
      remainingCount: state.queue.length,
      categoryLabel: state.categoryLabel,
    };
  });
  readonly roomLoading: Signal<boolean> = this.roomStore.roomLoading;
  readonly roomError: Signal<string | null> = this.roomStore.roomError;
  /** True when the join failed because the host removed this user: retrying cannot work. */
  readonly roomRemoved: Signal<boolean> = computed(
    (): boolean => this.roomStore.connectionState().status === 'kicked',
  );
  readonly focusStageTick: Signal<number> = this.roomStore.focusStageTick;

  readonly effectiveRoomTitle: Signal<string> = this.stageStore.effectiveRoomTitle;
  readonly effectiveRoomTopic: Signal<string> = this.roomStore.effectiveRoomTopic;
  readonly practiseLangLabel: Signal<string> = this.stageStore.practiseLangLabel;
  readonly hostName: Signal<string> = this.stageStore.hostName;
  readonly participantCount: Signal<number> = computed((): number =>
    this.stageStore.isLiveKitPresenceActive()
      ? this.speakers().length + this.listeners().length
      : (this.stageStore.room()?.participantCount ?? 0),
  );
  readonly hasOtherParticipants: Signal<boolean> = computed(() => {
    const myId = this.stageStore.currentUserId();
    return (
      this.speakers().some((s) => s.id !== myId) ||
      this.listeners().some((l) => l.id !== myId) ||
      this.participantCount() > 1
    );
  });
  readonly handCount: Signal<number> = computed((): number =>
    this.stageStore.isLiveKitPresenceActive() || this.stageStore.stage().speakers.length > 0
      ? this.stageStore.pendingRequests().length
      : (this.stageStore.room()?.handRaiseCount ?? 0),
  );
  readonly isHost: Signal<boolean> = this.stageStore.isHost;
  readonly hostId: Signal<string | null> = this.stageStore.hostId;
  readonly moderatorIds: Signal<ReadonlySet<string>> = this.stageStore.moderatorIds;
  readonly pendingRequests = this.stageStore.pendingRequests;

  readonly isOnline: Signal<boolean> = this.pwa.isOnline;
  readonly audioStatus: Signal<LiveKitConnectionStatus> = this.roomStore.audio.status;
  readonly audioSessionState: Signal<AudioSessionState> = this.roomStore.audioSessionState;
  readonly audioQuality: Signal<AudioQualityLevel> = this.roomStore.audio.connectionQuality;
  readonly deafened: Signal<boolean> = this.roomStore.deafened;
  readonly audioFailed: Signal<boolean> = computed((): boolean => this.audioStatus() === 'failed');
  readonly noiseIsolationEnabled: Signal<boolean> = this.roomStore.audio.noiseIsolationEnabled;
  readonly noiseIsolationMode: Signal<NoiseIsolationMode> = this.roomStore.audio.noiseIsolationMode;
  readonly audioInputDevices: Signal<readonly AudioDeviceOption[]> =
    this.roomStore.audio.audioInputDevices;
  readonly selectedAudioInputId: Signal<string | null> = this.roomStore.audio.selectedAudioInputId;
  readonly audioOutputDevices: Signal<readonly AudioDeviceOption[]> =
    this.roomStore.audio.audioOutputDevices;
  readonly selectedAudioOutputId: Signal<string | null> =
    this.roomStore.audio.selectedAudioOutputId;
  readonly micError: Signal<string | null> = this.roomStore.audio.micError;
  readonly muted: Signal<boolean> = this.roomStore.muted;
  readonly canUseMic: Signal<boolean> = this.roomStore.audio.canPublish;
  readonly micLockedByTurn: Signal<boolean> = this.stageStore.micLockedByTurn;
  readonly canUseMiniPlayer: boolean = this.documentPip.supported;
  readonly miniPlayerOpen: Signal<boolean> = this.documentPip.isOpen;
  readonly mutedByHost: Signal<boolean> = computed(
    (): boolean =>
      this.stageStore.isCurrentUserOnStage() &&
      (this.roomStore.audio.isMutedByHost() ||
        this.stageStore.hostMutedIds().has(this.stageStore.currentUserId())),
  );

  readonly speakers: Signal<readonly RoomSpeaker[]> = this.stageStore.speakers;
  readonly engagement: Signal<EngagementSnapshot | null> = this.stageStore.engagement;
  readonly activeMicInvite: Signal<RoomMicInvite | null> = this.stageStore.activeMicInvite;
  readonly effectiveMaxSeats: Signal<number> = this.stageStore.effectiveMaxSeats;
  readonly stageReactions: Signal<readonly StageReaction[]> = this.stageStore.stageReactions;
  readonly stageReaction: Signal<StageReaction | null> = this.stageStore.stageReaction;
  readonly stageReactionKey: Signal<number> = this.stageStore.stageReactionKey;
  readonly speakerReactions: Signal<ReadonlyMap<string, string>> = this.stageStore.speakerReactions;
  readonly idleWarning: Signal<boolean> = this.stageStore.idleWarning;
  readonly hostReconnecting: Signal<boolean> = this.stageStore.hostReconnecting;
  readonly isStageFull: Signal<boolean> = this.stageStore.isStageFull;
  readonly canClaimStageSeat: Signal<boolean> = this.stageStore.canClaimStageSeat;
  readonly isModerator: Signal<boolean> = this.stageStore.isModerator;
  readonly canModerate: Signal<boolean> = this.stageStore.canModerate;
  readonly claimingSeat: Signal<boolean> = this.stageStore.claimingSeat;
  readonly togglingHand: Signal<boolean> = this.stageStore.togglingHand;
  readonly handRaised: Signal<boolean> = this.stageStore.handRaised;
  readonly currentUserStageRequest: Signal<StageRequestState> =
    this.stageStore.currentUserStageRequest;
  readonly activeSelfInvite: Signal<ActiveStageInvite | null> = this.stageStore.activeSelfInvite;
  readonly hasPendingStageInvite: Signal<boolean> = this.stageStore.hasPendingStageInvite;
  readonly acceptingStageInvite: Signal<boolean> = this.stageStore.acceptingInvite;
  readonly respondingStageInvite: Signal<boolean> = this.stageStore.respondingInvite;
  readonly canLeaveStage: Signal<boolean> = computed(
    (): boolean => this.stageStore.isCurrentUserOnStage() && !this.stageStore.isHost(),
  );
  readonly canRaiseHand: Signal<boolean> = computed(
    (): boolean =>
      !this.stageStore.isHost() &&
      !this.stageStore.isModerator() &&
      !this.stageStore.isCurrentUserOnStage(),
  );

  readonly listeners: Signal<readonly RoomListener[]> = this.stageStore.listeners;
  // GIF search goes straight to KLIPY from the browser (no backend proxy).
  readonly gifResults = this.klipy.results;
  readonly gifLoading = this.klipy.loading;
  readonly gifError = this.klipy.error;

  private readonly chooseSuccessorOpenState = signal(false);
  readonly chooseSuccessorOpen: Signal<boolean> = this.chooseSuccessorOpenState.asReadonly();
  readonly eligibleSuccessors = computed(() => {
    const myId = this.stageStore.currentUserId();
    const mods = this.stageStore.moderatorIds();
    const speakers = this.stageStore
      .speakers()
      .filter((s) => !s.isYou)
      .map((s) => ({
        id: s.id,
        name: s.name,
        initial: s.initial,
        avatarUrl: s.avatarUrl ?? null,
        chipClass: s.chipClass,
        roleLabel: mods.has(s.id) ? 'Moderator · Speaker' : 'Speaker',
      }));
    const listeners = this.stageStore
      .listeners()
      .filter((l) => l.id !== myId)
      .map((l) => ({
        id: l.id,
        name: l.name,
        initial: l.initial,
        avatarUrl: l.avatarUrl ?? null,
        chipClass: l.chipClass,
        roleLabel: mods.has(l.id) ? 'Moderator · Listener' : 'Listener',
      }));
    return [...speakers, ...listeners];
  });
  readonly audienceCount: Signal<number> = this.stageStore.audienceCount;
  readonly hasMoreAudience: Signal<boolean> = this.stageStore.hasMoreAudience;
  readonly audienceLoading: Signal<boolean> = this.stageStore.audienceLoading;

  readonly messages: Signal<readonly DiscussionMessage[]> = this.chatStore.messages;
  readonly commentCountLabel: Signal<string> = this.chatStore.commentCountLabel;
  readonly messagesLoading: Signal<boolean> = this.roomStore.messagesLoading;
  readonly chatError: Signal<boolean> = this.chatStore.chatError;
  readonly replyTarget: Signal<string | null> = this.chatStore.replyTarget;
  readonly replyTargetCommentId: Signal<string | null> = this.chatStore.replyTargetCommentId;
  readonly correcting: Signal<boolean> = this.chatStore.correcting;
  readonly correctingCommentId: Signal<string | null> = this.chatStore.correctingCommentId;
  readonly pinnedTopic: Signal<string | null> = this.chatStore.pinnedTopic;
  readonly pinnedMessage: Signal<DiscussionMessage | null> = this.chatStore.pinnedMessage;
  readonly pinnedMessageId: Signal<string | null> = this.chatStore.pinnedCommentId;
  readonly chatMutedUsers: Signal<ReadonlySet<string>> = this.chatStore.chatMutedUsers;
  readonly canSendMessage: Signal<boolean> = computed((): boolean => !this.chatStore.isChatMuted());
  readonly currentUserId: Signal<string> = this.stageStore.currentUserId;
  readonly mentionCandidates: Signal<readonly RoomMentionCandidate[]> =
    this.chatStore.mentionCandidates;
  readonly roomParticipants: Signal<readonly RoomMentionCandidate[]> =
    this.chatStore.roomParticipants;

  constructor() {
    effect(() => {
      const state = this.roomStore.connectionState();
      if (state.status === 'ended' || state.status === 'kicked') {
        untracked(() => {
          this.recap.finalizeSessionIfMeaningful();
          this.leavingRoomState.set(true);
          this.toast.show(state.message || 'Room closed.');
          void this.router.navigate(['/rooms']);
        });
      }
    });

    effect(() => {
      const activeRoomId = this.roomId();
      const title = this.effectiveRoomTitle();
      const lang = this.practiseLangLabel();
      if (activeRoomId) {
        untracked(() => this.recap.startSession(activeRoomId, title, lang));
      } else {
        untracked(() => this.recap.finalizeSessionIfMeaningful());
      }
    });

    effect(() => {
      const msgs = this.messages();
      const uid = this.currentUserId();
      if (this.roomId()) {
        untracked(() => this.recap.syncMessages(msgs, uid));
      }
    });

    effect(() => {
      const eng = this.engagement();
      const activeRoomId = this.roomId();
      if (!activeRoomId || !eng) return;

      const act = eng.activity;
      const poll = eng.poll;
      const msgs = act?.type === 'TWO_TRUTHS' && act.oddIndex != null ? this.messages() : undefined;

      untracked(() => {
        if (act) {
          this.recap.recordActivityPlay(act.id);
          const explanation = msgs ? extractTruthsRevealExplanation(msgs, act.oddIndex) : undefined;
          this.recap.recordActivitySnapshot(act, explanation);
        }
        if (poll) {
          this.recap.recordPollSnapshot(poll, eng.myPollVote);
        }
      });
    });

    let lastObservedRoomId: string | null = null;
    let lastObservedChatMuted = false;
    let lastObservedHostMuted = false;
    effect(() => {
      const activeRoomId = this.roomId();
      const chatMuted = this.chatStore.isChatMuted();
      const hostMuted = this.mutedByHost();
      const onStage = this.stageStore.isCurrentUserOnStage();
      if (activeRoomId !== lastObservedRoomId) {
        lastObservedRoomId = activeRoomId;
        lastObservedChatMuted = chatMuted;
        lastObservedHostMuted = hostMuted;
        return;
      }
      if (!activeRoomId) return;
      if (chatMuted !== lastObservedChatMuted) {
        lastObservedChatMuted = chatMuted;
        untracked(() =>
          this.toast.show(chatMuted ? 'You were muted in chat.' : 'You were unmuted in chat.'),
        );
      }
      if (hostMuted !== lastObservedHostMuted) {
        lastObservedHostMuted = hostMuted;
        if (hostMuted) {
          untracked(() => this.toast.show('The host muted your mic.'));
        } else if (onStage) {
          untracked(() => this.toast.show('The host unmuted your mic.'));
        }
      }
    });

    let lastNotificationId: string | null = null;
    effect(() => {
      const activeRoomId = this.roomId();
      const notification = this.chatStore.latestNotification();
      if (!activeRoomId || !notification || notification.id === lastNotificationId) return;
      lastNotificationId = notification.id;
      untracked(() => this.toast.show(notification.summary));
    });

    let lastStageInviteNotificationId: string | null = null;
    effect(() => {
      const activeRoomId = this.roomId();
      const notification = this.stageStore.latestInviteNotification();
      if (!activeRoomId || !notification || notification.id === lastStageInviteNotificationId) {
        return;
      }
      lastStageInviteNotificationId = notification.id;
      untracked(() => this.toast.show(notification.message));
    });

    // KLIPY search locale follows the room's practice language.
    effect(() => {
      this.klipy.setLocale(klipyLocaleForLanguage(this.stageStore.room()?.targetLanguage));
    });

    effect(() => {
      if (!this.roomId()) {
        untracked(() => {
          this.documentPip.close();
        });
      }
    });
  }

  enterRoom(roomId: string): void {
    this.leavingRoomState.set(false);
    this.roomStore.enterRoom(roomId);
  }

  retryJoin(roomId: string): void {
    this.leavingRoomState.set(false);
    this.roomStore.enterRoom(roomId);
  }

  getLiveRecapSnapshot(): RoomSessionRecap | null {
    this.ensureActiveRecapSession();
    return this.recap.getLiveSnapshot();
  }

  private ensureActiveRecapSession(): void {
    const activeRoomId = this.roomId();
    if (activeRoomId && !this.recap.liveRecap()) {
      this.recap.startSession(activeRoomId, this.effectiveRoomTitle(), this.practiseLangLabel());
    }
  }

  syncPageTitle(activeRoomId: string): void {
    this.titleStrategy.setPageTitle(
      this.roomStore.roomId() === activeRoomId ? this.stageStore.effectiveRoomTitle() : 'Live room',
    );
  }

  editRoomData(): Required<UpdateVoiceRoomPayload> {
    return {
      title: this.stageStore.effectiveRoomTitle(),
      topic: this.stageStore.room()?.topic ?? '',
      maxStageSeats: this.stageStore.effectiveMaxSeats(),
    };
  }

  navigateTo(path: string): void {
    void this.router.navigate([path]);
  }

  copyRoomLink(): void {
    if (typeof navigator === 'undefined' || !navigator.clipboard || typeof window === 'undefined') {
      this.toast.show('Copy the link from your address bar.');
      return;
    }
    this.writeClipboardText(
      window.location.href,
      () => this.toast.show('Room link copied.'),
      () => this.toast.show("Couldn't copy room link."),
    );
  }

  shareRoomLink(): void {
    if (typeof navigator === 'undefined' || typeof window === 'undefined') {
      this.copyRoomLink();
      return;
    }
    const shareFn = navigator.share;
    if (typeof shareFn !== 'function') {
      this.copyRoomLink();
      return;
    }
    const title = this.effectiveRoomTitle() || 'SadaFM Voice Room';
    const text = `Join "${title}" (${this.practiseLangLabel()}) on SadaFM`;
    void shareFn
      .call(navigator, { title, text, url: window.location.href })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === 'AbortError') return;
        this.copyRoomLink();
      });
  }

  toggleMiniPlayer(roomId: string, onEndRoom?: () => void): void {
    if (this.documentPip.isOpen()) {
      this.documentPip.close();
      return;
    }
    const viewState = computed(() => {
      const msgs = this.messages();
      const last = msgs.length > 0 ? msgs[msgs.length - 1] : null;
      return {
        roomTitle: this.effectiveRoomTitle(),
        language: this.practiseLangLabel(),
        participantCount: this.participantCount(),
        speakers: this.speakers().map((s) => ({
          id: s.id,
          name: s.name,
          initial: s.initial,
          avatarUrl: s.avatarUrl ?? null,
          chipClass: s.chipClass,
          role: s.role,
          muted: s.muted,
          speaking: s.speaking,
        })),
        activeSpeakers: this.speakers()
          .filter((s) => s.speaking && !s.muted)
          .map((s) => s.name),
        isHost: this.isHost(),
        canModerate: this.canModerate(),
        handCount: this.handCount(),
        latestMessage: last
          ? {
              id: last.id,
              author: last.author,
              text: last.gifUrl ? 'Sent a GIF' : last.text,
            }
          : null,
        canUseMic: this.canUseMic(),
        muted: this.muted(),
        mutedByHost: this.mutedByHost(),
        canRaiseHand: this.canRaiseHand(),
        handRaised: this.handRaised(),
        deafened: this.deafened(),
        audioSessionState: this.audioSessionState(),
        isDark: this.theme.isDark(),
      };
    });
    void this.documentPip.open(viewState, {
      onToggleMute: () => this.toggleMute(roomId),
      onToggleHand: () => this.toggleHand(roomId),
      onToggleDeafened: () => this.toggleDeafened(),
      onSendReaction: (reaction) => this.sendStageReaction(roomId, reaction),
      onResumeAudio: () => this.resumeAudioRecovery(),
      onEndRoom: onEndRoom ?? (() => this.endRoom(roomId)),
      onLeaveRoom: () => this.leaveQuietly(roomId),
    });
  }

  toggleNoiseIsolation(): void {
    this.roomStore.audio.toggleNoise();
  }

  selectAudioDevice(deviceId: string): void {
    this.roomStore.audio.selectInputDevice(deviceId, (ok) => {
      if (!ok && !this.destroyRef.destroyed) {
        this.toast.show("Couldn't switch mic.");
      }
    });
  }

  selectAudioOutputDevice(deviceId: string): void {
    this.roomStore.audio.selectOutputDevice(deviceId, (ok) => {
      if (!ok && !this.destroyRef.destroyed) {
        this.toast.show("Couldn't switch speaker.");
      }
    });
  }

  toggleDeafened(): void {
    this.roomStore.toggleDeafened();
  }

  resumeAudioRecovery(): void {
    this.roomStore.resumeAudioRecovery();
  }

  refreshAudioDevices(): void {
    this.roomStore.audio.refreshAudioInputDevices();
  }

  reconnectAudio(roomId: string): void {
    if (this.reconnectingAudioState()) return;
    this.reconnectingAudioState.set(true);
    this.roomStore.reconnectAudio((res) => {
      this.reconnectingAudioState.set(false);
      this.handleFeedback(roomId, res);
    });
  }

  stayLive(roomId: string): void {
    this.roomStore.stayLive(roomId);
  }

  updateRoom(roomId: string, payload: UpdateVoiceRoomPayload): void {
    this.roomStore.updateRoom(payload, (res) => this.handleFeedback(roomId, res));
  }

  saveRoomSettings(roomId: string, payload: UpdateVoiceRoomPayload): Promise<string | null> {
    return new Promise((resolve) => {
      this.roomStore.updateRoom(payload, (res) => {
        if (res.ok) {
          resolve(null);
          return;
        }
        resolve(res.message ?? "Couldn't update room.");
      });
    });
  }

  endRoom(roomId: string): void {
    this.leavingRoomState.set(true);
    this.roomStore.endRoom((res) => {
      if (this.handleFeedback(roomId, res)) {
        this.recap.finalizeSessionIfMeaningful();
        void this.router.navigate(['/rooms']);
        return;
      }
      this.leavingRoomState.set(false);
    });
  }

  loadProfilePreview(
    id: string,
    target: ProfilePreviewTarget,
    onReady: (data: HostProfileDialogData) => void,
  ): void {
    this.profilePreviews.loadPreview({
      userId: id,
      target,
      currentUserId: this.stageStore.currentUserId(),
      destroyRef: this.destroyRef,
      onReady,
      notFoundMessage: "This profile isn't available anymore.",
      fallbackErrorMessage: "Couldn't load this profile.",
    });
  }

  speakerAction(
    roomId: string,
    event: { action: SpeakerMenuAction; speaker: RoomSpeaker },
    onOpenProfile: (id: string, target: ProfilePreviewTarget) => void,
  ): void {
    const { action, speaker } = event;
    if (action === 'profile') {
      onOpenProfile(speaker.id, { kind: speaker.role, muted: speaker.muted });
      return;
    }

    switch (action) {
      case 'mute':
        if (speaker.isYou) {
          this.toggleMute(roomId);
        } else {
          this.stageStore.setSpeakerHostMuted(speaker.id, true, (res) =>
            this.handleFeedback(roomId, res),
          );
        }
        return;
      case 'unmute':
        if (speaker.isYou) {
          this.toggleMute(roomId);
        } else {
          this.stageStore.setSpeakerHostMuted(speaker.id, false, (res) =>
            this.handleFeedback(roomId, res),
          );
        }
        return;
      case 'mute-chat':
        this.toggleChatMuteForUser(roomId, speaker.id);
        return;
      case 'leave-stage':
        this.leaveStage(roomId);
        return;
      case 'extend-micro-mic':
        this.extendMicroMic(roomId, speaker.id);
        return;
      case 'audience':
        this.stageStore.runRoomCommand(
          (id) => this.voiceRoomApi.demoteSpeaker(id, speaker.id),
          "Couldn't move speaker to audience.",
          undefined,
          (res) => this.handleFeedback(roomId, res),
        );
        return;
      case 'remove':
        this.stageStore.runRoomCommand(
          (id) => this.voiceRoomApi.kickParticipant(id, speaker.id),
          "Couldn't remove them from the room.",
          undefined,
          (res) => this.handleFeedback(roomId, res),
        );
        return;
      case 'transfer-host':
        this.stageStore.runRoomCommand(
          (id) => this.voiceRoomApi.transferHost(id, speaker.id),
          "Couldn't transfer host.",
          undefined,
          (res) => this.handleFeedback(roomId, res),
        );
        return;
      default:
        return;
    }
  }

  listenerAction(
    roomId: string,
    event: { action: ListenerMenuAction; listener: RoomListener },
    onOpenProfile: (id: string, target: ProfilePreviewTarget) => void,
  ): void {
    const { action, listener } = event;
    if (action === 'profile') {
      onOpenProfile(listener.id, { kind: 'listener' });
      return;
    }

    switch (action) {
      case 'approve':
        this.approveRequest(roomId, listener.id);
        return;
      case 'invite':
        this.stageStore.inviteToStage(listener.id, (res) => this.handleFeedback(roomId, res));
        return;
      case 'promote-micro-mic':
        this.promoteMicroMic(roomId, listener.id);
        return;
      case 'cancel-invite':
        this.stageStore.cancelStageInvite(listener.id, (res) => this.handleFeedback(roomId, res));
        return;
      case 'dismiss-hand':
        this.dismissHandRaise(roomId, listener.id);
        return;
      case 'mute-chat':
        this.toggleChatMuteForUser(roomId, listener.id);
        return;
      case 'transfer-host':
        this.stageStore.runRoomCommand(
          (id) => this.voiceRoomApi.transferHost(id, listener.id),
          "Couldn't transfer host.",
          undefined,
          (res) => this.handleFeedback(roomId, res),
        );
        return;
      case 'remove':
        this.stageStore.runRoomCommand(
          (id) => this.voiceRoomApi.kickParticipant(id, listener.id),
          "Couldn't remove them from the room.",
          undefined,
          (res) => this.handleFeedback(roomId, res),
        );
        return;
      default:
        return;
    }
  }

  startActivity(
    roomId: string,
    payload: {
      readonly type: EngagementMode;
      readonly prompt?: string;
      readonly stem?: string;
      readonly durationSeconds?: number;
      readonly speakerUserId?: string;
      readonly statements?: readonly string[];
      readonly oddIndex?: number;
      readonly options?: readonly string[];
      readonly answerIndex?: number;
      readonly answerText?: string;
    },
  ): void {
    if (payload.type !== 'WORD_CHALLENGE') {
      this.wordChainState.set(null);
    }
    this.runEngagement(this.voiceRoomApi.startActivity(roomId, payload));
  }

  startQuizChain(
    roomId: string,
    payload: {
      readonly items: readonly QuizChainItem[];
      readonly categoryLabel: string;
      readonly durationSeconds?: number;
    },
  ): void {
    const [firstItem, ...remainingItems] = payload.items;
    if (!firstItem) return;
    this.wordChainState.set(null);
    this.voiceRoomApi
      .startActivity(roomId, {
        type: 'QUIZ_ROUND',
        prompt: firstItem.prompt,
        options: firstItem.options,
        answerIndex: firstItem.answerIndex,
        ...(payload.durationSeconds ? { durationSeconds: payload.durationSeconds } : {}),
        ...(remainingItems.length > 0
          ? {
              quizChain: {
                categoryLabel: payload.categoryLabel,
                items: remainingItems.map(({ prompt, options, answerIndex }) => ({
                  prompt,
                  options,
                  answerIndex,
                })),
              },
            }
          : {}),
      })
      .subscribe({
        next: (update) => this.stageStore.applyEngagementUpdate(update),
        error: (error: unknown) =>
          this.toast.show(errorMessage(error, 'Could not start quiz chain.')),
      });
  }

  advanceQuizChain(roomId: string): void {
    const activity = this.engagement()?.activity;
    if (activity?.type !== 'QUIZ_ROUND' || !activity.quizChain?.remainingCount) return;
    this.runEngagement(this.voiceRoomApi.advanceQuizChain(roomId, activity.id));
  }

  stopQuizChain(roomId: string): void {
    const activity = this.engagement()?.activity;
    if (activity?.type !== 'QUIZ_ROUND' || !activity.quizChain) return;
    this.runEngagement(this.voiceRoomApi.stopQuizChain(roomId, activity.id));
  }

  startWordChain(
    roomId: string,
    payload: {
      readonly items: readonly WordChainItem[];
      readonly categoryLabel: string;
      readonly durationSeconds?: number;
    },
  ): void {
    const started = createWordChainState(payload.items, payload.categoryLabel);
    if (!started) return;
    this.wordChainState.set(started.chainState);
    this.voiceRoomApi
      .startActivity(roomId, {
        type: 'WORD_CHALLENGE',
        prompt: started.firstItem.prompt,
        answerText: started.firstItem.answerText,
      })
      .subscribe({
        next: (update) => this.stageStore.applyEngagementUpdate(update),
        error: (error: unknown) => {
          this.wordChainState.set(null);
          this.toast.show(errorMessage(error, 'Could not start word clue chain.'));
        },
      });
  }

  advanceWordChain(roomId: string): void {
    const stepped = popNextWordFromChain(this.wordChainState());
    if (!stepped) {
      this.wordChainState.set(null);
      return;
    }
    this.wordChainState.set(stepped.nextState);
    this.voiceRoomApi
      .startActivity(roomId, {
        type: 'WORD_CHALLENGE',
        prompt: stepped.nextItem.prompt,
        answerText: stepped.nextItem.answerText,
      })
      .subscribe({
        next: (update) => this.stageStore.applyEngagementUpdate(update),
        error: (error: unknown) => {
          this.wordChainState.set(null);
          this.toast.show(errorMessage(error, 'Could not advance to the next word.'));
        },
      });
  }

  stopWordChain(): void {
    this.wordChainState.set(null);
  }

  loadEngagementContent(options?: EngagementContentFetchOptions): void {
    const roomId = this.roomId();
    if (!this.canModerate() || !roomId) return;

    const contentOptions: EngagementContentFetchOptions = {
      ...options,
      roomTitle: this.effectiveRoomTitle(),
      roomTopic: this.effectiveRoomTopic(),
      practiseLang: this.practiseLangLabel(),
    };
    const normalized = normalizeSuggestionQueryContext(options);
    const mode = options?.mode ?? 'all';
    const quizCount = options?.quizCount ?? 8;
    const context = [
      roomId,
      mode,
      quizCount,
      this.effectiveRoomTitle(),
      this.effectiveRoomTopic(),
      this.practiseLangLabel(),
      suggestionCacheKey(ENGAGEMENT_SUGGESTION_LANGUAGE, normalized),
    ].join(':');
    if (!options?.refresh && this.loadedSuggestionContext === context) return;

    const requestSeq = ++this.suggestionRequestSeq;
    this.loadedSuggestionContext = '';
    this.engagementContentLoadingState.set(true);
    this.engagementContentState.set([]);

    this.engagementContentCatalog
      .get(ENGAGEMENT_SUGGESTION_LANGUAGE, contentOptions)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          if (requestSeq === this.suggestionRequestSeq) {
            this.engagementContentLoadingState.set(false);
          }
        }),
      )
      .subscribe({
        next: (response) => {
          if (requestSeq !== this.suggestionRequestSeq || this.roomId() !== roomId) {
            return;
          }
          this.loadedSuggestionContext = context;
          this.engagementContentState.set(response.suggestions);
        },
        error: () => {
          if (requestSeq === this.suggestionRequestSeq && this.roomId() === roomId) {
            this.engagementContentState.set([]);
          }
        },
      });
  }

  practicePinnedPhrase(roomId: string, phrase: string): void {
    const cleaned = phrase.trim().replace(/\s+/g, ' ').slice(0, 140);
    if (!cleaned) return;
    this.startActivity(roomId, {
      type: 'HOT_SEAT',
      prompt: `Say naturally: “${cleaned}”`,
      ...(this.isHost() ? { durationSeconds: 60 } : {}),
    });
  }

  appendStoryLine(roomId: string, line: string): void {
    const cleaned = line.trim();
    if (!cleaned) return;
    this.sendMessage(roomId, `Story: ${cleaned}`, () => {
      this.recap.recordStoryLine();
      this.notifyUnlockedBadges(this.achievements.recordStoryLine(this.stageStore.currentUserId()));
    });
  }

  shareTruthsExplanation(roomId: string, oddIndex: number, note: string): void {
    const cleaned = note.trim();
    if (!cleaned) return;
    this.sendSystemGameMessage(roomId, `Why #${oddIndex + 1} was odd: ${cleaned}`);
  }

  submitWordGuess(roomId: string, guess: string): void {
    const formatted = formatWordGuessMessage(guess);
    if (!formatted) return;
    const activityId = this.engagement()?.activity?.id;
    this.sendSystemGameMessage(roomId, formatted, () => {
      if (activityId) {
        this.recap.recordActivityPlay(activityId);
        this.notifyUnlockedBadges(
          this.achievements.recordActivityParticipation(activityId, this.stageStore.currentUserId()),
        );
      }
    });
  }

  shareWordHint(roomId: string, pattern: string, letterCount: number): void {
    const cleanPattern = pattern.trim();
    if (!cleanPattern) return;
    this.sendSystemGameMessage(roomId, formatWordHintMessage(cleanPattern, letterCount));
  }

  announceWordSolve(
    roomId: string,
    payload: {
      readonly authorName: string;
      readonly rank: number;
      readonly points: number;
      readonly elapsedSec: number;
    },
  ): void {
    this.sendSystemGameMessage(roomId, formatWordSolveAnnouncement(payload));
  }

  recordCurrentUserWordSolve(payload: {
    readonly activityId: string;
    readonly rank: number;
    readonly points: number;
    readonly elapsedSec: number;
  }): void {
    const unlocked = this.achievements.recordWordSolve(payload, this.stageStore.currentUserId());
    this.notifyUnlockedBadges(unlocked);
  }

  recordWordRoundClosedUnsolved(activityId: string): void {
    this.achievements.markWordRoundClosedUnsolved(activityId, this.stageStore.currentUserId());
  }

  practiceWordOutLoud(roomId: string, word: string): void {
    const cleaned = word.trim();
    if (!cleaned) return;
    this.practicePinnedPhrase(roomId, cleaned);
  }

  announceRoundResult(roomId: string, text: string): void {
    const cleaned = text.trim();
    if (!cleaned) return;
    this.sendSystemGameMessage(roomId, cleaned);
  }

  recordQuizOutcome(payload: { readonly activityId: string; readonly isCorrect: boolean }): void {
    const unlocked = this.achievements.recordQuizOutcome(payload, this.stageStore.currentUserId());
    this.notifyUnlockedBadges(unlocked);
  }

  recordTwoTruthsOutcome(payload: {
    readonly activityId: string;
    readonly isCorrect: boolean;
    readonly bluffWin: boolean;
  }): void {
    const unlocked = this.achievements.recordTwoTruthsOutcome(
      payload,
      this.stageStore.currentUserId(),
    );
    this.notifyUnlockedBadges(unlocked);
  }

  recordHotSeatTurn(activityId: string): void {
    const unlocked = this.achievements.recordHotSeatTurn(
      activityId,
      this.stageStore.currentUserId(),
    );
    this.notifyUnlockedBadges(unlocked);
  }

  recordStoryLineContribution(): void {
    this.recap.recordStoryLine();
    this.notifyUnlockedBadges(this.achievements.recordStoryLine(this.stageStore.currentUserId()));
  }

  private sendSystemGameMessage(roomId: string, text: string, onSent?: () => void): void {
    this.chatStore.sendMessage(
      text,
      (res) => {
        if (this.handleFeedback(roomId, res)) {
          onSent?.();
        }
      },
      undefined,
      undefined,
      { standalone: true },
    );
  }

  private notifyUnlockedBadges(unlocked: readonly EngagementBadgeDefinition[]): void {
    if (unlocked.length === 0 || this.destroyRef.destroyed) return;
    const titles = unlocked.map((badge) => badge.title).join(', ');
    this.toast.show(
      unlocked.length === 1 ? `Badge earned: ${titles}` : `Badges earned: ${titles}`,
    );
  }

  nominateNextSpeaker(roomId: string, speaker: RoomSpeaker): void {
    const handle = `@${speaker.name}`;
    this.sendMessage(roomId, `${handle} you're up next!`, undefined, undefined, [
      {
        userId: speaker.id,
        offset: 0,
        length: handle.length,
        displayName: speaker.name,
      },
    ]);
  }

  revealActivity(roomId: string, activityId: string): void {
    this.runEngagement(this.voiceRoomApi.revealActivity(roomId, activityId));
  }

  nextActivityTurn(roomId: string, activityId: string, speakerUserId?: string): void {
    this.runEngagement(this.voiceRoomApi.nextActivityTurn(roomId, activityId, speakerUserId));
  }

  submitStatements(
    roomId: string,
    activityId: string,
    statements: readonly string[],
    oddIndex: number,
  ): void {
    this.runEngagement(
      this.voiceRoomApi.submitStatements(roomId, { id: activityId, statements, oddIndex }),
    );
  }

  guessActivity(roomId: string, activityId: string, choice: number): void {
    this.voiceRoomApi.guessActivity(roomId, activityId, choice).subscribe({
      next: () => {
        this.stageStore.setMyActivityGuess(choice);
        this.recap.recordActivityPlay(activityId);
        this.notifyUnlockedBadges(
          this.achievements.recordActivityParticipation(activityId, this.stageStore.currentUserId()),
        );
      },
      error: (error: unknown) => this.toast.show(errorMessage(error, 'Could not save your guess.')),
    });
  }

  clearActivity(roomId: string): void {
    this.wordChainState.set(null);
    this.runRoomAction(this.voiceRoomApi.clearActivity(roomId), 'Could not clear the activity.');
  }

  openPoll(roomId: string, question: string, optionA: string, optionB: string): void {
    this.runEngagement(this.voiceRoomApi.openPoll(roomId, question, optionA, optionB));
  }

  votePoll(roomId: string, pollId: string, choice: PollChoice): void {
    this.voiceRoomApi.votePoll(roomId, pollId, choice).subscribe({
      next: (update) => {
        this.stageStore.applyEngagementUpdate(update);
        this.stageStore.setMyPollVote(choice);
        this.recap.recordPollVote(pollId);
        this.notifyUnlockedBadges(
          this.achievements.recordPollVote(pollId, this.stageStore.currentUserId()),
        );
      },
      error: (error: unknown) => this.toast.show(errorMessage(error, 'Could not save your vote.')),
    });
  }

  closePoll(roomId: string, pollId: string): void {
    this.runEngagement(this.voiceRoomApi.closePoll(roomId, pollId));
  }

  toggleMicroMic(roomId: string, enabled: boolean): void {
    this.runRoomAction(
      this.voiceRoomApi.toggleMicroMic(roomId, enabled),
      'Could not update Micro-Mic.',
    );
  }

  joinMicroMic(roomId: string): void {
    this.runRoomAction(this.voiceRoomApi.joinMicroMic(roomId), 'Micro-Mic is unavailable.');
  }

  inviteToMic(roomId: string, targetUserId: string, note: string): void {
    this.runRoomAction(
      this.voiceRoomApi.inviteToMic(roomId, targetUserId, note),
      'Could not send the mic invite.',
    );
  }

  respondToMicInvite(roomId: string, inviteId: string, accept: boolean): void {
    this.voiceRoomApi.respondToMicInvite(roomId, inviteId, accept).subscribe({
      next: () => this.stageStore.clearMicInvite(),
      error: (error: unknown) => this.toast.show(errorMessage(error, 'The mic invite expired.')),
    });
  }

  promoteMicroMic(roomId: string, targetUserId: string): void {
    this.runRoomAction(
      this.voiceRoomApi.promoteMicroMic(roomId, targetUserId),
      'Could not start the Micro-Mic pass.',
    );
  }

  extendMicroMic(roomId: string, targetUserId: string): void {
    this.runRoomAction(
      this.voiceRoomApi.extendMicroMic(roomId, targetUserId),
      'Could not extend the Micro-Mic pass.',
    );
  }

  private runEngagement(request: Observable<EngagementUpdate>): void {
    request.subscribe({
      next: (update) => this.stageStore.applyEngagementUpdate(update),
      error: (error: unknown) =>
        this.toast.show(errorMessage(error, 'Could not update room activity.')),
    });
  }

  private runRoomAction(request: Observable<void>, fallback: string): void {
    request.subscribe({
      error: (error: unknown) => this.toast.show(errorMessage(error, fallback)),
    });
  }

  toggleMute(roomId: string): void {
    this.roomStore.toggleSelfMic((res) => this.handleFeedback(roomId, res));
  }

  toggleHand(roomId: string): void {
    this.stageStore.toggleHandRaised((res) => this.handleFeedback(roomId, res));
  }

  claimStageSeat(roomId: string): void {
    this.stageStore.claimStageSeat((res) => this.handleFeedback(roomId, res));
  }

  leaveStage(roomId: string): void {
    this.stageStore.leaveStage((res) => this.handleFeedback(roomId, res));
  }

  approveRequest(roomId: string, targetId: string): void {
    this.stageStore.promoteToStage(targetId, (res) => this.handleFeedback(roomId, res));
  }

  cancelStageInvite(roomId: string, targetId: string): void {
    this.stageStore.cancelStageInvite(targetId, (res) => this.handleFeedback(roomId, res));
  }

  dismissHandRaise(roomId: string, targetId: string): void {
    this.stageStore.dismissHandRaise(targetId, (res) => this.handleFeedback(roomId, res));
  }

  toggleChatMuteForUser(roomId: string, targetUserId: string): void {
    this.chatStore.muteChatUser(targetUserId, (res) => this.handleFeedback(roomId, res));
  }

  sendStageReaction(roomId: string, reaction: BackendReaction): void {
    this.recap.recordReaction();
    this.stageStore.runRoomCommand(
      (id) => this.voiceRoomApi.sendReaction(id, reaction),
      "Couldn't send reaction.",
      undefined,
      (res) => this.handleFeedback(roomId, res),
    );
  }

  loadMoreAudience(roomId: string): void {
    this.stageStore.loadMoreAudience((res) => this.handleFeedback(roomId, res));
  }

  updateChatTopic(roomId: string, text: string): void {
    this.chatStore.setChatTopic(text, (res) => this.handleFeedback(roomId, res));
  }

  retryChat(onDone?: (ok: boolean) => void): void {
    this.chatStore.reloadMessages(onDone);
  }

  refreshChat(): void {
    this.chatStore.reloadMessages();
  }

  clearReplyTarget(): void {
    this.chatStore.setReplyTarget(null);
  }

  sendMessage(
    roomId: string,
    text: string,
    onSent?: () => void,
    tip?: string,
    mentions?: readonly CommentMentionDto[],
  ): void {
    if (this.sendingCommentState()) return;
    this.sendingCommentState.set(true);
    this.chatStore.sendMessage(
      text,
      (res) => {
        this.sendingCommentState.set(false);
        if (this.handleFeedback(roomId, res)) {
          onSent?.();
        }
      },
      tip,
      mentions,
    );
  }

  toggleMessageReaction(roomId: string, messageId: string, reaction: BackendReaction): void {
    this.chatStore.toggleReaction(messageId, reaction, (res) => this.handleFeedback(roomId, res));
  }

  commentAction(
    roomId: string,
    event: {
      action: 'reply' | 'pin' | 'copy' | 'save-note' | 'correct' | 'mute' | 'delete';
      message: DiscussionMessage;
    },
  ): void {
    const { action, message } = event;
    switch (action) {
      case 'correct': {
        if (message.gifUrl || message.isSystem) return;
        const original = this.chatStore.rawComments().find((c) => c.id === message.id);
        if (original && original.type !== 'GIF') {
          this.chatStore.setReplyTarget(
            message.author,
            original.id,
            message.text || original.content,
          );
        }
        return;
      }
      case 'reply': {
        if (message.isSystem) return;
        const selection = resolveReplySelection(message, this.chatStore.messages());
        this.chatStore.setReplyTarget(selection.displayAuthor, selection.parentCommentId);
        return;
      }
      case 'pin':
        if (this.chatStore.pinnedCommentId() === message.id) {
          this.unpinMessage(roomId);
        } else if (!message.gifUrl && !message.isSystem) {
          this.chatStore.pinMessage(message.id, (res) => this.handleFeedback(roomId, res));
        }
        return;
      case 'copy': {
        if (message.gifUrl || !message.text) return;
        if (typeof navigator === 'undefined' || !navigator.clipboard) {
          this.toast.show("Couldn't copy message.");
          return;
        }
        this.writeClipboardText(
          message.text,
          () => this.toast.show('Copied.'),
          () => this.toast.show("Couldn't copy message."),
        );
        return;
      }
      case 'save-note': {
        if (message.gifUrl || message.isSystem || !message.text) return;
        this.ensureActiveRecapSession();
        const saved = this.recap.toggleSavedMessage(message);
        this.toast.show(saved ? 'Saved to session notes.' : 'Removed from session notes.');
        return;
      }
      case 'mute':
        if (message.authorId) {
          this.toggleChatMuteForUser(roomId, message.authorId);
        }
        return;
      case 'delete':
        this.chatStore.deleteMessage(message.id, (res) => this.handleFeedback(roomId, res));
        return;
      default:
        return;
    }
  }

  unpinMessage(roomId: string): void {
    this.chatStore.pinMessage(null, (res) => this.handleFeedback(roomId, res));
  }

  searchGifs(query: string): void {
    this.klipy.search(query);
  }

  sendGif(roomId: string, item: GifItem): void {
    if (!this.canSendMessage() || this.sendingCommentState()) return;
    this.sendingCommentState.set(true);
    this.chatStore.sendGif(item, (res) => {
      if (!this.destroyRef.destroyed && this.roomStore.roomId() === roomId) {
        this.sendingCommentState.set(false);
      }
      this.handleFeedback(roomId, res);
    });
  }

  dismissSuccessorPrompt(): void {
    this.chooseSuccessorOpenState.set(false);
  }

  leaveQuietly(roomId: string, successorUserId?: string | null): void {
    this.leavingRoomState.set(true);
    this.chooseSuccessorOpenState.set(false);
    this.roomStore.leaveRoom((res) => {
      if (!res.ok && res.code === 'HOST_SUCCESSOR_REQUIRED') {
        this.leavingRoomState.set(false);
        this.chooseSuccessorOpenState.set(true);
        return;
      }
      if (!res.ok && res.code === 'SUCCESSOR_NOT_IN_ROOM') {
        this.leavingRoomState.set(false);
        this.chooseSuccessorOpenState.set(true);
        this.toast.show("They aren't in the room anymore. Pick someone else.");
        return;
      }
      if (this.handleFeedback(roomId, res)) {
        this.recap.finalizeSessionIfMeaningful();
      }
      if (!this.destroyRef.destroyed && this.roomStore.roomId() !== roomId) {
        this.recap.finalizeSessionIfMeaningful();
        void this.router.navigate(['/rooms']);
        return;
      }
      this.leavingRoomState.set(false);
    }, successorUserId);
  }

  private handleFeedback(roomId: string, res: ActionFeedback): boolean {
    if (this.destroyRef.destroyed) return false;
    const active = this.roomStore.roomId();
    if (active !== null && active !== roomId) return false;
    if (res.ok) return true;
    this.toast.show(res.message ?? "That didn't work. Try again.");
    return false;
  }

  acceptStageInvite(roomId: string, onDone?: (res: ActionFeedback) => void): void {
    this.stageStore.acceptStageInvite((res) => {
      this.handleFeedback(roomId, res);
      onDone?.(res);
    });
  }

  declineStageInvite(roomId: string, onDone?: (res: ActionFeedback) => void): void {
    this.stageStore.declineStageInvite((res) => {
      this.handleFeedback(roomId, res);
      onDone?.(res);
    });
  }

  private writeClipboardText(text: string, onSuccess: () => void, onError: () => void): void {
    void navigator.clipboard.writeText(text).then(
      () => {
        if (!this.destroyRef.destroyed) onSuccess();
      },
      () => {
        if (!this.destroyRef.destroyed) onError();
      },
    );
  }
}
