import { Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import type {
  AudioDeviceOption,
  LiveKitConnectionStatus,
  NoiseIsolationMode,
} from '../../models/livekit.model';

@Component({
  selector: 'app-room-audio-settings-menu',
  imports: [MatButtonModule, MatIconModule, MatMenuModule, MatTooltipModule],
  styles: ':host { display: contents; }',
  template: `
    <button
      matIconButton
      class="room-header-icon-btn"
      id="audioSettingsBtn"
      type="button"
      [attr.aria-label]="audioStatusLabel() + '. Audio settings'"
      [matTooltip]="audioStatusLabel()"
      [matMenuTriggerFor]="audioMenu"
      (click)="refreshAudioDevices.emit()"
    >
      <mat-icon>
        {{
          audioStatus() === 'failed'
            ? 'signal_wifi_off'
            : noiseIsolationMode() === 'krisp-active'
              ? 'noise_aware'
              : 'graphic_eq'
        }}
      </mat-icon>
    </button>
    <mat-menu #audioMenu="matMenu" class="SadaFM-menu" xPosition="before">
      <div class="mod-menu-section-label">{{ audioStatusLabel() }}</div>
      <button mat-menu-item type="button" (click)="toggleNoiseIsolation.emit()">
        <mat-icon>{{ noiseIsolationEnabled() ? 'noise_aware' : 'noise_control_off' }}</mat-icon>
        <span>{{ noiseIsolationLabel() }}</span>
      </button>

      @if (audioStatus() === 'failed') {
        <button mat-menu-item type="button" (click)="reconnectAudio.emit()">
          <mat-icon>refresh</mat-icon>
          <span>Reconnect audio</span>
        </button>
      }

      @if (audioInputDevices().length > 0) {
        <div class="mod-menu-section-label">Mic</div>
        @for (device of audioInputDevices(); track device.deviceId) {
          <button mat-menu-item type="button" (click)="selectAudioDevice.emit(device.deviceId)">
            <mat-icon>
              {{
                device.deviceId === selectedAudioInputId()
                  ? 'radio_button_checked'
                  : 'radio_button_unchecked'
              }}
            </mat-icon>
            <span>{{ device.label }}</span>
          </button>
        }
      }

      @if (canModerate()) {
        <div class="mod-menu-stage-full mod-menu-echo-tip" role="note">
          <mat-icon aria-hidden="true">hearing</mat-icon>
          <span>Hear an echo? Mute whoever's ring lights up when only you talk.</span>
        </div>
      }
    </mat-menu>
  `,
})
export class RoomAudioSettingsMenu {
  readonly audioStatus = input<LiveKitConnectionStatus>('idle');
  readonly noiseIsolationEnabled = input(true);
  readonly noiseIsolationMode = input<NoiseIsolationMode>('webrtc-fallback');
  readonly audioInputDevices = input<readonly AudioDeviceOption[]>([]);
  readonly selectedAudioInputId = input<string | null>(null);
  readonly canModerate = input(false);

  readonly toggleNoiseIsolation = output<void>();
  readonly selectAudioDevice = output<string>();
  readonly refreshAudioDevices = output<void>();
  readonly reconnectAudio = output<void>();

  readonly audioStatusLabel = computed(() => {
    switch (this.audioStatus()) {
      case 'connected':
        return 'Audio on';
      case 'connecting':
        return 'Connecting…';
      case 'reconnecting':
        return 'Reconnecting…';
      case 'failed':
        return 'Audio off';
      default:
        return 'Audio ready';
    }
  });

  readonly noiseIsolationLabel = computed(() => {
    switch (this.noiseIsolationMode()) {
      case 'krisp-active':
        return 'Noise filter: On';
      case 'krisp-bypassed':
        return 'Noise filter: Off';
      case 'webrtc-fallback':
        return 'Noise filter: Standard';
      default:
        return 'Noise filter unavailable';
    }
  });
}
