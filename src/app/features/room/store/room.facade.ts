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
import { Router } from '@angular/router';
import { AppTitleStrategy } from '../../../core/routing/app-title-strategy';
import { PlatformAudioNoticeService } from '../../../core/services/platform-audio-notice';
import { PwaService } from '../../../core/services/pwa';
import { ThemeService } from '../../../core/services/theme';
import { ToastNotifier } from '../../../core/services/toast-notifier';
import type {
  BackendReaction,
  CommentMentionDto,
  GifItem,
  UpdateVoiceRoomPayload,
} from '../../../shared/models/voice-room.model';
import { ProfilePreviewService } from '../../../shared/services/profile-preview';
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
import { LiveRoomStore } from './live-room-store';
import { RoomChatStore } from './room-chat-store';
import { RoomStageStore } from './room-stage-store';

@Service()
export class RoomFacade {
  private readonly roomStore = inject(LiveRoomStore);
  private readonly stageStore = inject(RoomStageStore);
  private readonly chatStore = inject(RoomChatStore);
  private readonly klipy = inject(KlipyGifSearch);
  private readonly voiceRoomApi = inject(VoiceRoomApi);
  private readonly profilePreviews = inject(ProfilePreviewService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastNotifier);
  private readonly destroyRef = inject(DestroyRef);
  private readonly titleStrategy = inject(AppTitleStrategy);
  private readonly pwa = inject(PwaService);
  private readonly platformAudioNotice = inject(PlatformAudioNoticeService);
  private readonly theme = inject(ThemeService);
  private readonly documentPip = inject(DocumentPipService);

  private readonly sendingCommentState = signal(false);
  readonly sendingComment: Signal<boolean> = this.sendingCommentState.asReadonly();
  private readonly reconnectingAudioState = signal(false);
  private readonly leavingRoomState = signal(false);
  readonly leavingRoom = this.leavingRoomState.asReadonly();
  readonly reconnectingAudio: Signal<boolean> = this.reconnectingAudioState.asReadonly();

