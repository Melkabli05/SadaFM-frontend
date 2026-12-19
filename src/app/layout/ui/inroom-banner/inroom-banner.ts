import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import type { LiveKitConnectionStatus } from '../../../features/room/models/livekit.model';
import { StatusCue, type StatusCueTone } from '../../../shared/ui/status-cue/status-cue';
import { UserAvatar } from '../../../shared/ui/user-avatar/user-avatar';

@Component({
  selector: 'app-inroom-banner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, MatTooltipModule, StatusCue, UserAvatar],
  templateUrl: './inroom-banner.html',
  styleUrl: './inroom-banner.scss',
})
export class InRoomBanner {
  readonly visible = input.required<boolean>();
  readonly compact = input(false);
  readonly roomTitle = input.required<string>();
  readonly hostUserId = input<string | null>(null);
  readonly hostName = input('Host');
  readonly hostAvatarUrl = input<string | null>(null);
  readonly micOn = input(false);
  readonly canPublish = input(false);
  readonly mutedByHost = input(false);
  readonly audioStatus = input<LiveKitConnectionStatus>('idle');

  readonly backToRoom = output<void>();
  readonly openHostProfile = output<void>();
  readonly toggleMic = output<void>();
  readonly leaveRoom = output<void>();

  readonly showMicControl = computed(() => this.canPublish() || this.mutedByHost());
  readonly hostInitial = computed(() => this.hostName().trim().charAt(0).toUpperCase() || 'H');
  readonly micDisabled = computed(() => this.mutedByHost() || this.audioStatus() !== 'connected');
  readonly connectionTone = computed<StatusCueTone>(() => {
    switch (this.audioStatus()) {
      case 'connected':
        return 'primary';
      case 'connecting':
      case 'reconnecting':
        return 'pending';
      case 'failed':
        return 'negative';
      default:
        return 'neutral';
    }
  });
  readonly connectionIcon = computed(() => {
    const status = this.audioStatus();
    if (status === 'connected') return 'sensors';
    return status === 'idle' || status === 'failed' ? 'wifi_off' : null;
  });
  readonly micLabel = computed(() => {
    if (this.mutedByHost()) return 'Muted by host';
    if (this.audioStatus() !== 'connected') return 'Connecting mic…';
    return this.micOn() ? 'Mute mic' : 'Unmute mic';
  });
  readonly connectionSummary = computed(() => {
    switch (this.audioStatus()) {
      case 'connected':
        if (this.mutedByHost()) return 'Connected · Mic muted by host';
        return this.canPublish()
          ? `Connected · Mic ${this.micOn() ? 'on' : 'off'}`
          : 'Connected · Listening';
      case 'connecting':
        return 'Connecting…';
      case 'reconnecting':
        return 'Reconnecting…';
      case 'failed':
        return 'Audio connection lost';
      default:
        return 'Audio not connected';
    }
  });
}
