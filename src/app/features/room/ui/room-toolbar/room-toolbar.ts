import { NgTemplateOutlet } from '@angular/common';
import { BreakpointObserver } from '@angular/cdk/layout';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { Component, computed, inject, input, output } from '@angular/core';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import type { ToolbarPendingRequest } from '../../models/live-room.model';
import type {
  AudioDeviceOption,
  AudioQualityLevel,
  AudioSessionState,
  LiveKitConnectionStatus,
  NoiseIsolationMode,
} from '../../models/livekit.model';
import { SectionHeader } from '../../../../shared/ui/section-header/section-header';
import {
  COMPACT_ROOM_CONTROLS,
  RoomAudioSettingsMenu,
} from '../room-audio-settings-menu/room-audio-settings-menu';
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
    AppButton,
    NgTemplateOutlet,
    MatButtonModule,
    MatDividerModule,
    MatIconModule,
    MatMenuModule,
    MatTooltipModule,
    SectionHeader,
    RoomAudioSettingsMenu,
    RoomHandsQueueMenu,
  ],
  templateUrl: './room-toolbar.html',
  styleUrl: './room-toolbar.scss',
})
export class RoomToolbar {
  private readonly breakpoints = inject(BreakpointObserver);
  protected readonly compactHeader = toSignal(
    this.breakpoints.observe(COMPACT_ROOM_CONTROLS).pipe(map((state) => state.matches)),
    { initialValue: this.breakpoints.isMatched(COMPACT_ROOM_CONTROLS) },
  );
  protected readonly exitInMore = toSignal(
    this.breakpoints.observe('(width < 24rem)').pipe(map((state) => state.matches)),
    { initialValue: this.breakpoints.isMatched('(width < 24rem)') },
  );
  protected readonly offerLeaveStage = computed(() => !this.isHost() && this.canLeaveStage());
  protected readonly showExit = computed(() => this.offerLeaveStage() || this.canLeaveQuietly());
  protected readonly showHandsQueue = computed(
    () => this.canModerate() && this.pendingRequests().length > 0,
  );

  readonly roomTitle = input('Live room');
  readonly practiseLang = input('English');
  readonly peopleCount = input(1);
  readonly handCount = input(0);

  readonly isHost = input(false);
  readonly canModerate = input(false);
  readonly canLeaveStage = input(false);
  readonly canLeaveQuietly = input(false);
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
  readonly microMicEnabled = input(false);
  readonly ownRoleLabel = input<string | null>(null);

  readonly backToRooms = output<void>();
  readonly invitePeople = output<void>();
  readonly openEditRoom = output<void>();
  readonly openEndRoom = output<void>();
  readonly leaveStage = output<void>();
  readonly leaveQuietly = output<void>();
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
  readonly openMicroMicSettings = output<void>();

  readonly audioPill = computed<RoomAudioPillConfig | null>(() => {
    const session = this.audioSessionState();
    const status = this.audioStatus();

    // Failure outranks deafened: reconnecting is the action that matters,
    // and undeafening a dead connection would silently do nothing.
    if (session.status === 'failed' || status === 'failed') {
      return {
        tone: 'error',
        icon: 'error_outline',
        label: 'Audio off',
        tooltip: 'Audio disconnected — tap to reconnect',
        action: 'reconnect',
      };
    }

    if (this.deafened()) {
      return {
        tone: 'warn',
        icon: 'volume_off',
        label: 'Deafened',
        tooltip: 'Room audio muted — tap to unmute',
        action: 'undeafen',
      };
    }

    if (session.status === 'connecting' || status === 'connecting') {
      return {
        tone: 'info',
        icon: 'sync',
        label: 'Connecting…',
        tooltip: 'Connecting audio…',
        action: 'none',
        spinning: true,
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

  readonly audioAnnouncement = computed(() => {
    const session = this.audioSessionState();
    const status = this.audioStatus();
    if (status === 'failed' || session.status === 'failed') return 'Audio connection lost';
    if (session.status === 'interrupted' || session.status === 'blocked') return 'Audio paused';
    if (status === 'reconnecting' || session.status === 'reconnecting') return 'Reconnecting audio';
    if (status === 'connecting' || session.status === 'connecting') return 'Connecting audio';
    if (status === 'connected' || session.status === 'live') return 'Audio connected';
    return '';
  });

  /** Label-in-name: the accessible name starts with the visible label. */
  pillAriaLabel(pill: RoomAudioPillConfig): string {
    return `${pill.label}. ${pill.tooltip}`;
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
