import { Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import type { LiveKitConnectionStatus } from '../../../features/room/models/livekit.model';

@Component({
  selector: 'app-inroom-banner',
  imports: [MatButtonModule, MatIconModule, MatTooltipModule],
  templateUrl: './inroom-banner.html',
  styleUrl: './inroom-banner.scss',
})
export class InRoomBanner {
  readonly visible = input.required<boolean>();
  readonly roomTitle = input.required<string>();
  readonly micOn = input(false);
  readonly canPublish = input(false);
  readonly mutedByHost = input(false);
  readonly audioStatus = input<LiveKitConnectionStatus>('idle');

  readonly backToRoom = output<void>();
  readonly toggleMic = output<void>();
  readonly leaveRoom = output<void>();

  readonly showMicControl = computed(() => this.canPublish() || this.mutedByHost());
  readonly micDisabled = computed(
    () => this.mutedByHost() || this.audioStatus() !== 'connected',
  );
  readonly micLabel = computed(() => {
    if (this.mutedByHost()) return 'Muted by host';
    if (this.audioStatus() !== 'connected') return 'Microphone unavailable while connecting';
    return this.micOn() ? 'Mute microphone' : 'Unmute microphone';
  });
}
