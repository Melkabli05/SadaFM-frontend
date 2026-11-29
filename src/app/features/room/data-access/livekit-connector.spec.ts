import { AudioPresets } from 'livekit-client';
import { vi } from 'vitest';
import type { RoomRealtimeEvent } from '../../../shared/models/voice-room.model';
import {
  createDefaultAudioCaptureOptions,
  createDefaultLiveKitRoomOptions,
  createRemoteAudioRegistry,
  isRoomRealtimeEvent,
  ROOM_EVENT_TYPES,
  type RemoteAudioTrackLike,
} from './livekit-connector';

describe('livekit-connector room event validation', () => {
  it('accepts all stage invite realtime events so listeners receive invites without raising hand', () => {
    const inviteEvents: readonly RoomRealtimeEvent['type'][] = [
      'STAGE_INVITED',
      'STAGE_INVITE_DECLINED',
      'STAGE_INVITE_CANCELLED',
      'STAGE_INVITE_EXPIRED',
    ];

    for (const type of inviteEvents) {
      expect(ROOM_EVENT_TYPES.has(type)).toBe(true);
      expect(
        isRoomRealtimeEvent({
          type,
          roomId: 'room-1',
          targetUserId: 'listener-1',
          timestamp: '2026-01-01T00:00:00Z',
        }),
      ).toBe(true);
    }
  });

  it('accepts grace-lease reconnecting events carrying expiresAt', () => {
    for (const type of ['SPEAKER_RECONNECTING', 'HOST_RECONNECTING', 'SPEAKER_RECONNECTED', 'HOST_RECONNECTED'] as const) {
      expect(ROOM_EVENT_TYPES.has(type)).toBe(true);
      expect(
        isRoomRealtimeEvent({
          type,
          roomId: 'room-1',
          userId: 'speaker-1',
          expiresAt: '2026-01-01T00:00:30.000Z',
        }),
      ).toBe(true);
    }
  });

  it('rejects malformed or unknown realtime event payloads', () => {
    expect(isRoomRealtimeEvent(null)).toBe(false);
    expect(isRoomRealtimeEvent('STAGE_INVITED')).toBe(false);
    expect(isRoomRealtimeEvent({})).toBe(false);
    expect(isRoomRealtimeEvent({ type: 'UNKNOWN_EVENT' })).toBe(false);
  });

  it('configures mono AEC capture defaults, webAudioMix=false, and speech publishDefaults', () => {
    const capture = createDefaultAudioCaptureOptions('mic-usb');
    expect(capture).toEqual({
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      channelCount: 1,
      deviceId: 'mic-usb',
    });

    const roomOptions = createDefaultLiveKitRoomOptions(AudioPresets.speech, null);
    expect(roomOptions.webAudioMix).toBe(false);
    expect(roomOptions.audioCaptureDefaults).toEqual({
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      channelCount: 1,
    });
    expect(roomOptions.publishDefaults).toEqual({
      dtx: true,
      red: true,
      audioPreset: AudioPresets.speech,
    });
  });

  it('deduplicates remote audio tracks by trackSid, ignores local tracks, and cleans up on detach', () => {
    const audioHost = document.createElement('div');
    document.body.append(audioHost);

    const makeTrack = (sid: string): RemoteAudioTrackLike => {
      const attached: HTMLMediaElement[] = [];
      return {
        kind: 'audio',
        sid,
        attach: vi.fn(() => {
          const el = document.createElement('audio');
          attached.push(el);
          return el;
        }),
        detach: vi.fn((target?: HTMLMediaElement) => {
          if (target) {
            const idx = attached.indexOf(target);
            if (idx >= 0) attached.splice(idx, 1);
            return [target];
          }
          return attached.splice(0);
        }),
      };
    };

    const registry = createRemoteAudioRegistry(audioHost, {
      isClosingOrDeafened: () => false,
      isDeafened: () => false,
      onPlaybackInterrupted: vi.fn(),
    });

    const localTrack = makeTrack('TR_LOCAL');
    expect(registry.attachRemoteAudio(localTrack, 'TR_LOCAL', true)).toBeNull();
    expect(localTrack.attach).not.toHaveBeenCalled();

    const remoteTrack1 = makeTrack('TR_1');
    const el1 = registry.attachRemoteAudio(remoteTrack1, 'TR_1', false);
    const el1Dup = registry.attachRemoteAudio(remoteTrack1, 'TR_1', false);
    expect(el1).not.toBeNull();
    expect(el1Dup).toBeNull();
    expect(remoteTrack1.attach).toHaveBeenCalledTimes(1);
    expect(audioHost.querySelectorAll('audio')).toHaveLength(1);

    const remoteTrack2 = makeTrack('TR_2');
    registry.attachRemoteAudio(remoteTrack2, 'TR_2', false);
    expect(audioHost.querySelectorAll('audio')).toHaveLength(2);
    expect(registry.attachedCount).toBe(2);

    registry.detachRemoteAudio(remoteTrack1, 'TR_1');
    expect(audioHost.querySelectorAll('audio')).toHaveLength(1);
    expect(registry.attachedCount).toBe(1);

    registry.clearAll();
    expect(audioHost.querySelectorAll('audio')).toHaveLength(0);
    expect(registry.attachedCount).toBe(0);

    audioHost.remove();
  });
});