  readonly roomId: Signal<string | null> = this.roomStore.roomId;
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
  readonly handCount: Signal<number> = computed(
    (): number =>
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
  readonly showIosBackgroundNotice: Signal<boolean> = computed(() =>
    this.platformAudioNotice.shouldShowNotice(Boolean(this.roomId())),
  );
  readonly iosBackgroundNoticeMessage = this.platformAudioNotice.message;
  readonly canUseMiniPlayer: boolean = this.documentPip.supported;
  readonly miniPlayerOpen: Signal<boolean> = this.documentPip.isOpen;
  readonly mutedByHost: Signal<boolean> = computed(
    (): boolean =>
      this.stageStore.isCurrentUserOnStage() &&
      (this.roomStore.audio.isMutedByHost() ||
        this.stageStore.hostMutedIds().has(this.stageStore.currentUserId()) ||
        (this.audioStatus() === 'connected' && !this.canUseMic())),
  );

  readonly speakers: Signal<readonly RoomSpeaker[]> = this.stageStore.speakers;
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
          this.leavingRoomState.set(true);
          this.toast.show(state.message || 'Room closed.');
          void this.router.navigate(['/rooms']);
        });
      }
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
      if (
        !activeRoomId ||
        !notification ||
        notification.id === lastStageInviteNotificationId
      ) {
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
        untracked(() => this.documentPip.close());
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

  notify(message: string): void {
    this.toast.show(message);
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

  toggleMiniPlayer(roomId: string): void {
    if (this.documentPip.isOpen()) {
      this.documentPip.close();
      return;
    }
    const viewState = computed(() => ({
      roomTitle: this.effectiveRoomTitle(),
      language: this.practiseLangLabel(),
      activeSpeakers: this.speakers()
        .filter((s) => s.speaking && !s.muted)
        .map((s) => s.name),
      canUseMic: this.canUseMic(),
      muted: this.muted(),
      mutedByHost: this.mutedByHost(),
      canRaiseHand: this.canRaiseHand(),
      handRaised: this.handRaised(),
      deafened: this.deafened(),
      audioSessionState: this.audioSessionState(),
      isDark: this.theme.isDark(),
    }));
    void this.documentPip.open(viewState, {
      onToggleMute: () => this.toggleMute(roomId),
      onToggleHand: () => this.toggleHand(roomId),
      onToggleDeafened: () => this.toggleDeafened(),
      onResumeAudio: () => this.resumeAudioRecovery(),
      onLeaveRoom: () => this.leaveQuietly(roomId),
    });
  }

  toggleNoiseIsolation(): void {
    this.roomStore.audio.toggleNoise((mode) => {
      if (this.destroyRef.destroyed) return;
      if (mode === 'krisp-active') {
        this.toast.show('Noise filter on.');
      } else if (mode === 'krisp-bypassed') {
        this.toast.show('Noise filter off.');
      } else {
        this.toast.show('Using standard noise filter.');
      }
    });
  }

  selectAudioDevice(deviceId: string): void {
    this.roomStore.audio.selectInputDevice(deviceId, (ok) => {
      if (!this.destroyRef.destroyed) {
        this.toast.show(ok ? 'Mic switched.' : "Couldn't switch mic.");
      }
    });
  }

  selectAudioOutputDevice(deviceId: string): void {
    this.roomStore.audio.selectOutputDevice(deviceId, (ok) => {
      if (!this.destroyRef.destroyed) {
        this.toast.show(ok ? 'Speaker switched.' : "Couldn't switch speaker.");
      }
    });
  }

  toggleDeafened(): void {
    this.roomStore.toggleDeafened((deafened) => {
      if (!this.destroyRef.destroyed) {
        this.toast.show(deafened ? 'Room audio muted.' : 'Room audio on.');
      }
    });
  }

  resumeAudioRecovery(): void {
    this.roomStore.resumeAudioRecovery((ok) => {
      if (ok && !this.destroyRef.destroyed) {
        this.toast.show('Audio is back on.');
      }
    });
  }

  dismissIosBackgroundNotice(): void {
    this.platformAudioNotice.dismiss();
  }

  refreshAudioDevices(): void {
    this.roomStore.audio.refreshAudioInputDevices();
  }

  reconnectAudio(roomId: string): void {
    if (this.reconnectingAudioState()) return;
    this.reconnectingAudioState.set(true);
    this.roomStore.reconnectAudio((res) => {
      this.reconnectingAudioState.set(false);
      this.handleFeedback(roomId, res, 'Audio reconnected.');
    });
  }

  stayLive(roomId: string): void {
    this.roomStore.stayLive(roomId);
  }

  updateRoom(roomId: string, payload: UpdateVoiceRoomPayload): void {
    this.roomStore.updateRoom(payload, (res) => this.handleFeedback(roomId, res, 'Room updated.'));
  }

  saveRoomSettings(roomId: string, payload: UpdateVoiceRoomPayload): Promise<string | null> {
    return new Promise((resolve) => {
      this.roomStore.updateRoom(payload, (res) => {
        if (res.ok) {
          this.handleFeedback(roomId, res, 'Room updated.');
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
      if (this.handleFeedback(roomId, res, 'Room ended.')) {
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
            this.handleFeedback(roomId, res, `Muted ${speaker.name}.`),
          );
        }
        return;
      case 'unmute':
        if (speaker.isYou) {
          this.toggleMute(roomId);
        } else {
          this.stageStore.setSpeakerHostMuted(speaker.id, false, (res) =>
            this.handleFeedback(roomId, res, `Unmuted ${speaker.name}.`),
          );
        }
        return;
      case 'mute-chat':
        this.toggleChatMuteForUser(roomId, speaker.id, speaker.name);
        return;
      case 'leave-stage':
        this.leaveStage(roomId);
        return;
      case 'audience':
        this.stageStore.runRoomCommand(
          (id) => this.voiceRoomApi.demoteSpeaker(id, speaker.id),
          "Couldn't move speaker to audience.",
          undefined,
          (res) => this.handleFeedback(roomId, res, `${speaker.name} moved to audience.`),
        );
        return;
      case 'remove':
        this.stageStore.runRoomCommand(
          (id) => this.voiceRoomApi.kickParticipant(id, speaker.id),
          "Couldn't remove them from the room.",
          undefined,
          (res) => this.handleFeedback(roomId, res, `${speaker.name} removed from the room.`),
        );
        return;
      case 'transfer-host':
        this.stageStore.runRoomCommand(
          (id) => this.voiceRoomApi.transferHost(id, speaker.id),
          "Couldn't transfer host.",
          undefined,
          (res) => this.handleFeedback(roomId, res, `Host role transferred to ${speaker.name}.`),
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
        this.stageStore.inviteToStage(listener.id, (res) =>
          this.handleFeedback(roomId, res, `Invited ${listener.name} to stage.`),
        );
        return;
      case 'cancel-invite':
        this.stageStore.cancelStageInvite(listener.id, (res) =>
          this.handleFeedback(roomId, res, `Canceled invite for ${listener.name}.`),
        );
        return;
      case 'dismiss-hand':
        this.dismissHandRaise(roomId, listener.id, listener.name);
        return;
      case 'mute-chat':
        this.toggleChatMuteForUser(roomId, listener.id, listener.name);
        return;
      case 'transfer-host':
        this.stageStore.runRoomCommand(
          (id) => this.voiceRoomApi.transferHost(id, listener.id),
          "Couldn't transfer host.",
          undefined,
          (res) => this.handleFeedback(roomId, res, `Host role transferred to ${listener.name}.`),
        );
        return;
      case 'remove':
        this.stageStore.runRoomCommand(
          (id) => this.voiceRoomApi.kickParticipant(id, listener.id),
          "Couldn't remove them from the room.",
          undefined,
          (res) => this.handleFeedback(roomId, res, `${listener.name} removed from room.`),
        );
        return;
      default:
        return;
    }
  }

  toggleMute(roomId: string): void {
    this.roomStore.toggleSelfMic((res) => {
      if (res.ok && !this.muted()) {
        this.handleFeedback(roomId, res, 'Mic on.');
      } else {
        this.handleFeedback(roomId, res);
      }
    });
  }

  toggleHand(roomId: string): void {
    const wasRaised = this.handRaised();
    this.stageStore.toggleHandRaised((res) =>
      this.handleFeedback(roomId, res, wasRaised ? 'Hand lowered.' : 'Hand raised.'),
    );
  }

  claimStageSeat(roomId: string): void {
    this.stageStore.claimStageSeat((res) => this.handleFeedback(roomId, res, 'Joined the stage.'));
  }

  leaveStage(roomId: string): void {
    this.stageStore.leaveStage((res) => this.handleFeedback(roomId, res, 'Returned to audience.'));
  }

  approveRequest(roomId: string, targetId: string): void {
    const name = this.stageStore.resolveDisplayName(targetId, 'Listener');
    this.stageStore.promoteToStage(targetId, (res) =>
      this.handleFeedback(roomId, res, `Accepted ${name} onto stage.`),
    );
  }

  cancelStageInvite(roomId: string, targetId: string): void {
    const name = this.stageStore.resolveDisplayName(targetId, 'Listener');
    this.stageStore.cancelStageInvite(targetId, (res) =>
      this.handleFeedback(roomId, res, `Canceled invite for ${name}.`),
    );
  }

  dismissHandRaise(roomId: string, targetId: string, name?: string): void {
    const label = name ?? this.stageStore.resolveDisplayName(targetId, 'Listener');
    this.stageStore.dismissHandRaise(targetId, (res) =>
      this.handleFeedback(roomId, res, `Declined ${label}'s hand.`),
    );
  }

  toggleChatMuteForUser(roomId: string, targetUserId: string, displayName: string): void {
    const wasMuted = this.chatStore.chatMutedUsers().has(targetUserId);
    this.chatStore.muteChatUser(targetUserId, (res) =>
      this.handleFeedback(
        roomId,
        res,
        wasMuted ? `Unmuted ${displayName} in chat.` : `Muted ${displayName} in chat.`,
      ),
    );
  }

  sendStageReaction(roomId: string, reaction: BackendReaction): void {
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
    this.chatStore.setChatTopic(text, (res) =>
      this.handleFeedback(roomId, res, 'Chat topic updated.'),
    );
  }

  retryChat(onDone?: (ok: boolean) => void): void {
    this.chatStore.reloadMessages((ok) => {
      if (ok && !this.destroyRef.destroyed) {
        this.toast.show('Chat loaded.');
      }
      onDone?.(ok);
    });
  }

  refreshChat(): void {
    this.chatStore.reloadMessages((ok) => {
      if (ok && !this.destroyRef.destroyed) {
        this.toast.show('Chat updated.');
      }
    });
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
      action: 'reply' | 'pin' | 'copy' | 'correct' | 'mute' | 'delete';
      message: DiscussionMessage;
    },
  ): void {
    const { action, message } = event;
    switch (action) {
      case 'correct': {
        if (message.gifUrl) return;
        const original = this.chatStore.rawComments().find((c) => c.id === message.id);
        if (original && original.type !== 'GIF') {
          this.chatStore.setReplyTarget(message.author, original.id, message.text || original.content);
        }
        return;
      }
      case 'reply': {
        const selection = resolveReplySelection(message, this.chatStore.messages());
        this.chatStore.setReplyTarget(selection.displayAuthor, selection.parentCommentId);
        return;
      }
      case 'pin':
        if (this.chatStore.pinnedCommentId() === message.id) {
          this.unpinMessage(roomId);
        } else if (!message.gifUrl) {
          this.chatStore.pinMessage(message.id, (res) =>
            this.handleFeedback(roomId, res, 'Pinned comment.'),
          );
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
      case 'mute':
        if (message.authorId) {
          this.toggleChatMuteForUser(roomId, message.authorId, message.author);
        }
        return;
      case 'delete':
        this.chatStore.deleteMessage(message.id, (res) =>
          this.handleFeedback(roomId, res, 'Deleted.'),
        );
        return;
      default:
        return;
    }
  }

  unpinMessage(roomId: string): void {
    this.chatStore.pinMessage(null, (res) => this.handleFeedback(roomId, res, 'Unpinned.'));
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
        this.notify("They aren't in the room anymore. Pick someone else.");
        return;
      }
      this.handleFeedback(roomId, res, 'Left the room.');
      if (!this.destroyRef.destroyed && this.roomStore.roomId() !== roomId) {
        void this.router.navigate(['/rooms']);
        return;
      }
      this.leavingRoomState.set(false);
    }, successorUserId);
  }

  private handleFeedback(roomId: string, res: ActionFeedback, successMessage?: string): boolean {
    if (this.destroyRef.destroyed) return false;
    const active = this.roomStore.roomId();
    if (active !== null && active !== roomId) return false;
    if (res.ok) {
      if (successMessage) {
        //this.toast.show(successMessage);
      }
      return true;
    }
    this.toast.show(res.message ?? "That didn't work. Try again.");
    return false;
  }

  acceptStageInvite(roomId: string, onDone?: (res: ActionFeedback) => void): void {
    this.stageStore.acceptStageInvite((res) => {
      this.handleFeedback(roomId, res, 'Joined stage muted.');
      onDone?.(res);
    });
  }

  declineStageInvite(roomId: string, onDone?: (res: ActionFeedback) => void): void {
    this.stageStore.declineStageInvite((res) => {
      this.handleFeedback(roomId, res, 'Stage invite declined.');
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
