import { isDevMode } from '@angular/core';
import type {
  AudioCaptureOptions,
  AudioPreset,
  Participant,
  RoomOptions,
  TrackPublication,
} from 'livekit-client';
import type { ChatRealtimeEvent, RoomRealtimeEvent } from '../../../shared/models/voice-room.model';
import { CHAT_EVENTS_TOPIC, ROOM_EVENTS_TOPIC } from '../constants/room.constants';
import type {
  AudioQualityLevel,
  KrispFilterController,
  LiveKitConnectionHandle,
  LiveKitListener,
  LiveKitParticipantKind,
  LiveKitParticipantPresence,
} from '../models/livekit.model';
import {
  isHumanParticipantKind,
  parseLiveKitParticipantAttributes,
} from '../utils/room-presence.utils';
import { createBackgroundAudioKeepAlive } from './background-audio-keepalive';
import { attachKrispNoiseIsolation } from './livekit-noise-filter';

export interface RemoteAudioTrackLike {
  readonly kind: string;
  readonly sid?: string;
  attach(): HTMLMediaElement;
  detach(element?: HTMLMediaElement): HTMLMediaElement[];
}

export function createDefaultAudioCaptureOptions(
  preferredInputDeviceId?: string | null,
): AudioCaptureOptions {
  return {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
    channelCount: 1,
    ...(preferredInputDeviceId ? { deviceId: preferredInputDeviceId } : {}),
  };
}

export function createDefaultLiveKitRoomOptions(
  speechPreset: AudioPreset,
  preferredInputDeviceId?: string | null,
): RoomOptions {
  return {
    disconnectOnPageLeave: false,
    webAudioMix: false,
    adaptiveStream: true,
    dynacast: true,
    audioCaptureDefaults: createDefaultAudioCaptureOptions(preferredInputDeviceId),
    publishDefaults: {
      dtx: true,
      red: true,
      audioPreset: speechPreset,
    },
  };
}

export function createRemoteAudioRegistry(
  audioHost: HTMLElement,
  options: {
    readonly isClosingOrDeafened: () => boolean;
    readonly isDeafened: () => boolean;
    readonly getSinkId?: () => string | null;
    readonly onPlaybackInterrupted: () => void;
  },
) {
  const attachedBySid = new Map<
    string,
    { readonly element: HTMLMediaElement; readonly detach: () => void }
  >();
  const elementCleanups = new Map<HTMLMediaElement, () => void>();

  const attachRemoteAudio = (
    track: RemoteAudioTrackLike,
    trackSid: string | undefined,
    isLocalParticipant: boolean,
  ): HTMLMediaElement | null => {
    if (isLocalParticipant) return null;
    if (trackSid && attachedBySid.has(trackSid)) {
      return null;
    }

    const element = track.attach();
    element.autoplay = true;
    element.setAttribute('playsinline', '');
    element.muted = options.isDeafened();
    const sinkId = options.getSinkId?.();
    if (sinkId && typeof element.setSinkId === 'function') {
      void element.setSinkId(sinkId).catch(() => undefined);
    }
    if (trackSid) {
      element.setAttribute('data-track-sid', trackSid);
    }

    const onInterrupted = (): void => {
      if (options.isClosingOrDeafened()) return;
      options.onPlaybackInterrupted();
    };
    element.addEventListener('pause', onInterrupted);
    element.addEventListener('ended', onInterrupted);
    const cleanup = (): void => {
      element.removeEventListener('pause', onInterrupted);
      element.removeEventListener('ended', onInterrupted);
    };
    elementCleanups.set(element, cleanup);

    if (trackSid) {
      attachedBySid.set(trackSid, {
        element,
        detach: () => {
          cleanup();
          elementCleanups.delete(element);
          track.detach(element);
          element.remove();
        },
      });
    }

    audioHost.append(element);
    return element;
  };

  const detachRemoteAudio = (track: RemoteAudioTrackLike | undefined, trackSid?: string): void => {
    if (trackSid) {
      const entry = attachedBySid.get(trackSid);
      if (entry) {
        attachedBySid.delete(trackSid);
        entry.detach();
      }
    }
    if (!track) return;
    for (const element of track.detach()) {
      elementCleanups.get(element)?.();
      elementCleanups.delete(element);
      element.remove();
    }
  };

  const clearAll = (): void => {
    for (const entry of attachedBySid.values()) {
      entry.detach();
    }
    attachedBySid.clear();
    for (const [element, cleanup] of elementCleanups.entries()) {
      cleanup();
      element.remove();
    }
    elementCleanups.clear();
  };

  return {
    attachRemoteAudio,
    detachRemoteAudio,
    clearAll,
    get attachedCount(): number {
      return attachedBySid.size;
    },
  };
}

