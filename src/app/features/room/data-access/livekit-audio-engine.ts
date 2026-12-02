import { isPlatformBrowser } from '@angular/common';
import {
  computed,
  DestroyRef,
  inject,
  linkedSignal,
  PLATFORM_ID,
  resource,
  Service,
  signal,
} from '@angular/core';
import { BrowserStorage } from '../../../core/services/browser-storage';
import {
  AUDIO_INPUT_STORAGE_KEY,
  AUDIO_OUTPUT_STORAGE_KEY,
  MIC_MUTED_STORAGE_KEY,
} from '../../../shared/constants/storage-keys.constants';
import type { NetworkMode, RoomSessionDto } from '../../../shared/models/voice-room.model';
import type {
  AudioDeviceOption,
  AudioQualityLevel,
  LiveKitConnectionHandle,
  LiveKitConnectionStatus,
  LiveKitListener,
  LiveKitParticipantPresence,
  LiveKitRoomEventHandlers,
  NetworkModeChange,
  NoiseIsolationMode,
} from '../models/livekit.model';
import { LIVEKIT_CONNECTOR } from '../tokens/livekit-connector.token';
import {
  buildConnectedParticipantMaps,
  isHumanParticipantKind,
} from '../utils/room-presence.utils';
import { VoiceRoomApi } from './voice-room-api';

function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

@Service()
export class LiveKitAudioEngine {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly connector = inject(LIVEKIT_CONNECTOR);
  private readonly destroyRef = inject(DestroyRef);
  private readonly storage = inject(BrowserStorage);
  private readonly voiceRoomApi = inject(VoiceRoomApi, { optional: true });

  private readonly eventHandlers = new Set<LiveKitRoomEventHandlers>();
  private readonly activeConnection = signal<LiveKitConnectionHandle | null>(null);
  private generation = 0;
  private currentRoomId: string | null = null;
  private lastReportedNetworkMode: NetworkMode = 'OPTIMAL';
  private muteSyncTimer: ReturnType<typeof setTimeout> | null = null;
  private removeAudioUnlockListeners: (() => void) | null = null;

  private readonly audioDevicesResource = resource<
    readonly AudioDeviceOption[],
    LiveKitConnectionHandle | undefined
  >({
    params: () => this.activeConnection() ?? undefined,
    defaultValue: [],
    loader: async ({ params: connection, abortSignal }) => {
      try {
        const devices = await connection.listAudioInputDevices();
        return abortSignal.aborted ? [] : devices;
      } catch {
        // Device enumeration may require mic permission first
        return [];
      }
    },
  });

  private readonly audioOutputDevicesResource = resource<
    readonly AudioDeviceOption[],
    LiveKitConnectionHandle | undefined
  >({
    params: () => this.activeConnection() ?? undefined,
    defaultValue: [],
    loader: async ({ params: connection, abortSignal }) => {
      if (!connection.listAudioOutputDevices) return [];
      try {
        const devices = await connection.listAudioOutputDevices();
        return abortSignal.aborted ? [] : devices;
      } catch {
        return [];
      }
    },
  });

  private readonly statusState = signal<LiveKitConnectionStatus>('idle');
  private readonly canPublishState = signal(false);
  private readonly micOnState = signal(false);
  private readonly isMutedByHostState = signal(false);
  private readonly micErrorState = signal<string | null>(null);
  private readonly soundBlockedState = signal(false);
  private readonly deafenedState = signal(false);
  private readonly speakingIdsState = signal<readonly string[]>([]);
  private readonly mutedIdsState = signal<readonly string[]>([]);
  private readonly connectionQualityState = signal<AudioQualityLevel>('unknown');
  private readonly lastNetworkModeChangeState = signal<NetworkModeChange | null>(null);
  private readonly noiseIsolationEnabledState = signal(true);
  private readonly noiseIsolationModeState = signal<NoiseIsolationMode>('webrtc-fallback');
  private readonly connectedParticipantsState = signal<
    ReadonlyMap<string, LiveKitParticipantPresence>
  >(new Map());
  private readonly agentParticipantsState = signal<ReadonlyMap<string, LiveKitParticipantPresence>>(
    new Map(),
  );
  private readonly lostParticipantIdsState = signal<ReadonlySet<string>>(new Set());

