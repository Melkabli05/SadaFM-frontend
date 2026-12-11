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
  private readonly pushNotifications = inject(PushNotificationsService, { optional: true });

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

  private readonly connectionStateSignal = signal<RoomConnectionState>({ status: 'idle' });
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
      this.teardownAudioEvents();
      this.deactivateBackgroundAudio();
    });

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
      const joinedAtMs = this.joinedAtMs;
      this.exitRoom((res) => {
        if (res.ok && !this.signingOut) {
          this.pushNotifications?.recordHighIntent();
        }
        if (res.ok && wasInRoom) {
          this.trackRoomLeft(joinedAtMs);
        }
        release();
        onDone?.(res);
      }, successorUserId);
    });
  }

  /**
   * Report leaving a room. joinedAtMs is the value captured before the exit
   * tore the room state down; null means the join was never recorded (e.g.
   * the user joined before this code deployed), in which case the leave is
   * still reported but without a duration.
   */
  private trackMicPermissionDenied(source: string): void {
    const now = Date.now();
    if (now - this.lastMicDeniedAtMs < 10_000) return;
    this.lastMicDeniedAtMs = now;
    this.analytics.sendEvent('mic_permission_denied', { source });
  }

  private trackRoomLeft(joinedAtMs: number | null): void {
    this.speakStartedRoomId = null;
    if (this.joinedAtMs === joinedAtMs) {
      this.joinedAtMs = null;
    }
    const durationSeconds =
      joinedAtMs === null ? null : Math.max(0, Math.round((Date.now() - joinedAtMs) / 1000));
    this.analytics.sendEvent(
      'room_left',
      durationSeconds === null
        ? undefined
        : // room_duration_seconds duplicates duration_seconds under a second
          // name so GA4 can register it as a custom metric; the original
          // parameter is already registered as a dimension and GA4 will not
          // register the same parameter as both.
          { duration_seconds: durationSeconds, room_duration_seconds: durationSeconds },
    );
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
          onDone?.(
            connected ? { ok: true } : { ok: false, message: "Couldn't reconnect audio." },
          );
        });
      },
      error: (err: unknown) => {
        onDone?.({ ok: false, message: errorMessage(err, "Couldn't reconnect audio.") });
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
    const joinedAtMs = this.joinedAtMs;
    this.roomsApi.closeRoom(id).subscribe({
      next: () => {
        this.endingRoom = false;
        if (generation !== this.stage.generation()) {
          onDone?.({ ok: true });
          return;
        }
        // The host ending the room is not a room_left (leaveRoom never runs
        // here), so report it as its own event with the same duration.
        const durationSeconds =
          joinedAtMs === null ? null : Math.max(0, Math.round((Date.now() - joinedAtMs) / 1000));
        this.analytics.sendEvent(
          'room_ended',
          durationSeconds === null
            ? undefined
            : { duration_seconds: durationSeconds, room_duration_seconds: durationSeconds },
        );
        if (this.joinedAtMs === joinedAtMs) {
          this.joinedAtMs = null;
        }
        this.teardownAudioEvents();
        this.deactivateBackgroundAudio();
        this.resetAll();
        this.rememberRoom(null);
        this.audio.disconnectSession(() => onDone?.({ ok: true }));
      },
      error: (err: unknown) => {
        this.endingRoom = false;
        onDone?.({ ok: false, message: errorMessage(err, "Couldn't end the room.") });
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
        onDone?.({ ok: false, message: errorMessage(err, "Couldn't update the room.") });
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
      onDone?.({ ok: false, message: 'Audio is still connecting. Give it a second.' });
      return;
    }
    this.audio.toggleMic((ok) => {
      if (ok) {
        this.analytics.sendEvent('mic_toggled', {
          mic_state: this.audio.micOn() ? 'on' : 'off',
        });
        const roomId = this.roomId();
        if (this.audio.micOn() && roomId && this.speakStartedRoomId !== roomId) {
          this.speakStartedRoomId = roomId;
          this.analytics.sendEvent('speak_started');
        }
      } else if ((this.audio.micError() ?? '').toLowerCase().includes('blocked')) {
        this.trackMicPermissionDenied('mic_toggle');
      }
      onDone?.(
        ok ? { ok: true } : { ok: false, message: this.audio.micError() ?? 'Mic error.' },
      );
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
    if (this.roomId() === roomId && this.audio.status() === 'connected') {
      onDone(true);
      return;
    }

    const proceedJoin = (): void => {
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
              this.connectionStateSignal.set({ status: 'connected', roomId: session.room.id });
            } else {
              this.connectionStateSignal.set({
                status: 'error',
                message: "You're in the room, but audio didn't start. Tap Retry audio.",
              });
            }
            const language = session.room.targetLanguage?.trim() ?? '';
            this.joinedAtMs = Date.now();
            this.speakStartedRoomId = null;
            if (!connected) {
              this.analytics.sendEvent('room_join_failed', { reason: 'audio_connect' });
            }
            const profile = this.identity.me();
            const learning = profile?.learningLanguages ?? [];
            const base = (code: string): string =>
              code.split('-')[0]?.toLowerCase() ?? '';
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
      const joinedAtMs = this.joinedAtMs;
      this.exitRoom((left) => {
        if (!left.ok) {
          this.connectionStateSignal.set({
            status: 'error',
            message: left.message ?? "Couldn't leave the previous room.",
          });
          onDone(false);
          return;
        }
        this.trackRoomLeft(joinedAtMs);
        proceedJoin();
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
            message: errorMessage(
              err,
              "Audio off — couldn't confirm you left.",
            ),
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
        this.teardownAudioEvents();
        this.deactivateBackgroundAudio();
        this.resetAll();
        this.rememberRoom(null);
        const status = message.toLowerCase().includes('removed') ? 'kicked' : 'ended';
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
        if (message.toLowerCase().includes('blocked') ||
            message.toLowerCase().includes('permission')) {
          this.trackMicPermissionDenied('media_device');
        }
      },
      onRoomEvent: (event) => {
        if (event.type === 'ROOM_CLOSED_HOST_ABSENT') {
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
