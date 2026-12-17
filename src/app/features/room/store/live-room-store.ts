import { isPlatformBrowser } from '@angular/common';
import {
  computed,
  DestroyRef,
  effect,
  inject,
  linkedSignal,
  PLATFORM_ID,
  Service,
  signal,
  untracked,
} from '@angular/core';
import { finalize } from 'rxjs';
import { IdentityStore } from '../../../core/auth/identity';
import { ApiError, errorMessage } from '../../../core/http/http-error.interceptor';
import { AudioSessionService } from '../../../core/services/audio-session';
import { GoogleAnalyticsService } from '../../../core/services/google-analytics';
import { MediaSessionService } from '../../../core/services/media-session';
import { WakeLockService } from '../../../core/services/wake-lock';
import { PushNotificationsService } from '../../notifications/data-access/push-notifications.service';
import type {
  RoomJoinSnapshot,
  RoomSessionDto,
  UpdateVoiceRoomPayload,
} from '../../../shared/models/voice-room.model';
import { RoomsApi } from '../../rooms/data-access/rooms-api';
import { LiveKitAudioEngine } from '../data-access/livekit-audio-engine';
import { VoiceRecoveryService } from '../data-access/voice-recovery';
import { VoiceRoomApi } from '../data-access/voice-room-api';
import type { ActionFeedback, RoomConnectionState } from '../models/live-room.model';
import type { NetworkModeChange } from '../models/livekit.model';
import { RoomChatStore } from './room-chat-store';
import { RoomStageStore } from './room-stage-store';

type RoomLeaveReason =
  'user_left' | 'room_switch' | 'sign_out' | 'pagehide' | 'kicked' | 'host_ended' | 'host_absent';

/** Per-room analytics accounting. Internal only: roomId is never sent. */
interface RoomAnalyticsSession {
  roomId: string;
  joinedAtMs: number;
  language: string;
  speakingAccumMs: number;
  speakingSinceMs: number | null;
  /** Portion of this session's speaking already added to the stored cumulative total. */
  speakingPersistedMs: number;
  micToggleCount: number;
  participantCountMax: number;
  milestonesFired: Set<number>;
}

const SPEAKING_MILESTONES_SEC = [60, 300, 900, 1800] as const;
const ACTIVATION_SPEAKING_SEC = 60;
const MAX_ANALYTICS_SEC = 86_400;
const CUM_SPEAKING_MS_KEY = 'sadafm_ga_cum_speaking_ms';
const ACTIVATION_DONE_KEY = 'sadafm_ga_activation_completed';

@Service()
export class LiveRoomStore {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly roomsApi = inject(RoomsApi);
  private readonly voiceRoomApi = inject(VoiceRoomApi);
  private readonly identity = inject(IdentityStore);
  private readonly wakeLock = inject(WakeLockService);
  private readonly audioSession = inject(AudioSessionService);
  private readonly mediaSession = inject(MediaSessionService);
  private readonly recovery = inject(VoiceRecoveryService);
  private readonly analytics = inject(GoogleAnalyticsService);
  private readonly pushNotifications = inject(PushNotificationsService, {
    optional: true,
  });

  readonly stage = inject(RoomStageStore);
  readonly chat = inject(RoomChatStore);
  readonly audio = inject(LiveKitAudioEngine);
  readonly audioSessionState = this.recovery.audioSessionState;
  readonly deafened = this.audio.deafened;

  private unbindAudioEvents: (() => void) | null = null;
  private networkModeQueue: NetworkModeChange[] = [];
  private flushingNetworkMode = false;
  private signingOut = false;
  private endingRoom = false;
  private transitioning = false;
  /** Wall-clock ms when the current room was joined; null when not in a room. */
  private joinedAtMs: number | null = null;
  /** Room id speak_started already fired for; reset on each join. */
  private speakStartedRoomId: string | null = null;
  private lastMicDeniedAtMs = 0;
  private analyticsSession: RoomAnalyticsSession | null = null;
  private speakingTickTimer: ReturnType<typeof setInterval> | null = null;
  /** In-memory fallback when localStorage is unavailable (private mode). */
  private activationReportedInMemory = false;
  private readonly pendingTransitions: (() => void)[] = [];
  private readonly snapshotLoading = signal(false);
  private checkedPresenceForUserId: string | null = null;

  private readonly rememberedRoom = linkedSignal<boolean, string | null>({
    source: () => this.identity.isAuthenticated(),
    computation: (signedIn, previous) => (signedIn ? (previous?.value ?? null) : null),
  });
  readonly resumeRoomId = this.rememberedRoom.asReadonly();

