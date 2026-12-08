import { Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { NativeActionMenuTrigger } from '../../../../core/native/native-action-menu-trigger';
import type { NativeActionMenuGroup } from '../../../../core/native/native-action-menu';
import type { ToolbarPendingRequest } from '../../models/live-room.model';
import type {
  AudioDeviceOption,
  AudioQualityLevel,
  AudioSessionState,
  LiveKitConnectionStatus,
  NoiseIsolationMode,
} from '../../models/livekit.model';
import { RoomAudioSettingsMenu } from '../room-audio-settings-menu/room-audio-settings-menu';
import { RoomHandsQueueMenu } from '../room-hands-queue-menu/room-hands-queue-menu';

export interface RoomAudioPillConfig {
  readonly tone: 'warn' | 'error' | 'info';
  readonly icon: string;
  readonly label: string;
  readonly tooltip: string;
  readonly action: 'resume' | 'reconnect' | 'undeafen' | 'none';
  readonly spinning?: boolean;
}

@Component({
  selector: 'app-room-toolbar',
  imports: [
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatTooltipModule,
    NativeActionMenuTrigger,
    RoomAudioSettingsMenu,
    RoomHandsQueueMenu,
  ],
  templateUrl: './room-toolbar.html',
  styleUrl: './room-toolbar.scss',
})
export class RoomToolbar {
  readonly roomTitle = input('Live room');
  readonly roomTopic = input('');
  readonly practiseLang = input('English');
  readonly hostName = input('Host');
  readonly peopleCount = input(1);
  readonly handCount = input(0);

  readonly isHost = input(false);
  readonly canModerate = input(false);
  readonly isStageFull = input(false);
  readonly pendingRequests = input<readonly ToolbarPendingRequest[]>([]);

  readonly audioStatus = input<LiveKitConnectionStatus>('idle');
  readonly audioSessionState = input<AudioSessionState>({ status: 'idle' });
  readonly audioQuality = input<AudioQualityLevel>('unknown');
  readonly deafened = input(false);
  readonly noiseIsolationEnabled = input(true);
  readonly noiseIsolationMode = input<NoiseIsolationMode>('webrtc-fallback');
  readonly audioInputDevices = input<readonly AudioDeviceOption[]>([]);
  readonly selectedAudioInputId = input<string | null>(null);
  readonly audioOutputDevices = input<readonly AudioDeviceOption[]>([]);
  readonly selectedAudioOutputId = input<string | null>(null);
  readonly canUseMiniPlayer = input(false);
  readonly miniPlayerOpen = input(false);
  readonly recapCount = input(0);

  readonly backToRooms = output<void>();
  readonly copyRoomLink = output<void>();
  readonly shareRoomLink = output<void>();
  readonly findPeople = output<void>();
  readonly openEditRoom = output<void>();
  readonly openEndRoom = output<void>();
  readonly openRecap = output<void>();
  readonly openStandings = output<void>();
  readonly approveRequest = output<string>();
  readonly dismissRequest = output<string>();
  readonly viewRequestProfile = output<string>();
  readonly toggleNoiseIsolation = output<void>();
  readonly toggleDeafened = output<void>();
  readonly selectAudioDevice = output<string>();
  readonly selectAudioOutputDevice = output<string>();
  readonly refreshAudioDevices = output<void>();
  readonly reconnectAudio = output<void>();
  readonly resumeAudio = output<void>();
  readonly toggleMiniPlayer = output<void>();

  readonly audioPill = computed<RoomAudioPillConfig | null>(() => {
    if (this.deafened()) {
      return {
        tone: 'warn',
        icon: 'volume_off',
        label: 'Deafened',
        tooltip: 'Room audio muted — tap to unmute',
        action: 'undeafen',
      };
    }

    const session = this.audioSessionState();
    const status = this.audioStatus();

    if (session.status === 'failed' || status === 'failed') {
      return {
        tone: 'error',
        icon: 'error_outline',
        label: 'Audio off',
        tooltip: 'Audio disconnected — tap to reconnect',
        action: 'reconnect',
      };
    }

    if (session.status === 'blocked') {
      return {
        tone: 'warn',
        icon: session.reason === 'mic-permission' ? 'mic_off' : 'volume_off',
        label: session.reason === 'mic-permission' ? 'Mic paused' : 'Tap to hear',
        tooltip: 'Audio paused — tap to resume',
        action: 'resume',
      };
    }

    if (session.status === 'interrupted') {
      return {
        tone: 'warn',
        icon: session.reason === 'network' ? 'wifi_off' : 'pause_circle',
        label: session.reason === 'network' ? 'Offline' : 'Paused',
        tooltip: 'Audio interrupted — tap to resume',
        action: 'resume',
      };
    }

    if (session.status === 'reconnecting' || status === 'reconnecting') {
      return {
        tone: 'info',
        icon: 'sync',
        label: 'Reconnecting…',
        tooltip: 'Reconnecting audio…',
        action: 'none',
        spinning: true,
      };
    }

    const quality = this.audioQuality();
    if (status === 'connected' && (quality === 'poor' || quality === 'lost')) {
      return {
        tone: 'warn',
        icon: 'signal_cellular_alt_1_bar',
        label: 'Poor connection',
        tooltip: 'Weak network connection',
        action: 'none',
      };
    }

    return null;
  });

  readonly nativeShareMenuGroups: readonly NativeActionMenuGroup[] = [
    {
      items: [
        { id: 'copy-room-link', label: 'Copy room link', icon: 'link' },
        { id: 'share-room', label: 'Share room', icon: 'share' },
        { id: 'find-people', label: 'Find people', icon: 'group' },
      ],
    },
  ];

  readonly nativeMoreMenuGroups = computed<readonly NativeActionMenuGroup[]>(() => [
    {
      items: [
        { id: 'share-room', label: 'Share room', icon: 'share' },
        { id: 'copy-room-link', label: 'Copy room link', icon: 'link' },
        {
          id: 'open-recap',
          label: `Session notes${this.recapCount() > 0 ? ` (${this.recapCount()})` : ''}`,
          icon: 'menu_book',
        },
        { id: 'open-standings', label: 'Standings', icon: 'leaderboard' },
        { id: 'find-people', label: 'Find people', icon: 'group' },
        ...(this.isHost()
          ? [
              { id: 'edit-room', label: 'Edit room', icon: 'tune' },
              {
                id: 'end-room',
                label: 'End room for everyone',
                icon: 'power_settings_new',
                destructive: true,
              },
            ]
          : []),
      ],
    },
  ]);

  onNativeMenuSelect(id: string): void {
    switch (id) {
      case 'copy-room-link':
        this.copyRoomLink.emit();
        break;
      case 'share-room':
        this.shareRoomLink.emit();
        break;
      case 'find-people':
        this.findPeople.emit();
        break;
      case 'open-recap':
        this.openRecap.emit();
        break;
      case 'open-standings':
        this.openStandings.emit();
        break;
      case 'edit-room':
        if (this.isHost()) this.openEditRoom.emit();
        break;
      case 'end-room':
        if (this.isHost()) this.openEndRoom.emit();
        break;
    }
  }

  onAudioPillClick(action: RoomAudioPillConfig['action']): void {
    switch (action) {
      case 'undeafen':
        this.toggleDeafened.emit();
        return;
      case 'resume':
        this.resumeAudio.emit();
        return;
      case 'reconnect':
        this.reconnectAudio.emit();
        return;
      default:
        return;
    }
  }
}