  readonly status = this.statusState.asReadonly();
  readonly canPublish = this.canPublishState.asReadonly();
  readonly micOn = this.micOnState.asReadonly();
  readonly isMutedByHost = this.isMutedByHostState.asReadonly();
  readonly micError = this.micErrorState.asReadonly();
  readonly soundBlocked = this.soundBlockedState.asReadonly();
  readonly deafened = this.deafenedState.asReadonly();
  readonly speakingIds = this.speakingIdsState.asReadonly();
  readonly mutedIds = this.mutedIdsState.asReadonly();
  readonly speakingIdSet = computed<ReadonlySet<string>>(() => new Set(this.speakingIds()));
  readonly mutedIdSet = computed<ReadonlySet<string>>(() => new Set(this.mutedIds()));
  readonly connectionQuality = this.connectionQualityState.asReadonly();
  readonly lastNetworkModeChange = this.lastNetworkModeChangeState.asReadonly();
  readonly noiseIsolationEnabled = this.noiseIsolationEnabledState.asReadonly();
  readonly noiseIsolationMode = this.noiseIsolationModeState.asReadonly();
  readonly connectedParticipants = this.connectedParticipantsState.asReadonly();
  readonly agentParticipants = this.agentParticipantsState.asReadonly();
  readonly lostParticipantIds = this.lostParticipantIdsState.asReadonly();
  readonly audioInputDevices = computed<readonly AudioDeviceOption[]>(() =>
    this.audioDevicesResource.hasValue() ? this.audioDevicesResource.value() : [],
  );
  readonly audioOutputDevices = computed<readonly AudioDeviceOption[]>(() =>
    this.audioOutputDevicesResource.hasValue() ? this.audioOutputDevicesResource.value() : [],
  );
  private readonly selectedAudioInputIdState = linkedSignal<
    readonly AudioDeviceOption[],
    string | null
  >({
    source: () => this.audioInputDevices(),
    computation: (devices, previous) => {
      const preferred = previous?.value ?? this.storage.getString('local', AUDIO_INPUT_STORAGE_KEY);
      if (devices.length === 0 || devices.some((device) => device.deviceId === preferred)) {
        return preferred;
      }
      return devices[0]?.deviceId ?? null;
    },
  });
  readonly selectedAudioInputId = this.selectedAudioInputIdState.asReadonly();
  private readonly selectedAudioOutputIdState = linkedSignal<
    readonly AudioDeviceOption[],
    string | null
  >({
    source: () => this.audioOutputDevices(),
    computation: (devices, previous) => {
      const preferred =
        previous?.value ?? this.storage.getString('local', AUDIO_OUTPUT_STORAGE_KEY);
      if (devices.length === 0 || devices.some((device) => device.deviceId === preferred)) {
        return preferred;
      }
      return devices[0]?.deviceId ?? null;
    },
  });
  readonly selectedAudioOutputId = this.selectedAudioOutputIdState.asReadonly();

  constructor() {
    this.destroyRef.onDestroy(() => {
      void this.disconnect();
    });
  }

  onEvents(handlers: LiveKitRoomEventHandlers): () => void {
    this.eventHandlers.add(handlers);
    return () => {
      this.eventHandlers.delete(handlers);
    };
  }

  connectSession(session: RoomSessionDto, onDone?: (connected: boolean) => void): void {
    void this.connect(session).then((ok) => onDone?.(ok));
  }

  disconnectSession(onDone?: () => void): void {
    void this.disconnect().then(() => onDone?.());
  }

  toggleMic(onDone?: (ok: boolean) => void): void {
    void this.toggleMicrophone().then((ok) => onDone?.(ok));
  }

  toggleNoise(onDone?: (mode: NoiseIsolationMode) => void): void {
    void this.toggleNoiseIsolation().then((mode) => onDone?.(mode));
  }