export const ROOM_EVENT_TYPES = new Set<string>([
  'STAGE_UPDATED',
  'ACTIVITY_UPDATED',
  'ACTIVITY_REVEALED',
  'ACTIVITY_CLEARED',
  'POLL_OPENED',
  'POLL_UPDATED',
  'POLL_CLOSED',
  'MIC_INVITE',
  'MIC_INVITE_DECLINED',
  'MICRO_MIC_UPDATED',
  'STAGE_INVITED',
  'STAGE_INVITE_DECLINED',
  'STAGE_INVITE_CANCELLED',
  'STAGE_INVITE_EXPIRED',
  'HAND_RAISED',
  'HAND_LOWERED',
  'HAND_RAISE_APPROVED',
  'SPEAKER_RECONNECTING',
  'SPEAKER_RECONNECTED',
  'SPEAKER_MUTED',
  'SPEAKER_UNMUTED',
  'PRESENCE_CHANGED',
  'ROOM_UPDATED',
  'REACTIONS',
  'PARTICIPANT_PROFILE_UPDATED',
  'COMMENT_PINNED',
  'COMMENT_UNPINNED',
  'HOST_RECONNECTING',
  'HOST_RECONNECTED',
  'HOST_TRANSFERRED',
  'ROOM_IDLE_WARNING',
  'MODERATOR_ASSIGNED',
  'MODERATOR_REVOKED',
  'ROOM_CLOSED_HOST_ABSENT',
]);

const CHAT_EVENT_TYPES = new Set<string>([
  'COMMENT_POSTED',
  'COMMENT_DELETED',
  'COMMENT_REACTED',
  'COMMENT_PINNED',
  'COMMENT_UNPINNED',
  'CHAT_MUTED',
  'CHAT_UNMUTED',
  'TOPIC_CHANGED',
]);

export function isRoomRealtimeEvent(value: unknown): value is RoomRealtimeEvent {
  if (typeof value !== 'object' || value === null) return false;
  const type: unknown = Reflect.get(value, 'type');
  return typeof type === 'string' && ROOM_EVENT_TYPES.has(type);
}

function isChatRealtimeEvent(value: unknown): value is ChatRealtimeEvent {
  if (typeof value !== 'object' || value === null) return false;
  const type: unknown = Reflect.get(value, 'type');
  return typeof type === 'string' && CHAT_EVENT_TYPES.has(type);
}

