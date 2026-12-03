import type {
  ChatRealtimeEvent,
  NetworkMode,
  RoomRealtimeEvent,
} from '../../../shared/models/voice-room.model';

export type NoiseIsolationMode =
  'krisp-active' | 'krisp-bypassed' | 'webrtc-fallback' | 'unsupported';

export interface KrispFilterController {
  readonly mode: NoiseIsolationMode;
  setEnabled(enabled: boolean): Promise<NoiseIsolationMode>;
  dispose(): Promise<void>;
}

export type LiveKitConnectionStatus =
  'idle' | 'connecting' | 'connected' | 'reconnecting' | 'failed';

export type AudioQualityLevel = 'unknown' | 'excellent' | 'good' | 'poor' | 'lost';

export interface AudioDeviceOption {
  readonly deviceId: string;
  readonly label: string;
}

export interface NetworkModeChange {
  readonly mode: NetworkMode;
  readonly primarySids: readonly string[];
  readonly secondarySids: readonly string[];
}

export type AudioSessionState =
  | { readonly status: 'idle' }
  | { readonly status: 'connecting' }
  | { readonly status: 'live' }
  | { readonly status: 'reconnecting'; readonly attempt: number }
  | {
      readonly status: 'interrupted';
      readonly reason: 'background' | 'device' | 'network';
    }
  | { readonly status: 'blocked'; readonly reason: 'autoplay' | 'mic-permission' }
  | { readonly status: 'failed'; readonly message: string };

export const AUDIO_RECOVERY_CONFIG = {
  maxAttempts: 4,
  baseDelayMs: 1000,
  maxDelayMs: 8000,
} as const;

export type LiveKitParticipantAuthority = 'HOST' | 'MODERATOR' | 'MEMBER';

export type LiveKitParticipantPosition = 'ON_STAGE' | 'AUDIENCE' | 'QUEUED';

export type LiveKitParticipantKind = 'standard' | 'ingress' | 'egress' | 'sip' | 'agent' | 'other';

export interface LiveKitParticipantPresence {
  readonly identity: string;
  readonly name: string;
  readonly attributes: Readonly<Record<string, string>>;
  readonly isLocal: boolean;
  readonly kind?: LiveKitParticipantKind;
  readonly connectionQuality?: AudioQualityLevel;
  readonly authority?: LiveKitParticipantAuthority;
  readonly position?: LiveKitParticipantPosition;
  readonly displayName?: string | null;
  readonly avatarUrl?: string | null;
  readonly seatJoinedAt?: number | null;
  readonly seatMode?: 'STANDARD' | 'MICRO_MIC';
  readonly softExpiresAt?: number | null;
}

export interface LiveKitRoomEventHandlers {
  readonly onRoomEnded?: (message: string) => void;
  readonly onReconnected?: () => void;
  readonly onUnexpectedDisconnect?: () => void;
  readonly onPlaybackInterrupted?: () => void;
  readonly onTrackEnded?: () => void;
  readonly onTrackMuteChanged?: (muted: boolean) => void;
  readonly onMediaDeviceError?: (message: string) => void;
  readonly onDevicesChanged?: () => void;
  readonly onRoomEvent?: (event: RoomRealtimeEvent) => void;
  readonly onChatEvent?: (event: ChatRealtimeEvent) => void;
  readonly onNetworkModeChange?: (change: NetworkModeChange) => void;
  readonly onParticipantsSnapshot?: (participants: readonly LiveKitParticipantPresence[]) => void;
  readonly onParticipantConnected?: (participant: LiveKitParticipantPresence) => void;
  readonly onParticipantDisconnected?: (identity: string) => void;
  readonly onParticipantUpdated?: (participant: LiveKitParticipantPresence) => void;
  readonly onParticipantConnectionQuality?: (identity: string, quality: AudioQualityLevel) => void;
}

export interface LiveKitListener {
  readonly onActiveSpeakers: (identities: readonly string[]) => void;
  readonly onMicrophoneMuted: (identity: string, muted: boolean, isLocal: boolean) => void;
  readonly onCanPublishChanged: (canPublish: boolean) => void;
  readonly onSoundBlocked: (blocked: boolean) => void;
  readonly onLinkStatus: (status: LiveKitConnectionStatus) => void;
  readonly onConnectionQuality: (
    quality: AudioQualityLevel,
    trackSnapshot: {
      primarySids: readonly string[];
      secondarySids: readonly string[];
    },
  ) => void;
  readonly onNoiseIsolationMode: (mode: NoiseIsolationMode) => void;
  readonly onRoomEvent: (event: RoomRealtimeEvent) => void;
  readonly onChatEvent: (event: ChatRealtimeEvent) => void;
  readonly onDisconnected: (terminalMessage?: string) => void;
  readonly onPlaybackInterrupted?: () => void;
  readonly onTrackEnded?: () => void;
  readonly onTrackMuteChanged?: (muted: boolean) => void;
  readonly onMediaDeviceError?: (message: string) => void;
  readonly onDevicesChanged?: () => void;
  readonly onParticipantsSnapshot?: (participants: readonly LiveKitParticipantPresence[]) => void;
  readonly onParticipantConnected?: (participant: LiveKitParticipantPresence) => void;
  readonly onParticipantDisconnected?: (identity: string) => void;
  readonly onParticipantUpdated?: (participant: LiveKitParticipantPresence) => void;
  readonly onParticipantConnectionQuality?: (identity: string, quality: AudioQualityLevel) => void;
}

export interface LiveKitConnectionHandle {
  setMicrophone(enabled: boolean): Promise<void>;
  setNoiseIsolation(enabled: boolean): Promise<NoiseIsolationMode>;
  selectAudioInputDevice(deviceId: string): Promise<void>;
  listAudioInputDevices(): Promise<readonly AudioDeviceOption[]>;
  selectAudioOutputDevice?(deviceId: string): Promise<void>;
  listAudioOutputDevices?(): Promise<readonly AudioDeviceOption[]>;
  startAudio(): Promise<void>;
  disconnect(): Promise<void>;
  setDeafened?(deafened: boolean): Promise<void>;
  recoverMicrophone?(shouldBeEnabled: boolean): Promise<boolean>;
}

export type LiveKitConnectorFn = (
  url: string,
  token: string,
  options: {
    initialNoiseIsolation: boolean;
    preferredInputDeviceId: string | null;
    preferredOutputDeviceId?: string | null;
  },
  listener: LiveKitListener,
) => Promise<LiveKitConnectionHandle>;