  selectInputDevice(deviceId: string, onDone?: (ok: boolean) => void): void {
    void this.selectAudioInputDevice(deviceId).then((ok) => onDone?.(ok));
  }

  selectOutputDevice(deviceId: string, onDone?: (ok: boolean) => void): void {
    void this.selectAudioOutputDevice(deviceId).then((ok) => onDone?.(ok));
  }

  enableAudioPlayback(onDone?: (ok: boolean) => void): void {
    void this.enableAudio().then((ok) => onDone?.(ok));
  }

  async connect(session: RoomSessionDto): Promise<boolean> {
    if (!isPlatformBrowser(this.platformId)) {
      return false;
    }

    const gen = ++this.generation;
    this.currentRoomId = session.room.id;
    this.statusState.set('connecting');
    await this.closeCurrent();
    if (gen !== this.generation) return false;
    const mutedByHost = session.isMutedByHost ?? false;
    this.isMutedByHostState.set(mutedByHost);
    this.canPublishState.set(session.canPublishAudio && !mutedByHost);
    this.lastReportedNetworkMode = 'OPTIMAL';

    try {
      const handle = await this.connector(
        session.mediaUrl,
        session.mediaToken,
        {
          initialNoiseIsolation: this.noiseIsolationEnabled(),
          preferredInputDeviceId: this.selectedAudioInputId(),
          preferredOutputDeviceId: this.selectedAudioOutputId(),
        },
        this.createListener(gen),
      );

      if (gen !== this.generation) {
        await handle.disconnect();
        return false;
      }

      this.activeConnection.set(handle);
      this.statusState.set('connected');
      if (this.soundBlocked()) {
        const unlocked = await this.enableAudio();
        if (!unlocked && gen === this.generation) {
          this.armAutoAudioUnlock();
        }
      }
      const effectivelySelfMuted =
        session.isSelfMuted !== undefined
          ? session.isSelfMuted
          : this.hasMicPreferenceFor(session.room.id)
            ? this.wasMicMutedFor(session.room.id)
            : session.role !== 'HOST';
      const shouldEnableMic = this.canPublish() && !mutedByHost && !effectivelySelfMuted;
      if (shouldEnableMic) {
        await this.setMicrophone(true);
      } else {
        this.micOnState.set(false);
        if (session.isSelfMuted !== undefined || effectivelySelfMuted) {
          this.rememberMicMuted(session.room.id, effectivelySelfMuted);
        }
      }
      return true;
    } catch {
      if (gen === this.generation) {
        this.canPublishState.set(false);
        this.statusState.set('failed');
      }
      return false;
    }
  }

  async toggleMicrophone(): Promise<boolean> {
    const roomId = this.currentRoomId;
    if (!this.canPublish() || this.isMutedByHost()) return false;
    const nextMicEnabled = !this.micOn();
    const ok = await this.setMicrophone(nextMicEnabled);
    if (ok && roomId) {
      this.scheduleSelfMuteSync(roomId, !nextMicEnabled);
    }
    return ok;
  }

  applyHostMute(muted: boolean): void {
    this.isMutedByHostState.set(muted);
    if (muted) {
      this.canPublishState.set(false);
      void this.setMicrophone(false, false);
      return;
    }
    this.canPublishState.set(true);
  }

  shouldMicrophoneBeEnabled(): boolean {
    if (!this.canPublish() || this.isMutedByHost() || !this.currentRoomId) {
      return false;
    }
    return !this.wasMicMutedFor(this.currentRoomId);
  }

  async recoverMicrophone(): Promise<boolean> {
    const connection = this.activeConnection();
    if (!connection) return false;
    if (!this.shouldMicrophoneBeEnabled()) {
      this.micOnState.set(false);
      return true;
    }
    try {
      const ok = connection.recoverMicrophone
        ? await connection.recoverMicrophone(true)
        : await this.setMicrophone(true, false);
      if (connection !== this.activeConnection()) return false;
      this.micOnState.set(ok);
      if (ok) {
        this.micErrorState.set(null);
        this.refreshAudioInputDevices();
      }
      return ok;
    } catch {
      if (connection === this.activeConnection()) {
        this.micOnState.set(false);
        this.micErrorState.set('Mic access blocked or unavailable.');
      }
      return false;
    }
  }

