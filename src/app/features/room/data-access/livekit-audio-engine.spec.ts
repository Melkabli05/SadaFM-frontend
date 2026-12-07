import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { RoomSessionDto } from '../../../shared/models/voice-room.model';
import { VoiceRoomApi } from './voice-room-api';
import { LiveKitAudioEngine } from './livekit-audio-engine';
import type {
  LiveKitConnectionHandle,
  LiveKitConnectorFn,
  LiveKitListener,
} from '../models/livekit.model';
import { LIVEKIT_CONNECTOR } from '../tokens/livekit-connector.token';

describe('LiveKitAudioEngine', () => {
  const session: RoomSessionDto = {
    room: {
      id: 'room-1',
      title: 'Live Practice',
      topic: 'Greetings',
      hostId: 'u-host',
      targetLanguage: 'es',
      nativeLanguage: 'en',
      maxStageSeats: 6,
      speakers: ['u-host'],
      participantCount: 1,
      handRaiseCount: 0,
    },
    mediaUrl: 'wss://SadaFM-eimd2bul.livekit.cloud',
    mediaToken: 'tok-123',
    role: 'HOST',
    canPublishAudio: true,
  };

  function setupMockConnector() {
    let capturedListener!: LiveKitListener;
    const handle: LiveKitConnectionHandle = {
      setMicrophone: vi.fn().mockResolvedValue(undefined),
      setNoiseIsolation: vi
        .fn()
        .mockImplementation(async (on: boolean) => (on ? 'krisp-active' : 'krisp-bypassed')),
      selectAudioInputDevice: vi.fn().mockResolvedValue(undefined),
      listAudioInputDevices: vi
        .fn()
        .mockResolvedValue([{ deviceId: 'mic-1', label: 'Studio USB Mic' }]),
      startAudio: vi.fn().mockResolvedValue(undefined),
      disconnect: vi.fn().mockResolvedValue(undefined),
    };

    const connector: LiveKitConnectorFn = vi.fn(async (_url, _token, _opts, listener) => {
      capturedListener = listener;
      return handle;
    });

    const updateSelfMute = vi.fn().mockReturnValue(of(undefined));

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        LiveKitAudioEngine,
        { provide: LIVEKIT_CONNECTOR, useValue: connector },
        { provide: VoiceRoomApi, useValue: { updateSelfMute } },
      ],
    });

    return {
      engine: TestBed.inject(LiveKitAudioEngine),
      handle,
      connector,
      updateSelfMute,
      getListener: () => capturedListener,
    };
  }

  it('connects, enables mic for publishers, toggles Krisp noise isolation, and switches devices', async () => {
    const { engine, handle, getListener } = setupMockConnector();

    const ok = await engine.connect(session);
    expect(ok).toBe(true);
    expect(engine.status()).toBe('connected');
    expect(engine.micOn()).toBe(true);
    expect(handle.setMicrophone).toHaveBeenCalledWith(true);

    // Krisp active -> toggle off -> bypassed
    getListener().onNoiseIsolationMode('krisp-active');
    expect(engine.noiseIsolationMode()).toBe('krisp-active');

    const modeAfterToggle = await engine.toggleNoiseIsolation();
    expect(modeAfterToggle).toBe('krisp-bypassed');
    expect(engine.noiseIsolationEnabled()).toBe(false);

    // Device switching
    engine.refreshAudioInputDevices();
    TestBed.tick();
    await vi.waitFor(() => expect(engine.audioInputDevices()).toHaveLength(1));
    await engine.selectAudioInputDevice('mic-1');
    expect(handle.selectAudioInputDevice).toHaveBeenCalledWith('mic-1');
  });

  it('cancels an older overlapping join and keeps the latest connection active', async () => {
    window.sessionStorage.clear();
    const { engine, connector } = setupMockConnector();

    const firstJoin = engine.connect(session);
    const secondJoin = engine.connect(session);
    const outcomes = await Promise.all([firstJoin, secondJoin]);

    expect(outcomes).toEqual([false, true]);
    expect(connector).toHaveBeenCalledOnce();
    expect(engine.status()).toBe('connected');
  });

  it('keeps a rapid leave-and-rejoin on the newest room session', async () => {
    window.sessionStorage.clear();
    const { engine, connector } = setupMockConnector();

    const staleJoin = engine.connect(session);
    const leave = engine.disconnect();
    const rejoin = engine.connect({
      ...session,
      room: { ...session.room, id: 'room-2' },
    });
    const [staleJoinResult, , rejoinResult] = await Promise.all([staleJoin, leave, rejoin]);

    expect(staleJoinResult).toBe(false);
    expect(rejoinResult).toBe(true);
    expect(connector).toHaveBeenCalledOnce();
    expect(engine.status()).toBe('connected');
  });

  it('keeps the room connected and reports microphone permission denial', async () => {
    window.sessionStorage.clear();
    const { engine, handle } = setupMockConnector();
    vi.mocked(handle.setMicrophone).mockRejectedValueOnce(new Error('Permission denied'));

    expect(await engine.connect(session)).toBe(true);
    expect(engine.status()).toBe('connected');
    expect(engine.micOn()).toBe(false);
    expect(engine.micError()).toBe('Mic access blocked or unavailable.');
  });

  it('settles a failed connector attempt and allows a later retry', async () => {
    const { engine, connector } = setupMockConnector();
    vi.mocked(connector).mockRejectedValueOnce(new Error('Network unavailable'));

    expect(await engine.connect(session)).toBe(false);
    expect(engine.status()).toBe('failed');
    expect(engine.canPublish()).toBe(false);

    expect(await engine.connect(session)).toBe(true);
    expect(engine.status()).toBe('connected');
  });

  it('syncs server-side remote mute, autoplay unlock, and LOW_BANDWIDTH network mode reporting', async () => {
    const { engine, handle, getListener } = setupMockConnector();
    await engine.connect(session);

    // Host server-side mute reflects immediately on local mic state
    getListener().onMicrophoneMuted('u-host', true, true);
    expect(engine.micOn()).toBe(false);

    // Browser autoplay blocked -> enableAudio clears blocked flag
    getListener().onSoundBlocked(true);
    expect(engine.soundBlocked()).toBe(true);
    await engine.enableAudio();
    expect(handle.startAudio).toHaveBeenCalledTimes(1);
    expect(engine.soundBlocked()).toBe(false);

    // Connection quality drop updates lastNetworkModeChange signal and notifies handlers
    const emissions: string[] = [];
    const unbind = engine.onEvents({ onNetworkModeChange: (e) => emissions.push(e.mode) });
    getListener().onConnectionQuality('poor', {
      primarySids: ['TR_1'],
      secondarySids: ['TR_2'],
    });
    expect(engine.lastNetworkModeChange()?.mode).toBe('LOW_BANDWIDTH');
    expect(emissions).toEqual(['LOW_BANDWIDTH']);
    unbind();
    getListener().onConnectionQuality('poor', {
      primarySids: ['TR_3'],
      secondarySids: [],
    });
    expect(emissions).toEqual(['LOW_BANDWIDTH']);

    await engine.disconnect();
    expect(handle.disconnect).toHaveBeenCalled();
    expect(engine.status()).toBe('idle');
  });

  it('ignores completed playback work from a disconnected room', async () => {
    const { engine, handle, getListener } = setupMockConnector();
    let finishPlayback!: () => void;
    vi.mocked(handle.startAudio).mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finishPlayback = resolve;
        }),
    );
    await engine.connect(session);
    const playback = engine.enableAudio();
    await engine.disconnect();
    finishPlayback();

    expect(await playback).toBe(false);
    expect(engine.status()).toBe('idle');
    getListener().onSoundBlocked(true);
    expect(engine.soundBlocked()).toBe(false);
  });

  it('keeps mic muted across page refresh in the same room and resets on disconnect', async () => {
    window.sessionStorage.clear();
    const { engine, handle } = setupMockConnector();
    await engine.connect(session);
    expect(engine.micOn()).toBe(true);

    await engine.setMicrophone(false);
    expect(engine.micOn()).toBe(false);

    vi.mocked(handle.setMicrophone).mockClear();
    await engine.connect(session);
    expect(handle.setMicrophone).not.toHaveBeenCalledWith(true);
    expect(engine.micOn()).toBe(false);

    await engine.disconnect();
    await engine.connect(session);
    expect(handle.setMicrophone).toHaveBeenCalledWith(true);
    expect(engine.micOn()).toBe(true);
  });

  it('respects backend isMutedByHost on reconnect even if sessionStorage was not muted', async () => {
    window.sessionStorage.clear();
    const { engine, handle } = setupMockConnector();
    await engine.connect({ ...session, canPublishAudio: false, isMutedByHost: true });

    expect(engine.isMutedByHost()).toBe(true);
    expect(engine.canPublish()).toBe(false);
    expect(engine.micOn()).toBe(false);
    expect(handle.setMicrophone).not.toHaveBeenCalledWith(true);
    expect(await engine.toggleMicrophone()).toBe(false);
  });

  it('respects backend isSelfMuted on reconnect while keeping canPublish true', async () => {
    window.sessionStorage.clear();
    const { engine, handle } = setupMockConnector();
    await engine.connect({ ...session, canPublishAudio: true, isSelfMuted: true });

    expect(engine.canPublish()).toBe(true);
    expect(engine.isMutedByHost()).toBe(false);
    expect(engine.micOn()).toBe(false);
    expect(handle.setMicrophone).not.toHaveBeenCalledWith(true);
  });

  it('debounces self-mute backend sync by 300ms on rapid mic toggles', async () => {
    vi.useFakeTimers();
    try {
      window.sessionStorage.clear();
      const { engine, updateSelfMute } = setupMockConnector();
      await engine.connect(session);

      await engine.toggleMicrophone();
      await engine.toggleMicrophone();
      await engine.toggleMicrophone();
      expect(updateSelfMute).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(300);
      expect(updateSelfMute).toHaveBeenCalledTimes(1);
      expect(updateSelfMute).toHaveBeenCalledWith('room-1', true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('clears isMutedByHost, stays muted by default on stage join, and syncs self-mute until manual unmute', async () => {
    vi.useFakeTimers();
    try {
      window.sessionStorage.clear();
      const { engine, handle, updateSelfMute, getListener } = setupMockConnector();
      await engine.connect({ ...session, canPublishAudio: false, isMutedByHost: true });
      expect(engine.isMutedByHost()).toBe(true);
      expect(await engine.toggleMicrophone()).toBe(false);

      vi.mocked(handle.setMicrophone).mockClear();
      getListener().onCanPublishChanged(true);
      await vi.waitFor(() => expect(engine.canPublish()).toBe(true));

      expect(engine.isMutedByHost()).toBe(false);
      expect(engine.micOn()).toBe(false);
      expect(handle.setMicrophone).toHaveBeenCalledWith(false);
      expect(handle.setMicrophone).not.toHaveBeenCalledWith(true);

      await vi.advanceTimersByTimeAsync(300);
      expect(updateSelfMute).toHaveBeenCalledWith('room-1', true);

      expect(await engine.toggleMicrophone()).toBe(true);
      expect(engine.micOn()).toBe(true);
      expect(handle.setMicrophone).toHaveBeenCalledWith(true);

      await vi.advanceTimersByTimeAsync(300);
      expect(updateSelfMute).toHaveBeenCalledWith('room-1', false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('honors explicit backend isSelfMuted=false over stale sessionStorage mute state', async () => {
    window.sessionStorage.clear();
    const { engine, handle } = setupMockConnector();
    await engine.connect(session);
    await engine.setMicrophone(false);
    vi.mocked(handle.setMicrophone).mockClear();

    await engine.connect({ ...session, canPublishAudio: true, isSelfMuted: false });
    expect(handle.setMicrophone).toHaveBeenCalledWith(true);
    expect(engine.micOn()).toBe(true);
  });

  it('keeps non-host speakers and moderators muted by default on stage entry until explicitly unmuted', async () => {
    window.sessionStorage.clear();
    const { engine, handle } = setupMockConnector();
    await engine.connect({
      ...session,
      role: 'SPEAKER',
      isModerator: true,
      canPublishAudio: true,
      isSelfMuted: undefined,
    });

    expect(engine.canPublish()).toBe(true);
    expect(engine.micOn()).toBe(false);
    expect(handle.setMicrophone).not.toHaveBeenCalledWith(true);
  });

  it('automatically unlocks blocked audio on the first user gesture without a manual button', async () => {
    const { engine, handle, getListener } = setupMockConnector();
    await engine.connect(session);

    getListener().onSoundBlocked(true);
    expect(engine.soundBlocked()).toBe(true);

    window.dispatchEvent(new Event('pointerdown'));
    await vi.waitFor(() => expect(engine.soundBlocked()).toBe(false));
    expect(handle.startAudio).toHaveBeenCalledTimes(1);

    // Subsequent gestures after unlock do not call startAudio again
    window.dispatchEvent(new Event('pointerdown'));
    await Promise.resolve();
    expect(handle.startAudio).toHaveBeenCalledTimes(1);
  });

  it('distinguishes unexpected disconnect from terminal room closure and supports deafen & mic recovery', async () => {
    const { engine, handle, getListener } = setupMockConnector();
    handle.recoverMicrophone = vi.fn().mockResolvedValue(true);
    handle.setDeafened = vi.fn().mockResolvedValue(undefined);

    const onRoomEnded = vi.fn();
    const onUnexpectedDisconnect = vi.fn();
    const unbind = engine.onEvents({ onRoomEnded, onUnexpectedDisconnect });

    await engine.connect(session);
    expect(await engine.toggleDeafened()).toBe(true);
    expect(handle.setDeafened).toHaveBeenCalledWith(true);

    expect(await engine.recoverMicrophone()).toBe(true);
    expect(handle.recoverMicrophone).toHaveBeenCalledWith(true);

    getListener().onDisconnected(undefined);
    expect(onUnexpectedDisconnect).toHaveBeenCalledTimes(1);
    expect(onRoomEnded).not.toHaveBeenCalled();

    unbind();
  });

  it('tracks LiveKit SFU participants across snapshot, connect, attribute update, disconnect, and reconnect', async () => {
    const { engine, getListener } = setupMockConnector();
    await engine.connect(session);

    getListener().onParticipantsSnapshot?.([
      {
        identity: 'u-host',
        name: 'Host',
        attributes: { authority: 'HOST', position: 'ON_STAGE', displayName: 'Host' },
        isLocal: true,
        authority: 'HOST',
        position: 'ON_STAGE',
        displayName: 'Host',
        avatarUrl: null,
        seatJoinedAt: 1000,
      },
      {
        identity: 'u-1',
        name: 'Amina',
        attributes: { authority: 'MEMBER', position: 'AUDIENCE', displayName: 'Amina' },
        isLocal: false,
        authority: 'MEMBER',
        position: 'AUDIENCE',
        displayName: 'Amina',
        avatarUrl: null,
        seatJoinedAt: null,
      },
    ]);

    expect(engine.connectedParticipants().size).toBe(2);

    getListener().onParticipantConnected?.({
      identity: 'u-2',
      name: '',
      attributes: {},
      isLocal: false,
      displayName: null,
      avatarUrl: null,
      seatJoinedAt: null,
    });
    expect(engine.connectedParticipants().has('u-2')).toBe(true);

    getListener().onParticipantUpdated?.({
      identity: 'u-2',
      name: 'Kenji',
      attributes: { authority: 'MODERATOR', position: 'ON_STAGE', displayName: 'Kenji' },
      isLocal: false,
      authority: 'MODERATOR',
      position: 'ON_STAGE',
      displayName: 'Kenji',
      avatarUrl: 'https://cdn.example.com/k.png',
      seatJoinedAt: 2000,
    });
    expect(engine.connectedParticipants().get('u-2')?.position).toBe('ON_STAGE');

    getListener().onActiveSpeakers(['u-2']);
    getListener().onMicrophoneMuted('u-2', true, false);
    getListener().onParticipantDisconnected?.('u-2');
    expect(engine.connectedParticipants().has('u-2')).toBe(false);
    expect(engine.speakingIdSet().has('u-2')).toBe(false);
    expect(engine.mutedIdSet().has('u-2')).toBe(false);

    // Reconnect wipes and rebuilds connectedParticipants cleanly
    getListener().onParticipantsSnapshot?.([
      {
        identity: 'u-host',
        name: 'Host',
        attributes: { authority: 'HOST', position: 'ON_STAGE' },
        isLocal: true,
        authority: 'HOST',
        position: 'ON_STAGE',
        displayName: 'Host',
        avatarUrl: null,
        seatJoinedAt: 1000,
      },
    ]);
    expect(Array.from(engine.connectedParticipants().keys())).toEqual(['u-host']);

    await engine.disconnect();
    expect(engine.connectedParticipants().size).toBe(0);
    expect(engine.agentParticipants().size).toBe(0);
    expect(engine.lostParticipantIds().size).toBe(0);
  });

  it('skips empty identities, tracks ConnectionQuality.Lost per participant, and routes AGENT/EGRESS/SIP out of human roster', async () => {
    const { engine, getListener } = setupMockConnector();
    await engine.connect(session);

    getListener().onParticipantsSnapshot?.([
      {
        identity: '',
        name: 'PreConnectLocal',
        attributes: {},
        isLocal: true,
        kind: 'standard',
      },
      {
        identity: 'u-host',
        name: 'Host',
        attributes: { authority: 'HOST', position: 'ON_STAGE' },
        isLocal: true,
        kind: 'standard',
      },
      {
        identity: 'egress-1',
        name: 'Recorder',
        attributes: {},
        isLocal: false,
        kind: 'egress',
      },
      {
        identity: 'sip-1',
        name: 'Phone',
        attributes: {},
        isLocal: false,
        kind: 'sip',
      },
      {
        identity: 'agent-tutor',
        name: 'AI Tutor',
        attributes: {},
        isLocal: false,
        kind: 'agent',
      },
    ]);

    expect(Array.from(engine.connectedParticipants().keys())).toEqual(['u-host']);
    expect(Array.from(engine.agentParticipants().keys())).toEqual(['agent-tutor']);

    getListener().onParticipantConnectionQuality?.('u-host', 'lost');
    expect(engine.lostParticipantIds().has('u-host')).toBe(true);

    getListener().onParticipantConnectionQuality?.('u-host', 'good');
    expect(engine.lostParticipantIds().has('u-host')).toBe(false);

    // Non-human egress connecting later stays out of human roster
    getListener().onParticipantConnected?.({
      identity: 'egress-2',
      name: 'Backup Egress',
      attributes: {},
      isLocal: false,
      kind: 'egress',
    });
    expect(engine.connectedParticipants().has('egress-2')).toBe(false);

    getListener().onParticipantDisconnected?.('agent-tutor');
    expect(engine.agentParticipants().has('agent-tutor')).toBe(false);
  });
});

