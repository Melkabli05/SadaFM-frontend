import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  DestroyRef,
  effect,
  inject,
  PLATFORM_ID,
  Service,
  signal,
  untracked,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../../core/http/http-error.interceptor';
import { AudioSessionService } from '../../../core/services/audio-session';
import type { RoomSessionDto } from '../../../shared/models/voice-room.model';
import {
  AUDIO_RECOVERY_CONFIG,
  type AudioSessionState,
} from '../models/livekit.model';
import { LiveKitAudioEngine } from './livekit-audio-engine';
import { VoiceRoomApi } from './voice-room-api';

@Service()
export class VoiceRecoveryService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly audioEngine = inject(LiveKitAudioEngine);
  private readonly audioSession = inject(AudioSessionService);
  private readonly voiceRoomApi = inject(VoiceRoomApi, { optional: true });

  private readonly stateSignal = signal<AudioSessionState>({ status: 'idle' });
  readonly audioSessionState = this.stateSignal.asReadonly();

  private activeRoomId: string | null = null;
  private onSessionRecovered: ((session: RoomSessionDto) => void) | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private attempt = 0;
  private recovering = false;
  private wasInterrupted = false;
  private unbindEngineEvents: (() => void) | null = null;
  private unbindBrowserListeners: (() => void) | null = null;

  constructor() {
    effect(() => {
      const interrupted = this.audioSession.interrupted();
      if (!this.activeRoomId) {
        this.wasInterrupted = interrupted;
        return;
      }

      if (interrupted) {
        this.wasInterrupted = true;
        this.stateSignal.set({ status: 'interrupted', reason: 'background' });
        return;
      }

      if (this.wasInterrupted && !interrupted) {
        this.wasInterrupted = false;
        untracked(() => {
          void this.recoverMediaInCurrentRoom();
        });
      }
    });

    effect(() => {
      const blocked = this.audioEngine.soundBlocked();
      const engineStatus = this.audioEngine.status();
      if (!this.activeRoomId || engineStatus !== 'connected') return;

      untracked(() => {
        const current = this.stateSignal();
        if (blocked) {
          this.stateSignal.set({ status: 'blocked', reason: 'autoplay' });
        } else if (current.status === 'blocked' && current.reason === 'autoplay') {
          this.syncConnectionResult(true);
        }
      });
    });

    this.destroyRef.onDestroy(() => this.stopMonitoring());
  }

  startMonitoring(
    roomId: string,
    onRecoveredSession?: (session: RoomSessionDto) => void,
  ): void {
    this.stopMonitoring();
    this.activeRoomId = roomId;
    this.onSessionRecovered = onRecoveredSession ?? null;
    this.attempt = 0;
    this.stateSignal.set({ status: 'connecting' });
    this.bindEngineEvents();
    this.bindBrowserListeners();
  }

  stopMonitoring(): void {
    this.clearRetryTimer();
    this.unbindEngineEvents?.();
    this.unbindEngineEvents = null;
    this.unbindBrowserListeners?.();
    this.unbindBrowserListeners = null;
    this.activeRoomId = null;
    this.onSessionRecovered = null;
    this.attempt = 0;
    this.recovering = false;
    this.wasInterrupted = false;
    this.stateSignal.set({ status: 'idle' });
  }

  syncConnectionResult(connected: boolean): void {
    if (!this.activeRoomId) return;
    if (!connected) {
      this.stateSignal.set({
        status: 'failed',
        message: 'Could not start voice audio. Tap Reconnect to try again.',
      });
      return;
    }
    this.attempt = 0;
    this.clearRetryTimer();
    if (this.audioEngine.soundBlocked()) {
      this.stateSignal.set({ status: 'blocked', reason: 'autoplay' });
    } else if (this.audioEngine.micError() && this.audioEngine.shouldMicrophoneBeEnabled()) {
      this.stateSignal.set({ status: 'blocked', reason: 'mic-permission' });
    } else {
      this.stateSignal.set({ status: 'live' });
    }
  }

  async resumeFromUserGesture(): Promise<boolean> {
    if (!this.activeRoomId) return false;
    this.attempt = 0;
    this.clearRetryTimer();

    const status = this.audioEngine.status();
    if (status === 'failed' || status === 'idle') {
      return this.rejoinRoomWithFreshToken();
    }

    return this.recoverMediaInCurrentRoom();
  }

  private bindEngineEvents(): void {
    this.unbindEngineEvents?.();
    this.unbindEngineEvents = this.audioEngine.onEvents({
      onReconnected: () => {
        if (!this.activeRoomId) return;
        this.attempt = 0;
        this.clearRetryTimer();
        void this.recoverMediaInCurrentRoom();
      },
      onUnexpectedDisconnect: () => {
        if (!this.activeRoomId) return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          this.stateSignal.set({ status: 'interrupted', reason: 'network' });
          return;
        }
        this.scheduleTokenRejoin();
      },
      onPlaybackInterrupted: () => {
        if (!this.activeRoomId) return;
        this.stateSignal.set({ status: 'interrupted', reason: 'background' });
      },
      onTrackEnded: () => {
        if (!this.activeRoomId) return;
        if (this.document.hidden) {
          this.stateSignal.set({ status: 'interrupted', reason: 'background' });
        } else {
          void this.recoverMediaInCurrentRoom();
        }
      },
      onTrackMuteChanged: (muted) => {
        if (!this.activeRoomId) return;
        if (muted && this.audioEngine.shouldMicrophoneBeEnabled()) {
          this.stateSignal.set({ status: 'interrupted', reason: 'background' });
        } else if (!muted && this.audioEngine.status() === 'connected') {
          this.syncConnectionResult(true);
        }
      },
      onMediaDeviceError: () => {
        if (!this.activeRoomId) return;
        this.stateSignal.set({ status: 'blocked', reason: 'mic-permission' });
      },
      onDevicesChanged: () => {
        if (!this.activeRoomId) return;
        if (
          this.audioEngine.status() === 'connected' &&
          this.audioEngine.shouldMicrophoneBeEnabled() &&
          !this.audioEngine.micOn()
        ) {
          this.stateSignal.set({ status: 'interrupted', reason: 'device' });
          void this.recoverMediaInCurrentRoom();
        }
      },
    });
  }

  private bindBrowserListeners(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const win = this.document.defaultView;
    if (!win) return;

    const onReturnToForeground = (): void => {
      if (!this.activeRoomId || this.document.hidden) return;
      const engineStatus = this.audioEngine.status();
      if (engineStatus === 'failed' || engineStatus === 'idle') {
        this.scheduleTokenRejoin(0);
        return;
      }
      const state = this.stateSignal();
      if (
        state.status === 'interrupted' ||
        state.status === 'blocked' ||
        this.audioEngine.soundBlocked() ||
        (this.audioEngine.shouldMicrophoneBeEnabled() && !this.audioEngine.micOn())
      ) {
        void this.recoverMediaInCurrentRoom();
      }
    };

    const onOnline = (): void => {
      if (!this.activeRoomId) return;
      const engineStatus = this.audioEngine.status();
      if (engineStatus === 'failed' || engineStatus === 'idle') {
        this.scheduleTokenRejoin(0);
      } else {
        void this.recoverMediaInCurrentRoom();
      }
    };

    const onOffline = (): void => {
      if (!this.activeRoomId) return;
      this.clearRetryTimer();
      this.stateSignal.set({ status: 'interrupted', reason: 'network' });
    };

    this.document.addEventListener('visibilitychange', onReturnToForeground);
    this.document.addEventListener('resume', onReturnToForeground);
    win.addEventListener('online', onOnline);
    win.addEventListener('offline', onOffline);

    this.unbindBrowserListeners = () => {
      this.document.removeEventListener('visibilitychange', onReturnToForeground);
      this.document.removeEventListener('resume', onReturnToForeground);
      win.removeEventListener('online', onOnline);
      win.removeEventListener('offline', onOffline);
    };
  }

  private scheduleTokenRejoin(delayOverrideMs?: number): void {
    if (!this.activeRoomId || this.retryTimer !== null || this.recovering) return;

    if (this.attempt >= AUDIO_RECOVERY_CONFIG.maxAttempts) {
      this.stateSignal.set({
        status: 'failed',
        message: 'Voice connection dropped. Tap Reconnect to rejoin.',
      });
      return;
    }

    const nextAttempt = this.attempt + 1;
    this.attempt = nextAttempt;
    this.stateSignal.set({ status: 'reconnecting', attempt: nextAttempt });

    const backoffMs =
      delayOverrideMs !== undefined
        ? delayOverrideMs
        : Math.min(
            AUDIO_RECOVERY_CONFIG.baseDelayMs * 2 ** (nextAttempt - 1),
            AUDIO_RECOVERY_CONFIG.maxDelayMs,
          );

    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.rejoinRoomWithFreshToken();
    }, backoffMs);
  }

  private async rejoinRoomWithFreshToken(): Promise<boolean> {
    const roomId = this.activeRoomId;
    if (!roomId || !this.voiceRoomApi || this.recovering) return false;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.stateSignal.set({ status: 'interrupted', reason: 'network' });
      return false;
    }

    this.recovering = true;
    const attemptNumber = Math.max(1, this.attempt);
    this.stateSignal.set({ status: 'reconnecting', attempt: attemptNumber });

    let failureMessage: string | null = null;
    try {
      // Initial join JWT expires in PT2M, so full reconnect always requests a fresh mediaToken.
      const session = await firstValueFrom(this.voiceRoomApi.join(roomId));
      if (this.activeRoomId !== roomId) return false;

      this.onSessionRecovered?.(session);
      const connected = await this.audioEngine.connect(session);
      if (this.activeRoomId !== roomId) return false;

      if (!connected) {
        failureMessage = 'Could not reconnect voice audio.';
        return false;
      }

      this.attempt = 0;
      return await this.performMediaRecovery(roomId);
    } catch (err: unknown) {
      if (this.activeRoomId !== roomId) return false;
      failureMessage = errorMessage(
        err,
        'Voice connection dropped. Tap Reconnect to rejoin.',
      );
      return false;
    } finally {
      this.recovering = false;
      if (failureMessage !== null && this.activeRoomId === roomId) {
        this.scheduleNextOrFail(failureMessage);
      }
    }
  }

  private scheduleNextOrFail(fallbackMessage: string): void {
    if (!this.activeRoomId) return;
    if (this.attempt >= AUDIO_RECOVERY_CONFIG.maxAttempts) {
      this.stateSignal.set({ status: 'failed', message: fallbackMessage });
      return;
    }
    this.scheduleTokenRejoin();
  }

  private async recoverMediaInCurrentRoom(): Promise<boolean> {
    const roomId = this.activeRoomId;
    if (!roomId || this.recovering) return false;
    if (this.audioEngine.status() !== 'connected') {
      return false;
    }

    this.recovering = true;
    try {
      return await this.performMediaRecovery(roomId);
    } finally {
      this.recovering = false;
    }
  }

  private async performMediaRecovery(roomId: string): Promise<boolean> {
    if (this.audioEngine.status() !== 'connected') {
      return false;
    }

    if (this.audioEngine.soundBlocked()) {
      await this.audioEngine.enableAudio();
    }
    if (this.activeRoomId !== roomId) return false;

    if (this.audioEngine.soundBlocked()) {
      this.stateSignal.set({ status: 'blocked', reason: 'autoplay' });
      return false;
    }

    if (this.audioEngine.shouldMicrophoneBeEnabled()) {
      const micOk = await this.audioEngine.recoverMicrophone();
      if (this.activeRoomId !== roomId) return false;
      if (!micOk) {
        this.stateSignal.set({ status: 'blocked', reason: 'mic-permission' });
        return false;
      }
    }

    this.stateSignal.set({ status: 'live' });
    return true;
  }

  private clearRetryTimer(): void {
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }
}