  private readonly focusStageTickState = signal(0);
  readonly focusStageTick = this.focusStageTickState.asReadonly();

  private readonly connectionStateSignal = signal<RoomConnectionState>({
    status: 'idle',
  });
  readonly connectionState = this.connectionStateSignal.asReadonly();

  readonly room = this.stage.room;
  readonly roomId = this.stage.roomId;
  readonly practiseLangLabel = this.stage.practiseLangLabel;
  readonly roomLoading = computed(() => this.connectionStateSignal().status === 'joining');
  readonly roomError = computed<string | null>(() => {
    const state = this.connectionStateSignal();
    return state.status === 'error' || state.status === 'ended' || state.status === 'kicked'
      ? state.message
      : null;
  });
  readonly muted = computed(() => !this.audio.micOn());
  readonly effectiveRoomTopic = computed(
    () => this.chat.pinnedTopic() || this.stage.room()?.topic || '',
  );
  readonly messagesLoading = computed(() => this.snapshotLoading() || this.chat.loading());

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.stopSpeakingTicker();
      this.teardownAudioEvents();
      this.deactivateBackgroundAudio();
    });

    // Speaking time is mic-on time (the same proxy speak_started already
    // used), observed here so host unmutes / stage promotions count too,
    // not only self toggles.
    effect(() => {
      const micOn = this.audio.micOn();
      const roomId = this.stage.roomId();
      const participants = this.stage.isLiveKitPresenceActive()
        ? this.stage.speakers().length + this.stage.listeners().length
        : (this.stage.room()?.participantCount ?? 0);
      untracked(() => {
        this.observeParticipantCount(roomId, participants);
        this.observeMicState(roomId, micOn);
      });
    });

    if (isPlatformBrowser(this.platformId) && typeof window !== 'undefined') {
      const onPageHide = (): void => this.trackPageHideExit();
      const onPageShow = (event: PageTransitionEvent): void => {
        // Restored from bfcache after a pagehide exit was already reported:
        // start a fresh accounting session so a later leave is not lost
        // (the room duration is then split across the two reports).
        if (!event.persisted || this.analyticsSession) return;
        const roomId = this.stage.roomId();
        if (roomId) this.beginAnalyticsSession(roomId, this.stage.room()?.targetLanguage ?? '');
      };
      window.addEventListener('pagehide', onPageHide);
      window.addEventListener('pageshow', onPageShow);
      this.destroyRef.onDestroy(() => {
        window.removeEventListener('pagehide', onPageHide);
        window.removeEventListener('pageshow', onPageShow);
      });
    }

    effect(() => {
      const id = this.stage.roomId();
      const room = this.stage.room();
      const micOn = this.audio.micOn();
      const canPublish = this.audio.canPublish();
      const deafened = this.audio.deafened();
      if (!id || !room || !this.mediaSession.active()) return;
      this.mediaSession.updateMetadata(
        this.stage.effectiveRoomTitle(),
        this.stage.hostName(),
        this.resolveHostArtworkUrl(),
      );
      this.mediaSession.updateMicrophoneState(micOn, canPublish);
      this.mediaSession.updatePlaybackState(deafened ? 'paused' : 'playing');
    });

    effect((onCleanup) => {
      const signedIn = this.identity.isAuthenticated();
      const userId = this.identity.me()?.id ?? null;
      if (!signedIn || !userId) {
        this.checkedPresenceForUserId = null;
        return;
      }
      if (!isPlatformBrowser(this.platformId) || this.checkedPresenceForUserId === userId) {
        return;
      }
      this.checkedPresenceForUserId = userId;
      if (this.stage.roomId()) return;
      const sub = this.roomsApi.getUserPresence(userId).subscribe({
        next: (presence) => {
          if (!this.stage.roomId()) {
            this.rememberRoom(presence.live ? presence.roomId : null);
          }
        },
        error: () => {
          // Best-effort startup recovery; ignore transient network errors.
        },
      });
      onCleanup(() => sub.unsubscribe());
    });
  }

  rememberRoom(roomId: string | null): void {
    this.rememberedRoom.set(roomId);
  }

  triggerStageFocus(): void {
    this.focusStageTickState.update((n): number => n + 1);
  }

  enterRoom(roomId: string, onDone?: (entered: boolean) => void): void {
    this.runSerialized((release) => {
      this.joinRoom(roomId, (entered) => {
        release();
        onDone?.(entered);
      });
    });
  }

  leaveRoom(onDone?: (res: ActionFeedback) => void, successorUserId?: string | null): void {
    this.runSerialized((release) => {
      // Capture before exitRoom tears the room state down.
      const wasInRoom = this.roomId() !== null;
      const exitParams = wasInRoom
        ? this.snapshotExitParams(this.signingOut ? 'sign_out' : 'user_left')
        : null;
      this.exitRoom((res) => {
        if (res.ok && !this.signingOut) {
          this.pushNotifications?.recordHighIntent();
        }
        if (res.ok && wasInRoom) {
          this.finalizeAnalyticsSession();
          this.trackEvent('room_left', exitParams ?? undefined);
        }
        release();
        onDone?.(res);
      }, successorUserId);
    });
  }

  private trackMicPermissionDenied(source: string): void {
    const now = Date.now();
    if (now - this.lastMicDeniedAtMs < 10_000) return;
    this.lastMicDeniedAtMs = now;
    this.analytics.sendEvent('mic_permission_denied', { source });
  }

  /** Guarded send: analytics must never break room logic. */
  private trackEvent(eventName: string, params?: Record<string, string | number>): void {
    try {
      this.analytics.sendEvent(eventName, params);
    } catch {
      // Best-effort only.
    }
  }

  private boundedSec(ms: number): number {
    if (!Number.isFinite(ms)) return 0;
    return Math.min(MAX_ANALYTICS_SEC, Math.max(0, Math.round(ms / 1000)));
  }

  private boundedCount(value: number, max: number): number {
    if (!Number.isFinite(value)) return 0;
    return Math.min(max, Math.max(0, Math.round(value)));
  }

  private cleanLanguage(language: string | null | undefined): string {
    const clean = (language ?? '').trim();
    return /^[a-zA-Z-]{2,16}$/.test(clean) ? clean : '';
  }

  private currentRole(): 'host' | 'moderator' | 'speaker' | 'listener' {
    try {
      if (this.stage.isHost()) return 'host';
      if (this.stage.isModerator()) return 'moderator';
      if (this.stage.isCurrentUserOnStage()) return 'speaker';
    } catch {
      // Fall through to listener.
    }
    return 'listener';
  }

  private beginAnalyticsSession(roomId: string, language: string): void {
    this.stopSpeakingTicker();
    const now = Date.now();
    this.joinedAtMs = now;
    this.speakStartedRoomId = null;
    this.analyticsSession = {
      roomId,
      joinedAtMs: now,
      language: this.cleanLanguage(language),
      speakingAccumMs: 0,
      speakingSinceMs: null,
      speakingPersistedMs: 0,
      micToggleCount: 0,
      participantCountMax: 0,
      milestonesFired: new Set(),
    };
    // Mic may already be on (host join): counts as speaking from join.
    this.observeMicState(roomId, this.audio.micOn());
  }

  private finalizeAnalyticsSession(): void {
    this.stopSpeakingTicker();
    this.analyticsSession = null;
    this.speakStartedRoomId = null;
    this.joinedAtMs = null;
  }

  private sessionSpeakingMs(session: RoomAnalyticsSession, now = Date.now()): number {
    return (
      session.speakingAccumMs +
      (session.speakingSinceMs === null ? 0 : Math.max(0, now - session.speakingSinceMs))
    );
  }

  private observeParticipantCount(roomId: string | null, count: number): void {
    const session = this.analyticsSession;
    if (!session || !roomId || session.roomId !== roomId) return;
    session.participantCountMax = Math.max(
      session.participantCountMax,
      this.boundedCount(count, 1000),
    );
  }

  private observeMicState(roomId: string | null, micOn: boolean): void {
    const session = this.analyticsSession;
    if (!session || !roomId || session.roomId !== roomId) return;
    const now = Date.now();
    if (micOn && session.speakingSinceMs === null) {
      session.speakingSinceMs = now;
      this.startSpeakingTicker();
      if (this.speakStartedRoomId !== roomId) {
        this.speakStartedRoomId = roomId;
        this.trackEvent('speak_started', {
          time_to_speak_sec: this.boundedSec(now - session.joinedAtMs),
          ...(session.language ? { language: session.language } : {}),
          role: this.currentRole(),
        });
      }
    } else if (!micOn && session.speakingSinceMs !== null) {
      session.speakingAccumMs += Math.max(0, now - session.speakingSinceMs);
      session.speakingSinceMs = null;
      this.stopSpeakingTicker();
      this.checkSpeakingProgress(session);
    }
  }

  private startSpeakingTicker(): void {
    if (this.speakingTickTimer !== null) return;
    this.speakingTickTimer = setInterval(() => {
      const session = this.analyticsSession;
      if (!session || session.speakingSinceMs === null) {
        this.stopSpeakingTicker();
        return;
      }
      this.checkSpeakingProgress(session);
    }, 5000);
  }

  private stopSpeakingTicker(): void {
    if (this.speakingTickTimer !== null) {
      clearInterval(this.speakingTickTimer);
      this.speakingTickTimer = null;
    }
  }

  /** Milestones (per room session) + once-per-browser activation. */
  private checkSpeakingProgress(session: RoomAnalyticsSession): void {
    try {
      const speakingMs = this.sessionSpeakingMs(session);
      for (const milestone of SPEAKING_MILESTONES_SEC) {
        if (speakingMs >= milestone * 1000 && !session.milestonesFired.has(milestone)) {
          session.milestonesFired.add(milestone);
          this.trackEvent('speaking_milestone', {
            milestone_sec: milestone,
            speaking_sec: this.boundedSec(speakingMs),
            ...(session.language ? { language: session.language } : {}),
          });
        }
      }
      this.checkActivation(session, speakingMs);
    } catch {
      // Best-effort only.
    }
  }

  private checkActivation(session: RoomAnalyticsSession, speakingMs: number): void {
    if (this.activationReportedInMemory) return;
    let storedCumMs = 0;
    let storage: Storage | null = null;
    try {
      storage = typeof window !== 'undefined' ? window.localStorage : null;
      if (storage?.getItem(ACTIVATION_DONE_KEY) === '1') {
        this.activationReportedInMemory = true;
        return;
      }
      storedCumMs = Math.max(0, Number(storage?.getItem(CUM_SPEAKING_MS_KEY)) || 0);
    } catch {
      storage = null;
    }
    const cumulativeMs = storedCumMs + Math.max(0, speakingMs - session.speakingPersistedMs);
    // Persist progress so speaking split across rooms still activates.
    try {
      storage?.setItem(CUM_SPEAKING_MS_KEY, String(Math.round(cumulativeMs)));
      session.speakingPersistedMs = speakingMs;
    } catch {
      // Storage full/blocked: in-memory flag below still dedupes this tab.
    }
    if (cumulativeMs < ACTIVATION_SPEAKING_SEC * 1000) return;
    this.activationReportedInMemory = true;
    try {
      storage?.setItem(ACTIVATION_DONE_KEY, '1');
    } catch {
      // See above.
    }
    this.trackEvent('activation_completed', {
      activation_type: 'first_speak',
      speaking_sec: this.boundedSec(cumulativeMs),
      ...(session.language ? { language: session.language } : {}),
    });
  }

  /**
   * Exit params as of now, without clearing the session: the caller only
   * finalizes (and sends) once the exit is confirmed, so a failed leave
   * keeps accounting. Role/language are read before teardown wipes them.
   */
  private snapshotExitParams(leaveReason: RoomLeaveReason): Record<string, string | number> | null {
    const session = this.analyticsSession;
    if (!session) {
      return this.joinedAtMs === null
        ? { leave_reason: leaveReason, role: this.currentRole() }
        : {
            duration_seconds: this.boundedSec(Date.now() - this.joinedAtMs),
            room_duration_seconds: this.boundedSec(Date.now() - this.joinedAtMs),
            leave_reason: leaveReason,
            role: this.currentRole(),
          };
    }
    this.checkSpeakingProgress(session);
    const now = Date.now();
    const durationMs = Math.max(0, now - session.joinedAtMs);
    const speakingMs = Math.min(durationMs, this.sessionSpeakingMs(session, now));
    const language = session.language || this.cleanLanguage(this.stage.room()?.targetLanguage);
    return {
      duration_seconds: this.boundedSec(durationMs),
      // room_duration_seconds duplicates duration_seconds under a second
      // name so GA4 can register it as a custom metric; the original
      // parameter is already registered as a dimension and GA4 will not
      // register the same parameter as both.
      room_duration_seconds: this.boundedSec(durationMs),
      speaking_sec: this.boundedSec(speakingMs),
      listening_sec: this.boundedSec(durationMs - speakingMs),
      mic_toggle_count: this.boundedCount(session.micToggleCount, 10_000),
      participant_count_max: this.boundedCount(session.participantCountMax, 1000),
      leave_reason: leaveReason,
      ...(language ? { language } : {}),
      role: this.currentRole(),
    };
  }

  /** Report an exit that bypasses leaveRoom (kick, host end, pagehide). */
  private trackForcedExit(eventName: 'room_left' | 'room_ended', reason: RoomLeaveReason): void {
    if (!this.analyticsSession && this.joinedAtMs === null) return;
    const params = this.snapshotExitParams(reason);
    this.finalizeAnalyticsSession();
    this.trackEvent(eventName, params ?? undefined);
  }

  private trackPageHideExit(): void {
    if (!this.analyticsSession || !this.stage.roomId()) return;
    this.trackForcedExit('room_left', 'pagehide');
  }

  signOut(): void {
    if (this.signingOut) return;
    this.signingOut = true;
    this.leaveRoom(() => {
      this.signingOut = false;
      this.identity.signOut();
    });
  }

  reconnectAudio(onDone?: (res: ActionFeedback) => void): void {
    const id = this.roomId();
    if (!id) {
      onDone?.({ ok: false, message: 'No active room.' });
      return;
    }
    const generation = this.stage.generation();
    const chatRevision = this.chat.revision();
    const stageBefore = this.stage.stage();
    const roomBefore = this.room();
    this.voiceRoomApi.join(id).subscribe({
      next: (session) => {
        if (generation !== this.stage.generation()) {
          onDone?.({ ok: false });
          return;
        }
        if (session.isChatMuted !== undefined && chatRevision === this.chat.revision()) {
          this.chat.setChatMuted(session.isChatMuted);
        }
        const snapshot =
          chatRevision === this.chat.revision() &&
          this.stage.stage() === stageBefore &&
          this.room() === roomBefore
            ? session.snapshot
            : undefined;
        if (snapshot) {
          this.stage.applySessionStart(session);
          this.applyJoinSnapshot(snapshot);
        }
        this.audio.connectSession(session, (connected) => {
          if (generation !== this.stage.generation()) {
            onDone?.({ ok: false });
            return;
          }
          this.recovery.syncConnectionResult(connected);
          if (connected && !snapshot) this.resyncRoomSnapshot(id);
          onDone?.(connected ? { ok: true } : { ok: false, message: "Couldn't reconnect audio." });
        });
      },
      error: (err: unknown) => {
        onDone?.({
          ok: false,
          message: errorMessage(err, "Couldn't reconnect audio."),
        });
      },
    });
  }

  resumeAudioRecovery(onDone?: (ok: boolean) => void): void {
    void this.recovery.resumeFromUserGesture().then((ok) => onDone?.(ok));
  }

  toggleDeafened(onDone?: (deafened: boolean) => void): void {
    void this.audio.toggleDeafened().then((deafened) => onDone?.(deafened));
  }

  endRoom(onDone?: (res: ActionFeedback) => void): void {
    const id = this.roomId();
    if (!id) {
      onDone?.({ ok: false, message: 'No active room.' });
      return;
    }
    if (this.endingRoom) return;
    this.endingRoom = true;
    const generation = this.stage.generation();
    this.roomsApi.closeRoom(id).subscribe({
      next: () => {
        this.endingRoom = false;
        if (generation !== this.stage.generation()) {
          onDone?.({ ok: true });
          return;
        }
        // The host ending the room is not a room_left (leaveRoom never runs
        // here), so report it as its own event with the same session params.
        this.trackForcedExit('room_ended', 'host_ended');
        this.teardownAudioEvents();
        this.deactivateBackgroundAudio();
        this.resetAll();
        this.rememberRoom(null);
        this.audio.disconnectSession(() => onDone?.({ ok: true }));
      },
      error: (err: unknown) => {
        this.endingRoom = false;
        onDone?.({
          ok: false,
          message: errorMessage(err, "Couldn't end the room."),
        });
      },
    });
  }

  updateRoom(patch: UpdateVoiceRoomPayload, onDone?: (res: ActionFeedback) => void): void {
    const id = this.roomId();
    if (!id) {
      onDone?.({ ok: false, message: 'No active room.' });
      return;
    }
    const generation = this.stage.generation();
    this.roomsApi.updateRoom(id, patch).subscribe({
      next: (updated) => {
        if (generation === this.stage.generation()) this.stage.patchRoom(updated);
        onDone?.({ ok: true });
      },
      error: (err: unknown) => {
        onDone?.({
          ok: false,
          message: errorMessage(err, "Couldn't update the room."),
        });
      },
    });
  }

  toggleSelfMic(onDone?: (res: ActionFeedback) => void): void {
    if (
      this.audio.isMutedByHost() ||
      (this.stage.isCurrentUserOnStage() &&
        this.audio.status() === 'connected' &&
        !this.audio.canPublish())
    ) {
      onDone?.({
        ok: false,
        message: this.stage.micLockedByTurn()
          ? 'Wait for your Hot Seat turn to use the mic.'
          : 'The host muted your mic.',
      });
      return;
    }
    if (!this.audio.canPublish()) {
      onDone?.({ ok: false, message: 'Join the stage to use your mic.' });
      return;
    }
    if (this.audio.status() !== 'connected') {
      onDone?.({
        ok: false,
        message: 'Audio is still connecting. Give it a second.',
      });
      return;
    }
    this.audio.toggleMic((ok) => {
      if (ok) {
        if (this.analyticsSession) this.analyticsSession.micToggleCount += 1;
        this.trackEvent('mic_toggled', {
          mic_state: this.audio.micOn() ? 'on' : 'off',
        });
        // speak_started (with time_to_speak_sec) fires from the mic-state
        // effect, which also covers host unmute / promotion.
      } else if ((this.audio.micError() ?? '').toLowerCase().includes('blocked')) {
        this.trackMicPermissionDenied('mic_toggle');
      }
      onDone?.(ok ? { ok: true } : { ok: false, message: this.audio.micError() ?? 'Mic error.' });
    });
  }

  private runSerialized(work: (release: () => void) => void): void {
    const start = (): void => {
      this.transitioning = true;
      let released = false;
      work(() => {
        if (released) return;
        released = true;
        this.transitioning = false;
        this.pendingTransitions.shift()?.();
      });
    };
    if (this.transitioning) {
      this.pendingTransitions.push(start);
    } else {
      start();
    }
  }

  private joinRoom(roomId: string, onDone: (entered: boolean) => void): void {
    if (!isPlatformBrowser(this.platformId) || !roomId) {
      onDone(false);
      return;
    }
    // Opening an admitted room is navigation, not a second admission. Audio recovery
    // already has its own retry path and must not be replaced while returning to the room.
    if (this.roomId() === roomId) {
      onDone(true);
      return;
    }

    const proceedJoin = (isSwitch = false): void => {
      // Target room language is not known until the join session returns,
      // so room_join_started carries no language (room_joined does).
      this.trackEvent('room_join_started', {
        join_type: isSwitch ? 'switch' : 'initial',
      });
      this.connectionStateSignal.set({ status: 'joining', roomId });
      this.teardownAudioEvents();
      const generation = this.stage.bumpGeneration();

      this.voiceRoomApi.join(roomId).subscribe({
        next: (session) => {
          if (generation !== this.stage.generation()) {
            onDone(false);
            return;
          }
          this.stage.applySessionStart(session);
          if (session.isChatMuted !== undefined) this.chat.setChatMuted(session.isChatMuted);
          if (session.snapshot) this.applyJoinSnapshot(session.snapshot);
          this.rememberRoom(session.room.id);
          this.bindRealtimeStreams(session.room.id);
          if (!session.snapshot) this.resyncRoomSnapshot(session.room.id);
          this.activateBackgroundAudio(session);

          this.audio.connectSession(session, (connected) => {
            if (generation !== this.stage.generation()) {
              onDone(false);
              return;
            }
            this.recovery.syncConnectionResult(connected);
            if (connected) {
              this.connectionStateSignal.set({
                status: 'connected',
                roomId: session.room.id,
              });
            } else {
              this.connectionStateSignal.set({
                status: 'error',
                message: "You're in the room, but audio didn't start. Tap Retry audio.",
              });
            }
            const language = session.room.targetLanguage?.trim() ?? '';
            this.beginAnalyticsSession(session.room.id, language);
            if (!connected) {
              this.analytics.sendEvent('room_join_failed', {
                reason: 'audio_connect',
              });
            }
            const profile = this.identity.me();
            const learning = profile?.learningLanguages ?? [];
            const base = (code: string): string => code.split('-')[0]?.toLowerCase() ?? '';
            const params: Record<string, string> = {};
            if (language) {
              params['language'] = language;
              params['target_language'] = language;
              params['matches_target'] = learning.some(
                (entry) => base(entry.languageCode) === base(language),
              )
                ? 'true'
                : 'false';
            }
            if (profile?.nativeLanguage) {
              params['native_language'] = profile.nativeLanguage;
            }
            this.analytics.sendEvent(
              'room_joined',
              Object.keys(params).length > 0 ? params : undefined,
            );
            onDone(true);
          });
        },
        error: (err: unknown) => {
          if (generation === this.stage.generation()) {
            this.teardownAudioEvents();
            this.deactivateBackgroundAudio();
            this.resetAll();
            this.rememberRoom(null);
            const kicked =
              err instanceof ApiError &&
              err.type === 'urn:SadaFM:live-communication:problem:kicked-from-room';
            const missing =
              err instanceof ApiError &&
              (err.status === 404 ||
                err.type === 'urn:SadaFM:live-communication:problem:voice-room-not-found');
            this.analytics.sendEvent('room_join_failed', {
              reason: kicked
                ? 'kicked'
                : missing
                  ? 'not_found'
                  : err instanceof ApiError && err.status === 0
                    ? 'network'
                    : err instanceof ApiError && (err.status === 401 || err.status === 403)
                      ? 'auth'
                      : 'api_error',
            });
            this.connectionStateSignal.set({
              // A removed user joins again: reuse the 'kicked' flow (toast + back to /rooms)
              // instead of stranding them on the room page's dead-end error screen.
              status: kicked ? 'kicked' : missing ? 'ended' : 'error',
              unavailableRoomId:
                kicked || missing || (err instanceof ApiError && err.status === 403)
                  ? roomId
                  : undefined,
              message: errorMessage(
                err,
                missing ? "This room doesn't exist anymore." : "Couldn't join this room.",
              ),
            });
          }
          onDone(false);
        },
      });
    };

    if (this.roomId() && this.roomId() !== roomId) {
      // Switching rooms: leaving the previous one is a real leave.
      const exitParams = this.snapshotExitParams('room_switch');
      this.exitRoom((left) => {
        if (!left.ok) {
          this.connectionStateSignal.set({
            status: 'error',
            message: left.message ?? "Couldn't leave the previous room.",
          });
          onDone(false);
          return;
        }
        this.finalizeAnalyticsSession();
        this.trackEvent('room_left', exitParams ?? undefined);
        proceedJoin(true);
      });
      return;
    }

    proceedJoin();
  }

  private exitRoom(onDone: (res: ActionFeedback) => void, successorUserId?: string | null): void {
    const id = this.roomId();
    if (this.stage.isHost() && id) {
      this.voiceRoomApi.leave(id, successorUserId).subscribe({
        next: () => {
          this.teardownAudioEvents();
          this.deactivateBackgroundAudio();
          this.resetAll();
          this.rememberRoom(null);
          this.audio.disconnectSession(() => onDone({ ok: true }));
        },
        error: (err: unknown) => {
          const code = this.problemCode(err);
          onDone({
            ok: false,
            ...(code ? { code } : {}),
            message: errorMessage(err, "Couldn't leave the room."),
          });
        },
      });
      return;
    }
    this.teardownAudioEvents();
    this.deactivateBackgroundAudio();
    this.resetAll();
    this.rememberRoom(null);
    this.audio.disconnectSession(() => {
      if (!id) {
        onDone({ ok: true });
        return;
      }
      this.voiceRoomApi.leave(id, successorUserId).subscribe({
        next: () => onDone({ ok: true }),
        error: (err: unknown) =>
          onDone({
            ok: false,
            message: errorMessage(err, "Audio off — couldn't confirm you left."),
          }),
      });
    });
  }

  private problemCode(err: unknown): string | undefined {
    if (typeof err !== 'object' || err === null) return undefined;
    const body: unknown = Reflect.get(err, 'error');
    if (typeof body !== 'object' || body === null) return undefined;
    const type: unknown = Reflect.get(body, 'type');
    if (typeof type !== 'string') return undefined;
    if (type.endsWith(':host-successor-required')) return 'HOST_SUCCESSOR_REQUIRED';
    if (type.endsWith(':successor-not-in-room')) return 'SUCCESSOR_NOT_IN_ROOM';
    return undefined;
  }

  private applyJoinSnapshot(snapshot: RoomJoinSnapshot): void {
    this.stage.applyJoinSnapshot(snapshot);
    this.chat.applyChatState(snapshot.chat);
  }

  private resyncRoomSnapshot(roomId: string): void {
    const roomBefore = this.room();
    if (roomBefore?.id !== roomId) return;
    const generation = this.stage.generation();
    const stageBefore = this.stage.stage();
    const audienceBefore = this.stage.audienceIds();
    const chatRevisionBefore = this.chat.revision();

    this.chat.setChatError(false);
    this.snapshotLoading.set(true);
    this.voiceRoomApi
      .getSnapshot(roomId)
      .pipe(
        finalize(() => {
          if (generation === this.stage.generation()) this.snapshotLoading.set(false);
        }),
      )
      .subscribe({
        next: (res) => {
          if (generation !== this.stage.generation()) return;
          this.stage.applyResyncSnapshot(res, {
            room: roomBefore,
            stage: stageBefore,
            audience: audienceBefore,
          });
          if (this.chat.revision() === chatRevisionBefore) {
            this.chat.applyChatState(res.snapshot.chat);
          } else {
            this.chat.reloadMessages();
          }
        },
        error: () => {
          if (generation === this.stage.generation()) this.chat.setChatError(true);
        },
      });
  }

  private bindRealtimeStreams(roomId: string): void {
    this.teardownAudioEvents();
    const generation = this.stage.generation();
    this.unbindAudioEvents = this.audio.onEvents({
      onRoomEnded: (message) => {
        const kicked = message.toLowerCase().includes('removed');
        this.trackForcedExit(kicked ? 'room_left' : 'room_ended', kicked ? 'kicked' : 'host_ended');
        this.teardownAudioEvents();
        this.deactivateBackgroundAudio();
        this.resetAll();
        this.rememberRoom(null);
        const status = kicked ? 'kicked' : 'ended';
        this.connectionStateSignal.set({ status, message });
      },
      onReconnected: () => {
        this.analytics.sendEvent('connection_reconnected');
        this.resyncRoomSnapshot(roomId);
      },
      onUnexpectedDisconnect: () => {
        this.analytics.sendEvent('connection_dropped');
      },
      onMediaDeviceError: (message) => {
        if (
          message.toLowerCase().includes('blocked') ||
          message.toLowerCase().includes('permission')
        ) {
          this.trackMicPermissionDenied('media_device');
        }
      },
      onRoomEvent: (event) => {
        if (event.type === 'ROOM_CLOSED_HOST_ABSENT') {
          this.trackForcedExit('room_ended', 'host_absent');
          this.teardownAudioEvents();
          this.deactivateBackgroundAudio();
          this.resetAll();
          this.rememberRoom(null);
          this.audio.disconnectSession();
          this.connectionStateSignal.set({
            status: 'ended',
            message: 'Room closed because the host left.',
          });
          return;
        }
        this.stage.applyRoomRealtimeEvent(event);
      },
      onChatEvent: (event) => this.chat.applyChatRealtimeEvent(event),
      onNetworkModeChange: (change) => {
        if (
          change.mode === 'LOW_BANDWIDTH' &&
          change.primarySids.length + change.secondarySids.length === 0
        ) {
          return;
        }
        this.networkModeQueue.push(change);
        this.flushNetworkModeQueue(roomId, generation);
      },
    });
  }

  private flushNetworkModeQueue(roomId: string, generation: number): void {
    if (this.flushingNetworkMode || generation !== this.stage.generation()) return;
    const next = this.networkModeQueue.shift();
    if (!next) return;
    this.flushingNetworkMode = true;
    const { mode, primarySids, secondarySids } = next;
    this.voiceRoomApi.updateNetworkMode(roomId, mode, secondarySids, primarySids).subscribe({
      next: () => {
        this.flushingNetworkMode = false;
        this.flushNetworkModeQueue(roomId, generation);
      },
      error: () => {
        // Best-effort network quality reporting; proceed to the next queued update.
        this.flushingNetworkMode = false;
        this.flushNetworkModeQueue(roomId, generation);
      },
    });
  }

  private teardownAudioEvents(): void {
    this.unbindAudioEvents?.();
    this.unbindAudioEvents = null;
    this.networkModeQueue = [];
  }

  stayLive(roomId: string): void {
    this.stage.dismissIdleWarning();
    this.voiceRoomApi.keepalive(roomId).subscribe({
      error: () => {
        // Best-effort keepalive; room closure or network errors are handled by normal room events.
      },
    });
  }

  private activateBackgroundAudio(session: RoomSessionDto): void {
    this.audioSession.activate();
    void this.wakeLock.setRoomActive(true);
    this.recovery.startMonitoring(session.room.id, (recovered) =>
      this.applyRecoveredSession(recovered),
    );
    this.mediaSession.activate({
      title: this.stage.effectiveRoomTitle(),
      hostName: this.stage.hostName(),
      artworkUrl: this.resolveHostArtworkUrl(),
      onToggleMic: () => this.toggleSelfMic(),
      onHangUp: () => this.leaveRoom(),
      onTogglePlayback: () => this.toggleDeafened(),
    });
  }

  private resolveHostArtworkUrl(): string | null {
    return (
      this.stage.speakers().find((speaker) => speaker.role === 'host')?.avatarUrl ??
      this.stage.room()?.host?.avatarUrl ??
      null
    );
  }

  private deactivateBackgroundAudio(): void {
    this.recovery.stopMonitoring();
    this.audioSession.deactivate();
    void this.wakeLock.setRoomActive(false);
    this.mediaSession.deactivate();
  }

  private applyRecoveredSession(session: RoomSessionDto): void {
    if (this.stage.roomId() !== session.room.id) return;
    this.stage.applySessionStart(session);
    if (session.isChatMuted !== undefined) {
      this.chat.setChatMuted(session.isChatMuted);
    }
    if (session.snapshot) {
      this.applyJoinSnapshot(session.snapshot);
    } else {
      this.resyncRoomSnapshot(session.room.id);
    }
  }

  private resetAll(): void {
    this.endingRoom = false;
    this.snapshotLoading.set(false);
    this.connectionStateSignal.set({ status: 'idle' });
    this.stage.reset();
    this.chat.reset();
  }
}