  async toggleDeafened(): Promise<boolean> {
    const next = !this.deafenedState();
    await this.setDeafened(next);
    return this.deafenedState();
  }

  async setDeafened(deafened: boolean): Promise<void> {
    this.deafenedState.set(deafened);
    const connection = this.activeConnection();
    if (!connection) return;
    try {
      await connection.setDeafened?.(deafened);
    } catch {
      /* Ignore deafen errors; element mute state will re-sync on playback start. */
    }
  }

  async setMicrophone(enabled: boolean, persistPreference = true): Promise<boolean> {
    const connection = this.activeConnection();
    if (!connection || (enabled && !this.canPublish())) {
      this.micOnState.set(false);
      return false;
    }
    try {
      await connection.setMicrophone(enabled);
      if (connection !== this.activeConnection()) return false;
      this.micOnState.set(enabled && this.activeConnection() !== null);
      if (persistPreference) {
        this.rememberMicMuted(this.currentRoomId, !enabled);
      }
      this.micErrorState.set(null);
      if (enabled) {
        this.refreshAudioInputDevices();
      }
      return true;
    } catch (err) {
      if (connection !== this.activeConnection()) return false;
      this.micOnState.set(false);
      this.micErrorState.set(
        err instanceof Error && err.message
          ? 'Mic access blocked or unavailable.'
          : "Couldn't turn on your mic.",
      );
      return false;
    }
  }

  async toggleNoiseIsolation(): Promise<NoiseIsolationMode> {
    const next = !this.noiseIsolationEnabled();
    this.noiseIsolationEnabledState.set(next);
    const connection = this.activeConnection();
    if (connection) {
      const mode = await connection.setNoiseIsolation(next);
      if (connection === this.activeConnection() && next === this.noiseIsolationEnabled()) {
        this.noiseIsolationModeState.set(mode);
      }
    }
    return this.noiseIsolationMode();
  }

  refreshAudioInputDevices(): void {
    if (this.activeConnection()) {
      this.audioDevicesResource.reload();
      this.audioOutputDevicesResource.reload();
    }
  }

  refreshAudioOutputDevices(): void {
    if (this.activeConnection()) {
      this.audioOutputDevicesResource.reload();
    }
  }

  async selectAudioInputDevice(deviceId: string): Promise<boolean> {
    const connection = this.activeConnection();
    if (!connection) {
      this.selectedAudioInputIdState.set(deviceId);
      this.storage.setString('local', AUDIO_INPUT_STORAGE_KEY, deviceId);
      return true;
    }
    try {
      await connection.selectAudioInputDevice(deviceId);
      if (connection !== this.activeConnection()) return false;
      this.selectedAudioInputIdState.set(deviceId);
      this.storage.setString('local', AUDIO_INPUT_STORAGE_KEY, deviceId);
      return true;
    } catch {
      return false;
    }
  }

  async selectAudioOutputDevice(deviceId: string): Promise<boolean> {
    const connection = this.activeConnection();
    if (!connection?.selectAudioOutputDevice) {
      this.selectedAudioOutputIdState.set(deviceId);
      this.storage.setString('local', AUDIO_OUTPUT_STORAGE_KEY, deviceId);
      return true;
    }
    try {
      await connection.selectAudioOutputDevice(deviceId);
      if (connection !== this.activeConnection()) return false;
      this.selectedAudioOutputIdState.set(deviceId);
      this.storage.setString('local', AUDIO_OUTPUT_STORAGE_KEY, deviceId);
      return true;
    } catch {
      return false;
    }
  }

  async enableAudio(): Promise<boolean> {
    const connection = this.activeConnection();
    if (!connection) return false;
    try {
      await connection.startAudio();
      if (connection !== this.activeConnection()) return false;
      this.soundBlockedState.set(false);
      this.disarmAutoAudioUnlock();
      return true;
    } catch {
      return false;
    }
  }

