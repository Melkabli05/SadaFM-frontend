import { DOCUMENT } from '@angular/common';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import type { RoomSessionDto } from '../../../shared/models/voice-room.model';
import {
  AUDIO_RECOVERY_CONFIG,
  type LiveKitConnectionHandle,
  type LiveKitConnectorFn,
  type LiveKitListener,
} from '../models/livekit.model';
import { LIVEKIT_CONNECTOR } from '../tokens/livekit-connector.token';
import { LiveKitAudioEngine } from './livekit-audio-engine';
import { VoiceRecoveryService } from './voice-recovery';
import { VoiceRoomApi } from './voice-room-api';

describe('VoiceRecoveryService', () => {
  const baseSession: RoomSessionDto = {
    room: {
      id: 'room-1',
      title: 'Evening Japanese',
      topic: '',
      hostId: 'u-host',
      targetLanguage: 'ja',
      nativeLanguage: 'en',
      maxStageSeats: 6,
      speakers: ['u-host'],
      participantCount: 2,
      handRaiseCount: 0,
    },
    mediaUrl: 'wss://livekit.example.invalid',
    mediaToken: 'initial-token',
    role: 'HOST',
    canPublishAudio: true,
  };

  const originalHidden = Object.getOwnPropertyDescriptor(
    Document.prototype,
    'hidden',
  );
  const originalOnLine = Object.getOwnPropertyDescriptor(Navigator.prototype, 'onLine');

  afterEach(() => {
    window.sessionStorage.clear();
    if (originalHidden) {
      Object.defineProperty(document, 'hidden', originalHidden);
    }
    if (originalOnLine) {
      Object.defineProperty(navigator, 'onLine', originalOnLine);
    }
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function setup(joinImpl?: () => ReturnType<VoiceRoomApi['join']>) {
    let listener!: LiveKitListener;
    const handle: LiveKitConnectionHandle = {
      setMicrophone: vi.fn().mockResolvedValue(undefined),
      recoverMicrophone: vi.fn().mockResolvedValue(true),
      setDeafened: vi.fn().mockResolvedValue(undefined),
      setNoiseIsolation: vi.fn().mockResolvedValue('krisp-active' as const),
      selectAudioInputDevice: vi.fn().mockResolvedValue(undefined),
      listAudioInputDevices: vi.fn().mockResolvedValue([]),
      startAudio: vi.fn().mockResolvedValue(undefined),
      disconnect: vi.fn().mockResolvedValue(undefined),
    };

    const connector: LiveKitConnectorFn = vi.fn(async (_url, _token, _opts, l) => {
      listener = l;
      return handle;
    });

    const join = vi.fn(
      joinImpl ??
        (() =>
          of({
            ...baseSession,
            mediaToken: 'refreshed-token',
          })),
    );
    const updateSelfMute = vi.fn().mockReturnValue(of(undefined));

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        LiveKitAudioEngine,
        VoiceRecoveryService,
        { provide: LIVEKIT_CONNECTOR, useValue: connector },
        { provide: VoiceRoomApi, useValue: { join, updateSelfMute } },
      ],
    });

    return {
      recovery: TestBed.inject(VoiceRecoveryService),
      engine: TestBed.inject(LiveKitAudioEngine),
      doc: TestBed.inject(DOCUMENT),
      handle,
      connector,
      join,
      getListener: () => listener,
    };
  }

  it('requests a fresh media token and reconnects after an unexpected disconnect', async () => {
    vi.useFakeTimers();
    const { recovery, engine, connector, join, getListener } = setup();
    const onRecovered = vi.fn();

    recovery.startMonitoring('room-1', onRecovered);
    await engine.connect(baseSession);
    recovery.syncConnectionResult(true);
    expect(recovery.audioSessionState()).toEqual({ status: 'live' });

    // Non-terminal disconnect (e.g. tab freeze or transient drop) triggers fresh-token recovery.
    getListener().onDisconnected(undefined);
    expect(recovery.audioSessionState()).toEqual({ status: 'reconnecting', attempt: 1 });

    await vi.advanceTimersByTimeAsync(AUDIO_RECOVERY_CONFIG.baseDelayMs);
    await vi.waitFor(() => expect(join).toHaveBeenCalledWith('room-1'));
    await vi.waitFor(() => expect(connector).toHaveBeenCalledTimes(2));

    expect(vi.mocked(connector).mock.calls[1]?.[1]).toBe('refreshed-token');
    expect(onRecovered).toHaveBeenCalledTimes(1);
    expect(recovery.audioSessionState()).toEqual({ status: 'live' });
  });

  it('transitions cleanly to failed after exhausting bounded reconnect attempts', async () => {
    vi.useFakeTimers();
    const { recovery, engine, join, getListener } = setup(() =>
      throwError(() => new Error('Network unreachable')),
    );

    recovery.startMonitoring('room-1');
    await engine.connect(baseSession);
    recovery.syncConnectionResult(true);

    getListener().onDisconnected(undefined);

    for (let i = 0; i < AUDIO_RECOVERY_CONFIG.maxAttempts; i++) {
      const delay = Math.min(
        AUDIO_RECOVERY_CONFIG.baseDelayMs * 2 ** i,
        AUDIO_RECOVERY_CONFIG.maxDelayMs,
      );
      await vi.advanceTimersByTimeAsync(delay);
      await Promise.resolve();
    }

    expect(join).toHaveBeenCalledTimes(AUDIO_RECOVERY_CONFIG.maxAttempts);
    expect(recovery.audioSessionState().status).toBe('failed');
  });

  it('recovers mic on return to foreground only when not self-muted', async () => {
    const { recovery, engine, doc, handle, getListener } = setup();

    recovery.startMonitoring('room-1');
    await engine.connect(baseSession);
    recovery.syncConnectionResult(true);

    // Case 1: unmuted user loses mic track while hidden -> recovers on foreground return.
    Object.defineProperty(doc, 'hidden', { configurable: true, value: true });
    getListener().onTrackEnded?.();
    expect(recovery.audioSessionState()).toEqual({
      status: 'interrupted',
      reason: 'background',
    });

    Object.defineProperty(doc, 'hidden', { configurable: true, value: false });
    doc.dispatchEvent(new Event('visibilitychange'));
    await vi.waitFor(() => {
      expect(handle.recoverMicrophone).toHaveBeenCalledWith(true);
      expect(recovery.audioSessionState()).toEqual({ status: 'live' });
    });

    // Case 2: user self-muted -> foreground resume must NEVER auto-unmute them.
    vi.mocked(handle.recoverMicrophone!).mockClear();
    await engine.setMicrophone(false);
    Object.defineProperty(doc, 'hidden', { configurable: true, value: false });
    doc.dispatchEvent(new Event('visibilitychange'));
    await Promise.resolve();
    expect(handle.recoverMicrophone).not.toHaveBeenCalled();
  });

  it('tracks offline interruption and recovers via resumeFromUserGesture when back online', async () => {
    const { recovery, engine, handle } = setup();

    recovery.startMonitoring('room-1');
    await engine.connect(baseSession);
    getListenerOrBlocked: {
      // Simulate autoplay block followed by user tap on Resume audio CTA.
      vi.mocked(handle.startAudio).mockRejectedValueOnce(new Error('NotAllowedError'));
      break getListenerOrBlocked;
    }

    // Trigger offline -> interrupted(network).
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    window.dispatchEvent(new Event('offline'));
    expect(recovery.audioSessionState()).toEqual({
      status: 'interrupted',
      reason: 'network',
    });

    // Back online + explicit user tap restores live audio.
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    const recovered = await recovery.resumeFromUserGesture();
    expect(recovered).toBe(true);
    expect(recovery.audioSessionState()).toEqual({ status: 'live' });
  });
});