function decodeDataEvent<T>(
  payload: Uint8Array,
  guard: (value: unknown) => value is T,
): T | undefined {
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(payload));
    return guard(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

export async function defaultLiveKitConnector(
  url: string,
  token: string,
  options: {
    initialNoiseIsolation: boolean;
    preferredInputDeviceId: string | null;
    preferredOutputDeviceId?: string | null;
  },
  listener: LiveKitListener,
): Promise<LiveKitConnectionHandle> {
  const {
    AudioPresets,
    ConnectionQuality,
    ConnectionState,
    DisconnectReason,
    ParticipantKind,
    Room,
    RoomEvent,
    LogLevel,
    Track,
    setLogLevel,
  } = await import('livekit-client');

  setLogLevel(isDevMode() ? LogLevel.info : LogLevel.silent);

  const room = new Room(
    createDefaultLiveKitRoomOptions(AudioPresets.speech, options.preferredInputDeviceId),
  );

  const audioHost = document.createElement('div');
  audioHost.className = 'sr-only';
  audioHost.setAttribute('aria-hidden', 'true');
  audioHost.setAttribute('data-SadaFM-audio-host', 'true');
  document.body.append(audioHost);

  const keepAlive = createBackgroundAudioKeepAlive(audioHost);
  let preferredOutputDeviceId = options.preferredOutputDeviceId ?? null;
  let closing = false;
  let deafened = false;
  let publicationGeneration = 0;
  let noiseController: KrispFilterController | null = null;
  let desiredNoiseIsolation = options.initialNoiseIsolation;
  let lastActiveSpeakerIds = new Set<string>();
  const remoteAudioRegistry = createRemoteAudioRegistry(audioHost, {
    isClosingOrDeafened: () => closing || deafened,
    isDeafened: () => deafened,
    getSinkId: () => preferredOutputDeviceId,
    onPlaybackInterrupted: () => listener.onPlaybackInterrupted?.(),
  });
  let localTrackCleanup: (() => void) | null = null;

  const clearLocalTrackWatchers = (): void => {
    localTrackCleanup?.();
    localTrackCleanup = null;
  };

  const clearRemoteAudioElements = (): void => {
    remoteAudioRegistry.clearAll();
  };

  const onDeviceChange = (): void => {
    if (!closing) {
      listener.onDevicesChanged?.();
    }
  };
  if (
    typeof navigator !== 'undefined' &&
    navigator.mediaDevices &&
    typeof navigator.mediaDevices.addEventListener === 'function'
  ) {
    navigator.mediaDevices.addEventListener('devicechange', onDeviceChange);
  }

  const cleanupGlobalListeners = (): void => {
    keepAlive.dispose();
    clearLocalTrackWatchers();
    clearRemoteAudioElements();
    if (
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.removeEventListener === 'function'
    ) {
      navigator.mediaDevices.removeEventListener('devicechange', onDeviceChange);
    }
  };

  const mapKind = (
    kind: (typeof ParticipantKind)[keyof typeof ParticipantKind] | undefined,
  ): LiveKitParticipantKind => {
    if (kind === undefined || kind === ParticipantKind.STANDARD) return 'standard';
    switch (kind) {
      case ParticipantKind.AGENT:
        return 'agent';
      case ParticipantKind.EGRESS:
        return 'egress';
      case ParticipantKind.SIP:
        return 'sip';
      case ParticipantKind.INGRESS:
        return 'ingress';
      default:
        return 'other';
    }
  };

  const isHumanParticipant = (participant: Participant): boolean =>
    isHumanParticipantKind(mapKind(participant.kind));

  const reportMicState = (publication: TrackPublication, participant: Participant): void => {
    const identity = participant.identity?.trim();
    if (!identity || !isHumanParticipant(participant)) return;
    if (publication.source === Track.Source.Microphone) {
      listener.onMicrophoneMuted(
        identity,
        publication.isMuted,
        participant === room.localParticipant,
      );
    }
  };

  const collectRemoteAudioSids = (): { primarySids: string[]; secondarySids: string[] } => {
    const primarySids: string[] = [];
    const secondarySids: string[] = [];
    for (const participant of room.remoteParticipants.values()) {
      if (!isHumanParticipant(participant) || !participant.identity?.trim()) continue;
      for (const pub of participant.audioTrackPublications.values()) {
        if (!pub.trackSid) continue;
        if (lastActiveSpeakerIds.has(participant.identity) || primarySids.length < 2) {
          primarySids.push(pub.trackSid);
        } else {
          secondarySids.push(pub.trackSid);
        }
      }
    }
    return { primarySids, secondarySids };
  };

  const mapQuality = (
    q: (typeof ConnectionQuality)[keyof typeof ConnectionQuality],
  ): AudioQualityLevel => {
    switch (q) {
      case ConnectionQuality.Excellent:
        return 'excellent';
      case ConnectionQuality.Good:
        return 'good';
      case ConnectionQuality.Poor:
        return 'poor';
      case ConnectionQuality.Lost:
        return 'lost';
      default:
        return 'unknown';
    }
  };

  const syncParticipantMicState = (participant: Participant): void => {
    const identity = participant.identity?.trim();
    if (!identity || !isHumanParticipant(participant)) return;
    const micPub = participant.getTrackPublication(Track.Source.Microphone);
    listener.onMicrophoneMuted(
      identity,
      micPub ? micPub.isMuted : true,
      participant === room.localParticipant,
    );
  };

  const toPresence = (participant: Participant): LiveKitParticipantPresence =>
    parseLiveKitParticipantAttributes({
      identity: participant.identity?.trim() ?? '',
      name: participant.name,
      attributes: participant.attributes,
      metadata: participant.metadata,
      isLocal: participant === room.localParticipant,
      kind: mapKind(participant.kind),
      connectionQuality: mapQuality(participant.connectionQuality),
    });

  const emitParticipantsSnapshot = (): void => {
    const byIdentity = new Map<string, LiveKitParticipantPresence>();
    if (room.state === ConnectionState.Connected) {
      const localIdentity = room.localParticipant.identity?.trim();
      if (localIdentity) {
        byIdentity.set(localIdentity, toPresence(room.localParticipant));
      }
    }
    for (const participant of room.remoteParticipants.values()) {
      const identity = participant.identity?.trim();
      if (!identity) continue;
      byIdentity.set(identity, toPresence(participant));
    }
    listener.onParticipantsSnapshot?.(Array.from(byIdentity.values()));
  };

  room
    .on(RoomEvent.ConnectionStateChanged, (state) => {
      if (state === ConnectionState.Connected) {
        emitParticipantsSnapshot();
        syncParticipantMicState(room.localParticipant);
      }
    })
    .on(RoomEvent.ParticipantConnected, (participant) => {
      const identity = participant.identity?.trim();
      if (!identity) return;
      syncParticipantMicState(participant);
      listener.onParticipantConnected?.(toPresence(participant));
    })
    .on(RoomEvent.ParticipantDisconnected, (participant) => {
      for (const publication of participant.audioTrackPublications.values()) {
        const trackSid = publication.trackSid || publication.track?.sid;
        remoteAudioRegistry.detachRemoteAudio(publication.track, trackSid);
      }
      const identity = participant.identity?.trim();
      if (!identity) return;
      listener.onParticipantDisconnected?.(identity);
    })
    .on(RoomEvent.ParticipantAttributesChanged, (_changedAttributes, participant) => {
      if (!participant.identity?.trim()) return;
      listener.onParticipantUpdated?.(toPresence(participant));
    })
    .on(RoomEvent.ParticipantMetadataChanged, (_metadata, participant) => {
      if (!participant.identity?.trim()) return;
      listener.onParticipantUpdated?.(toPresence(participant));
    })
    .on(RoomEvent.ParticipantNameChanged, (_name, participant) => {
      if (!participant.identity?.trim()) return;
      listener.onParticipantUpdated?.(toPresence(participant));
    })
    .on(RoomEvent.TrackPublished, (publication, participant) => {
      reportMicState(publication, participant);
    })
    .on(RoomEvent.TrackUnpublished, (publication, participant) => {
      const identity = participant.identity?.trim();
      if (
        identity &&
        isHumanParticipant(participant) &&
        publication.source === Track.Source.Microphone
      ) {
        listener.onMicrophoneMuted(identity, true, false);
      }
    })
    .on(RoomEvent.LocalTrackUnpublished, (publication, participant) => {
      if (publication.source === Track.Source.Microphone) {
        listener.onMicrophoneMuted(participant.identity, true, true);
      }
    })
    .on(RoomEvent.TrackSubscribed, (track, publication, participant) => {
      const isLocal = (participant as Participant) === room.localParticipant || participant.isLocal;
      if (!isLocal && track.kind === Track.Kind.Audio) {
        const trackSid = publication.trackSid || track.sid;
        remoteAudioRegistry.attachRemoteAudio(track, trackSid, false);
      }
      reportMicState(publication, participant);
    })
    .on(RoomEvent.TrackMuted, reportMicState)
    .on(RoomEvent.TrackUnmuted, reportMicState)
    .on(RoomEvent.TrackUnsubscribed, (track, publication) => {
      const trackSid = publication.trackSid || track.sid;
      remoteAudioRegistry.detachRemoteAudio(track, trackSid);
    })
    .on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
      const ids = speakers
        .filter((p) => isHumanParticipant(p) && Boolean(p.identity?.trim()))
        .map((p) => p.identity.trim());
      lastActiveSpeakerIds = new Set(ids);
      listener.onActiveSpeakers(ids);
    })
    .on(RoomEvent.DataReceived, (payload, participant, _kind, topic) => {
      if (participant !== undefined) return;
      if (topic === ROOM_EVENTS_TOPIC) {
        const event = decodeDataEvent(payload, isRoomRealtimeEvent);
        if (event) listener.onRoomEvent(event);
      } else if (topic === CHAT_EVENTS_TOPIC) {
        const event = decodeDataEvent(payload, isChatRealtimeEvent);
        if (event) listener.onChatEvent(event);
      }
    })
    .on(RoomEvent.LocalTrackPublished, (publication) => {
      const micTrack = publication.audioTrack;
      if (publication.source !== Track.Source.Microphone || !micTrack) return;

      clearLocalTrackWatchers();
      const mediaTrack = micTrack.mediaStreamTrack;
      if (mediaTrack) {
        const handleEnded = (): void => {
          if (!closing) listener.onTrackEnded?.();
        };
        const handleMute = (): void => {
          if (!closing) listener.onTrackMuteChanged?.(true);
        };
        const handleUnmute = (): void => {
          if (!closing) listener.onTrackMuteChanged?.(false);
        };
        mediaTrack.addEventListener('ended', handleEnded);
        mediaTrack.addEventListener('mute', handleMute);
        mediaTrack.addEventListener('unmute', handleUnmute);
        localTrackCleanup = () => {
          mediaTrack.removeEventListener('ended', handleEnded);
          mediaTrack.removeEventListener('mute', handleMute);
          mediaTrack.removeEventListener('unmute', handleUnmute);
        };
      }

      const publicationId = ++publicationGeneration;
      void (async () => {
        const controller = await attachKrispNoiseIsolation(micTrack, desiredNoiseIsolation);
        if (publicationId !== publicationGeneration || closing) {
          void controller.dispose();
          return;
        }
        noiseController = controller;
        listener.onNoiseIsolationMode(controller.mode);
      })();
    })
    .on(RoomEvent.LocalTrackUnpublished, (publication) => {
      if (publication.source === Track.Source.Microphone) {
        ++publicationGeneration;
        clearLocalTrackWatchers();
      }
      if (publication.source === Track.Source.Microphone && noiseController) {
        void noiseController.dispose();
        noiseController = null;
      }
    })
    .on(RoomEvent.AudioPlaybackStatusChanged, (canPlayback) => {
      listener.onSoundBlocked(!canPlayback);
      if (canPlayback && !deafened && !closing) {
        keepAlive.start();
      } else {
        keepAlive.pause();
      }
    })
    .on(RoomEvent.ActiveDeviceChanged, () => {
      listener.onDevicesChanged?.();
    })
    .on(RoomEvent.MediaDevicesError, (err) => {
      listener.onMediaDeviceError?.(
        err instanceof Error && err.message ? err.message : 'Mic access failed.',
      );
    })
    .on(RoomEvent.ParticipantPermissionsChanged, (_prev, participant) => {
      if (participant === room.localParticipant) {
        listener.onCanPublishChanged(participant.permissions?.canPublish ?? false);
      }
    })
    .on(RoomEvent.ConnectionQualityChanged, (quality, participant) => {
      const mappedQuality = mapQuality(quality);
      const identity = participant.identity?.trim();
      if (identity && isHumanParticipant(participant)) {
        listener.onParticipantConnectionQuality?.(identity, mappedQuality);
      }
      if (participant === room.localParticipant) {
        listener.onConnectionQuality(mappedQuality, collectRemoteAudioSids());
      }
    })
    .on(RoomEvent.SignalReconnecting, () => listener.onLinkStatus('reconnecting'))
    .on(RoomEvent.Reconnecting, () => listener.onLinkStatus('reconnecting'))
    .on(RoomEvent.Reconnected, () => {
      emitParticipantsSnapshot();
      if (room.state === ConnectionState.Connected) {
        syncParticipantMicState(room.localParticipant);
      }
      for (const participant of room.remoteParticipants.values()) {
        syncParticipantMicState(participant);
      }
      listener.onLinkStatus('connected');
    })
    .on(RoomEvent.Disconnected, (reason) => {
      ++publicationGeneration;
      cleanupGlobalListeners();
      audioHost.remove();
      if (noiseController) {
        void noiseController.dispose();
        noiseController = null;
      }
      if (!closing) {
        const message =
          reason === DisconnectReason.ROOM_DELETED
            ? 'Room ended.'
            : reason === DisconnectReason.PARTICIPANT_REMOVED
              ? 'You were removed from this room.'
              : undefined;
        listener.onDisconnected(message);
      }
    });

  try {
    await room.connect(url, token);
  } catch (err) {
    closing = true;
    cleanupGlobalListeners();
    try {
      await room.disconnect();
    } catch {
      // Ignore disconnect error during failed connect cleanup
    }
    audioHost.remove();
    throw err;
  }

  emitParticipantsSnapshot();
  for (const participant of room.remoteParticipants.values()) {
    syncParticipantMicState(participant);
  }
  if (!room.canPlaybackAudio) {
    try {
      await room.startAudio();
    } catch {
      // Browser autoplay policy may require a user gesture; LiveKitAudioEngine will unlock automatically on first interaction.
    }
  }
  listener.onSoundBlocked(!room.canPlaybackAudio);
  if (room.canPlaybackAudio && !deafened) {
    keepAlive.start();
  }

  const captureDefaults = (): AudioCaptureOptions =>
    createDefaultAudioCaptureOptions(options.preferredInputDeviceId);

  return {
    setMicrophone: async (enabled: boolean) => {
      await room.localParticipant.setMicrophoneEnabled(enabled, captureDefaults());
    },
    recoverMicrophone: async (shouldBeEnabled: boolean) => {
      if (!shouldBeEnabled) return true;
      const pub = room.localParticipant.getTrackPublication(Track.Source.Microphone);
      const track = pub?.audioTrack;
      const mediaTrack = track?.mediaStreamTrack;
      if (!pub || !track || !mediaTrack || mediaTrack.readyState === 'ended') {
        try {
          await room.localParticipant.setMicrophoneEnabled(false);
        } catch {
          /* Ignore errors clearing stale ended publication before republishing. */
        }
        await room.localParticipant.setMicrophoneEnabled(true, captureDefaults());
      } else if (pub.isMuted) {
        await room.localParticipant.setMicrophoneEnabled(true, captureDefaults());
      }
      const refreshed = room.localParticipant.getTrackPublication(Track.Source.Microphone)
        ?.audioTrack?.mediaStreamTrack;
      return Boolean(refreshed && refreshed.readyState === 'live');
    },
    setDeafened: async (nextDeafened: boolean) => {
      deafened = nextDeafened;
      if (nextDeafened) {
        keepAlive.pause();
      }
      const elements = audioHost.querySelectorAll('audio, video');
      for (const el of elements) {
        if (el instanceof HTMLMediaElement) {
          el.muted = nextDeafened;
          if (!nextDeafened && el.paused) {
            void el.play().catch(() => undefined);
          }
        }
      }
      if (!nextDeafened) {
        try {
          await room.startAudio();
          keepAlive.start();
        } catch {
          /* Autoplay unlock handled via soundBlocked state if gesture required. */
        }
      }
    },
    setNoiseIsolation: async (enabled: boolean) => {
      desiredNoiseIsolation = enabled;
      if (!noiseController) {
        return enabled ? 'webrtc-fallback' : 'krisp-bypassed';
      }
      const mode = await noiseController.setEnabled(enabled);
      listener.onNoiseIsolationMode(mode);
      return mode;
    },
    selectAudioInputDevice: async (deviceId: string) => {
      if (!(await room.switchActiveDevice('audioinput', deviceId))) {
        throw new Error('Mic switch failed.');
      }
      options.preferredInputDeviceId = deviceId;
    },
    listAudioInputDevices: async () => {
      const devices = await Room.getLocalDevices('audioinput', false);
      return devices.map((d, index) => ({
        deviceId: d.deviceId,
        label: d.label.trim() || `Mic ${index + 1}`,
      }));
    },
    selectAudioOutputDevice: async (deviceId: string) => {
      let switched = false;
      try {
        switched = await room.switchActiveDevice('audiooutput', deviceId);
      } catch {
        switched = false;
      }
      const elements = audioHost.querySelectorAll('audio, video');
      let appliedSink = false;
      for (const el of elements) {
        if (el instanceof HTMLMediaElement && typeof el.setSinkId === 'function') {
          try {
            await el.setSinkId(deviceId);
            appliedSink = true;
          } catch {
            // Continue applying to remaining audio elements
          }
        }
      }
      await keepAlive.setSinkId(deviceId);
      if (!switched && !appliedSink && elements.length > 0) {
        throw new Error('Speaker switch failed.');
      }
      preferredOutputDeviceId = deviceId;
    },
    listAudioOutputDevices: async () => {
      if (
        typeof HTMLMediaElement === 'undefined' ||
        typeof HTMLMediaElement.prototype.setSinkId !== 'function'
      ) {
        return [];
      }
      const devices = await Room.getLocalDevices('audiooutput', false);
      return devices.map((d, index) => ({
        deviceId: d.deviceId,
        label: d.label.trim() || `Speaker ${index + 1}`,
      }));
    },
    startAudio: async () => {
      await room.startAudio();
      if (!deafened && !closing) {
        keepAlive.start();
      }
    },
    disconnect: async () => {
      closing = true;
      cleanupGlobalListeners();
      if (noiseController) {
        await noiseController.dispose();
        noiseController = null;
      }
      try {
        await room.disconnect();
      } finally {
        audioHost.remove();
      }
    },
  };
}