  private armAutoAudioUnlock(): void {
    if (!isPlatformBrowser(this.platformId) || this.removeAudioUnlockListeners) return;
    const unlock = (): void => {
      void this.enableAudio().then((ok) => {
        if (ok) this.disarmAutoAudioUnlock();
      });
    };
    const events: readonly (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'touchstart'];
    for (const type of events) {
      window.addEventListener(type, unlock, { capture: true, passive: true });
    }
    this.removeAudioUnlockListeners = () => {
      for (const type of events) {
        window.removeEventListener(type, unlock, true);
      }
      this.removeAudioUnlockListeners = null;
    };
  }

  private disarmAutoAudioUnlock(): void {
    this.removeAudioUnlockListeners?.();
    this.removeAudioUnlockListeners = null;
  }

  async disconnect(): Promise<void> {
    const gen = ++this.generation;
    const roomId = this.currentRoomId;
    this.currentRoomId = null;
    if (roomId) this.clearRoomMicPreference(roomId);
    await this.closeCurrent();
    if (gen === this.generation) this.statusState.set('idle');
  }

  clearRoomMicPreference(roomId: string): void {
    this.storage.remove('session', this.micStorageKey(roomId));
  }

  private micStorageKey(roomId: string): string {
    return `${MIC_MUTED_STORAGE_KEY}:${roomId}`;
  }

  private hasMicPreferenceFor(roomId: string): boolean {
    return this.storage.getString('session', this.micStorageKey(roomId)) !== null;
  }

  private wasMicMutedFor(roomId: string): boolean {
    return this.storage.getJson('session', this.micStorageKey(roomId), isBoolean, false);
  }

  private rememberMicMuted(roomId: string | null, muted: boolean): void {
    if (!roomId) return;
    this.storage.setJson('session', this.micStorageKey(roomId), muted);
  }

  private scheduleSelfMuteSync(roomId: string, muted: boolean): void {
    this.clearMuteSyncTimer();
    this.muteSyncTimer = setTimeout(() => {
      this.muteSyncTimer = null;
      void this.syncSelfMuteToBackend(roomId, muted);
    }, 300);
  }

  private syncSelfMuteToBackend(roomId: string, muted: boolean): void {
    this.voiceRoomApi?.updateSelfMute(roomId, muted).subscribe({
      error: () => {
        // Non-fatal: local LiveKit track state remains authoritative for the active session
      },
    });
  }

  private clearMuteSyncTimer(): void {
    if (this.muteSyncTimer) {
      clearTimeout(this.muteSyncTimer);
      this.muteSyncTimer = null;
    }
  }

  private async closeCurrent(): Promise<void> {
    this.clearMuteSyncTimer();
    this.disarmAutoAudioUnlock();
    const conn = this.activeConnection();
    this.activeConnection.set(null);
    this.micOnState.set(false);
    this.isMutedByHostState.set(false);
    this.micErrorState.set(null);
    this.soundBlockedState.set(false);
    this.deafenedState.set(false);
    this.speakingIdsState.set([]);
    this.mutedIdsState.set([]);
    this.connectedParticipantsState.set(new Map());
    this.agentParticipantsState.set(new Map());
    this.lostParticipantIdsState.set(new Set());
    this.canPublishState.set(false);
    this.connectionQualityState.set('unknown');
    this.lastNetworkModeChangeState.set(null);
    this.noiseIsolationModeState.set('webrtc-fallback');
    if (conn) {
      try {
        await conn.disconnect();
      } catch {
        // Ignore teardown errors
      }
    }
  }

