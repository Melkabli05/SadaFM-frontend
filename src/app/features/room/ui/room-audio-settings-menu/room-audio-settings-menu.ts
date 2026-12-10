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
  styleUrl: './room-audio-settings-menu.scss',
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

      <button mat-menu-item type="button" id="toggleDeafenMenuItem" (click)="toggleDeafened.emit()">
        <mat-icon>{{ deafened() ? 'volume_off' : 'volume_up' }}</mat-icon>
        <span>{{ deafened() ? 'Unmute room audio' : 'Mute room audio' }}</span>
      </button>

      @if (canModerate()) {
        <div class="mod-menu-section-label">Speaking</div>
        <button
          mat-menu-item
          type="button"
          id="openMicroMicSettingsMenuItem"
          (click)="openMicroMicSettings.emit()"
        >
          <mat-icon>timer</mat-icon>
          <span>30-second mic · {{ microMicEnabled() ? 'On' : 'Off' }}</span>
        </button>
      }

      @if (audioStatus() === 'failed') {
        <button mat-menu-item type="button" (click)="reconnectAudio.emit()">
          <mat-icon>refresh</mat-icon>
          <span>Reconnect audio</span>
        </button>
      }

      @if (audioInputDevices().length > 0) {
        <div class="mod-menu-section-label">Mic</div>
        @for (device of audioInputDevices(); track device.deviceId) {
          <button
            mat-menu-item
            type="button"
            role="menuitemradio"
            class="audio-device-option"
            [attr.aria-checked]="device.deviceId === selectedAudioInputId()"
            (click)="selectAudioDevice.emit(device.deviceId)"
          >
            <mat-icon>
              {{
                device.deviceId === selectedAudioInputId()
                  ? 'radio_button_checked'
                  : 'radio_button_unchecked'
              }}
            </mat-icon>
            <bdi>{{ device.label }}</bdi>
          </button>
        }
      }

      @if (audioOutputDevices().length > 0) {
        <div class="mod-menu-section-label">Speaker</div>
        @for (device of audioOutputDevices(); track device.deviceId) {
          <button
            mat-menu-item
            type="button"
            role="menuitemradio"
            class="audio-device-option"
            [attr.aria-checked]="device.deviceId === selectedAudioOutputId()"
            (click)="selectAudioOutputDevice.emit(device.deviceId)"
          >
            <mat-icon>
              {{
                device.deviceId === selectedAudioOutputId()
                  ? 'radio_button_checked'
                  : 'radio_button_unchecked'
              }}
            </mat-icon>
            <bdi>{{ device.label }}</bdi>
          </button>
        }
      }

      @if (canModerate()) {
        <div class="mod-menu-stage-full mod-menu-echo-tip" role="note">
          <mat-icon aria-hidden="true">hearing</mat-icon>
          <span>Echo? Mute the highlighted speaker.</span>
        </div>
      }
    </mat-menu>
  `,
})
export class RoomAudioSettingsMenu {
  readonly audioStatus = input<LiveKitConnectionStatus>('idle');
  readonly deafened = input(false);
  readonly noiseIsolationEnabled = input(true);
  readonly noiseIsolationMode = input<NoiseIsolationMode>('webrtc-fallback');
  readonly audioInputDevices = input<readonly AudioDeviceOption[]>([]);
  readonly selectedAudioInputId = input<string | null>(null);
  readonly audioOutputDevices = input<readonly AudioDeviceOption[]>([]);
  readonly selectedAudioOutputId = input<string | null>(null);
  readonly canModerate = input(false);
  readonly microMicEnabled = input(false);

  readonly toggleNoiseIsolation = output<void>();
  readonly toggleDeafened = output<void>();
  readonly selectAudioDevice = output<string>();
  readonly selectAudioOutputDevice = output<string>();
  readonly refreshAudioDevices = output<void>();
  readonly reconnectAudio = output<void>();
  readonly openMicroMicSettings = output<void>();

  readonly audioStatusLabel = computed(() => {
    if (this.deafened()) {
      return 'Room audio muted';
    }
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