  private createListener(gen: number): LiveKitListener {
    const guard =
      <Args extends unknown[]>(fn: (...args: Args) => void) =>
      (...args: Args): void => {
        if (gen === this.generation) fn(...args);
      };

    return {
      onActiveSpeakers: guard((ids) => this.speakingIdsState.set(ids)),
      onMicrophoneMuted: guard((identity, muted, isLocal) => {
        this.mutedIdsState.update((list): readonly string[] =>
          muted
            ? list.includes(identity)
              ? list
              : [...list, identity]
            : list.filter((id) => id !== identity),
        );
        if (isLocal) {
          this.micOnState.set(!muted && this.activeConnection() !== null);
          if (!this.isMutedByHost() && this.canPublish()) {
            this.rememberMicMuted(this.currentRoomId, muted);
          }
        }
      }),
      onCanPublishChanged: guard((canPublish) => {
        if (canPublish) {
          this.isMutedByHostState.set(false);
        }
        if (canPublish === this.canPublish()) return;
        this.canPublishState.set(canPublish);
        if (canPublish) {
          this.micOnState.set(false);
          this.rememberMicMuted(this.currentRoomId, true);
          void this.setMicrophone(false, true);
          if (this.currentRoomId) {
            this.scheduleSelfMuteSync(this.currentRoomId, true);
          }
          return;
        }
        void this.setMicrophone(canPublish, canPublish);
      }),
      onSoundBlocked: guard((blocked) => {
        this.soundBlockedState.set(blocked);
        if (blocked) {
          this.armAutoAudioUnlock();
        } else {
          this.disarmAutoAudioUnlock();
        }
      }),
      onLinkStatus: guard((status) => {
        const reconnected = status === 'connected' && this.status() === 'reconnecting';
        this.statusState.set(status);
        if (reconnected) {
          for (const h of [...this.eventHandlers]) h.onReconnected?.();
        }
      }),
      onConnectionQuality: guard((quality, tracks) => {
        this.connectionQualityState.set(quality);
        const nextMode: NetworkMode =
          quality === 'poor' || quality === 'lost' ? 'LOW_BANDWIDTH' : 'OPTIMAL';
        if (nextMode !== this.lastReportedNetworkMode) {
          this.lastReportedNetworkMode = nextMode;
          const change: NetworkModeChange = {
            mode: nextMode,
            primarySids: tracks.primarySids,
            secondarySids: tracks.secondarySids,
          };
          this.lastNetworkModeChangeState.set(change);
          for (const h of [...this.eventHandlers]) h.onNetworkModeChange?.(change);
        }
      }),
      onNoiseIsolationMode: guard((mode) => this.noiseIsolationModeState.set(mode)),
      onRoomEvent: guard((event) => {
        for (const h of [...this.eventHandlers]) h.onRoomEvent?.(event);
      }),
      onChatEvent: guard((event) => {
        for (const h of [...this.eventHandlers]) h.onChatEvent?.(event);
      }),
      onPlaybackInterrupted: guard(() => {
        for (const h of [...this.eventHandlers]) h.onPlaybackInterrupted?.();
      }),
      onTrackEnded: guard(() => {
        this.micOnState.set(false);
        for (const h of [...this.eventHandlers]) h.onTrackEnded?.();
      }),
      onTrackMuteChanged: guard((muted) => {
        if (muted && this.micOn()) {
          for (const h of [...this.eventHandlers]) h.onTrackMuteChanged?.(true);
        } else if (!muted) {
          for (const h of [...this.eventHandlers]) h.onTrackMuteChanged?.(false);
        }
      }),
      onMediaDeviceError: guard((message) => {
        this.micErrorState.set(message);
        for (const h of [...this.eventHandlers]) h.onMediaDeviceError?.(message);
      }),
      onDevicesChanged: guard(() => {
        this.refreshAudioInputDevices();
        for (const h of [...this.eventHandlers]) h.onDevicesChanged?.();
      }),
      onParticipantsSnapshot: guard((participants) => {
        const { humans, agents, lostIds } = buildConnectedParticipantMaps(participants, true);
        this.connectedParticipantsState.set(humans);
        this.agentParticipantsState.set(agents);
        this.lostParticipantIdsState.set(lostIds);
        const humanList = Array.from(humans.values());
        for (const h of [...this.eventHandlers]) h.onParticipantsSnapshot?.(humanList);
      }),
      onParticipantConnected: guard((participant) => {
        const identity = participant.identity.trim();
        if (!identity) return;
        const normalized =
          identity === participant.identity ? participant : { ...participant, identity };
        if (normalized.kind === 'agent') {
          this.agentParticipantsState.update((prev) => {
            const next = new Map(prev);
            next.set(identity, normalized);
            return next;
          });
          return;
        }
        if (!isHumanParticipantKind(normalized.kind)) return;
        this.connectedParticipantsState.update((prev) => {
          const next = new Map(prev);
          next.set(identity, normalized);
          return next;
        });
        this.lostParticipantIdsState.update((prev) => {
          if (normalized.connectionQuality === 'lost') {
            if (prev.has(identity)) return prev;
            return new Set(prev).add(identity);
          }
          if (!prev.has(identity)) return prev;
          const next = new Set(prev);
          next.delete(identity);
          return next;
        });
        for (const h of [...this.eventHandlers]) h.onParticipantConnected?.(normalized);
      }),
      onParticipantDisconnected: guard((rawIdentity) => {
        const identity = rawIdentity.trim();
        if (!identity) return;
        this.connectedParticipantsState.update((prev) => {
          if (!prev.has(identity)) return prev;
          const next = new Map(prev);
          next.delete(identity);
          return next;
        });
        this.agentParticipantsState.update((prev) => {
          if (!prev.has(identity)) return prev;
          const next = new Map(prev);
          next.delete(identity);
          return next;
        });
        this.lostParticipantIdsState.update((prev) => {
          if (!prev.has(identity)) return prev;
          const next = new Set(prev);
          next.delete(identity);
          return next;
        });
        this.speakingIdsState.update((list) =>
          list.includes(identity) ? list.filter((id) => id !== identity) : list,
        );
        this.mutedIdsState.update((list) =>
          list.includes(identity) ? list.filter((id) => id !== identity) : list,
        );
        for (const h of [...this.eventHandlers]) h.onParticipantDisconnected?.(identity);
      }),
      onParticipantUpdated: guard((participant) => {
        const identity = participant.identity.trim();
        if (!identity) return;
        const normalized =
          identity === participant.identity ? participant : { ...participant, identity };
        if (normalized.kind === 'agent') {
          this.agentParticipantsState.update((prev) => {
            const next = new Map(prev);
            next.set(identity, normalized);
            return next;
          });
          return;
        }
        if (!isHumanParticipantKind(normalized.kind)) return;
        this.connectedParticipantsState.update((prev) => {
          const next = new Map(prev);
          next.set(identity, normalized);
          return next;
        });
        if (normalized.connectionQuality !== undefined) {
          this.lostParticipantIdsState.update((prev) => {
            if (normalized.connectionQuality === 'lost') {
              if (prev.has(identity)) return prev;
              return new Set(prev).add(identity);
            }
            if (!prev.has(identity)) return prev;
            const next = new Set(prev);
            next.delete(identity);
            return next;
          });
        }
        for (const h of [...this.eventHandlers]) h.onParticipantUpdated?.(normalized);
      }),
      onParticipantConnectionQuality: guard((rawIdentity, quality) => {
        const identity = rawIdentity.trim();
        if (!identity) return;
        this.lostParticipantIdsState.update((prev) => {
          if (quality === 'lost') {
            if (prev.has(identity)) return prev;
            return new Set(prev).add(identity);
          }
          if (!prev.has(identity)) return prev;
          const next = new Set(prev);
          next.delete(identity);
          return next;
        });
        for (const h of [...this.eventHandlers])
          h.onParticipantConnectionQuality?.(identity, quality);
      }),
      onDisconnected: guard((terminalMessage?: string) => {
        this.activeConnection.set(null);
        this.micOnState.set(false);
        this.speakingIdsState.set([]);
        this.mutedIdsState.set([]);
        this.connectedParticipantsState.set(new Map());
        this.agentParticipantsState.set(new Map());
        this.lostParticipantIdsState.set(new Set());
        this.canPublishState.set(false);
        this.statusState.set('failed');
        if (terminalMessage) {
          for (const h of [...this.eventHandlers]) h.onRoomEnded?.(terminalMessage);
        } else {
          for (const h of [...this.eventHandlers]) h.onUnexpectedDisconnect?.();
        }
      }),
    };
  }
}
