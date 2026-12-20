import { BreakpointObserver } from '@angular/cdk/layout';
import {
  MAT_BOTTOM_SHEET_DATA,
  MatBottomSheet,
  MatBottomSheetRef,
} from '@angular/material/bottom-sheet';
import { Component, computed, inject, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import type {
  AudioDeviceOption,
  LiveKitConnectionStatus,
  NoiseIsolationMode,
} from '../../models/livekit.model';

export const COMPACT_ROOM_CONTROLS = '(max-width: 47.99rem)';
type AudioSettingsResult = 'micro-mic';

/**
 * Live view of the toolbar's audio inputs, handed to the dialog so toggles
 * and device lists keep updating while it is open (signals are read through
 * the getters, never snapshotted).
 */
export interface RoomAudioSettingsData {
  readonly audioStatus: () => LiveKitConnectionStatus;
  readonly deafened: () => boolean;
  readonly noiseIsolationEnabled: () => boolean;
  readonly noiseIsolationMode: () => NoiseIsolationMode;
  readonly audioInputDevices: () => readonly AudioDeviceOption[];
  readonly selectedAudioInputId: () => string | null;
  readonly audioOutputDevices: () => readonly AudioDeviceOption[];
  readonly selectedAudioOutputId: () => string | null;
  readonly canModerate: () => boolean;
  readonly microMicEnabled: () => boolean;
  readonly statusLabel: () => string;
  readonly noiseLabel: () => string;
  readonly onToggleNoiseIsolation: () => void;
  readonly onToggleDeafened: () => void;
  readonly onSelectAudioDevice: (deviceId: string) => void;
  readonly onSelectAudioOutputDevice: (deviceId: string) => void;
  readonly onRefreshAudioDevices: () => void;
  readonly onReconnectAudio: () => void;
}

@Component({
  selector: 'app-room-audio-settings-dialog',
  imports: [MatButtonModule, MatDialogModule, MatIconModule],
  styleUrl: './room-audio-settings-menu.scss',
  host: { '[class.is-audio-sheet]': 'isSheet' },
  template: `
    <div class="audio-settings-head">
      <h2 mat-dialog-title id="audioSettingsTitle">Audio settings</h2>
      <button matIconButton type="button" aria-label="Close audio settings" (click)="close()">
        <mat-icon aria-hidden="true">close</mat-icon>
      </button>
    </div>

    <mat-dialog-content>
      <p class="audio-settings-status" role="status">{{ data.statusLabel() }}</p>

      <section aria-labelledby="audioSettingsAudioH">
        <h3 id="audioSettingsAudioH" class="audio-settings-section">Audio</h3>
        <button
          type="button"
          class="audio-settings-row"
          role="switch"
          [attr.aria-checked]="data.noiseIsolationEnabled()"
          [disabled]="data.noiseIsolationMode() === 'unsupported'"
          (click)="data.onToggleNoiseIsolation()"
        >
          <mat-icon aria-hidden="true">{{
            data.noiseIsolationEnabled() ? 'noise_aware' : 'noise_control_off'
          }}</mat-icon>
          <span class="audio-settings-row-copy">
            <span>Noise filter</span>
            <span class="audio-settings-row-sub">{{ data.noiseLabel() }}</span>
          </span>
          <span class="audio-settings-switch" aria-hidden="true"></span>
        </button>

        <button
          type="button"
          class="audio-settings-row"
          id="toggleDeafenMenuItem"
          role="switch"
          [attr.aria-checked]="data.deafened()"
          (click)="data.onToggleDeafened()"
        >
          <mat-icon aria-hidden="true">{{ data.deafened() ? 'volume_off' : 'volume_up' }}</mat-icon>
          <span class="audio-settings-row-copy">
            <span>Mute room audio</span>
            <span class="audio-settings-row-sub">
              {{ data.deafened() ? 'You cannot hear the room' : 'You can hear the room' }}
            </span>
          </span>
          <span class="audio-settings-switch" aria-hidden="true"></span>
        </button>

        @if (data.audioStatus() === 'failed') {
          <button type="button" class="audio-settings-row" (click)="data.onReconnectAudio()">
            <mat-icon aria-hidden="true">refresh</mat-icon>
            <span class="audio-settings-row-copy"><span>Reconnect audio</span></span>
          </button>
        }
      </section>

      <section aria-labelledby="audioSettingsMicH">
        <h3 id="audioSettingsMicH" class="audio-settings-section">Microphone</h3>
        @if (data.audioInputDevices().length > 0) {
          <fieldset class="audio-settings-group">
            <legend class="sr-only">Microphone</legend>
            @for (device of data.audioInputDevices(); track device.deviceId) {
              <label class="audio-settings-row audio-device-option">
                <input
                  type="radio"
                  name="roomAudioInputDevice"
                  [value]="device.deviceId"
                  [checked]="device.deviceId === data.selectedAudioInputId()"
                  (change)="data.onSelectAudioDevice(device.deviceId)"
                />
                <bdi>{{ device.label }}</bdi>
              </label>
            }
          </fieldset>
        } @else {
          <p class="audio-settings-unavailable">
            {{
              micCapability()
                ? 'No microphones found. Check your browser microphone permission, then refresh.'
                : 'Microphone selection is not available in this browser.'
            }}
          </p>
        }
      </section>

      <section aria-labelledby="audioSettingsSpeakerH">
        <h3 id="audioSettingsSpeakerH" class="audio-settings-section">Speaker</h3>
        @if (data.audioOutputDevices().length > 0) {
          <fieldset class="audio-settings-group">
            <legend class="sr-only">Speaker</legend>
            @for (device of data.audioOutputDevices(); track device.deviceId) {
              <label class="audio-settings-row audio-device-option">
                <input
                  type="radio"
                  name="roomAudioOutputDevice"
                  [value]="device.deviceId"
                  [checked]="device.deviceId === data.selectedAudioOutputId()"
                  (change)="data.onSelectAudioOutputDevice(device.deviceId)"
                />
                <bdi>{{ device.label }}</bdi>
              </label>
            }
          </fieldset>
        } @else {
          <p class="audio-settings-unavailable">
            {{
              speakerCapability()
                ? 'No speakers found. Connect an output device, then refresh.'
                : 'Speaker selection is not available in this browser — audio plays through your default output.'
            }}
          </p>
        }
        <button
          matButton="text"
          type="button"
          class="audio-settings-refresh"
          (click)="data.onRefreshAudioDevices()"
        >
          <mat-icon aria-hidden="true">refresh</mat-icon>
          Refresh devices
        </button>
      </section>

      @if (data.canModerate()) {
        <section aria-labelledby="audioSettingsRoomH" class="audio-settings-room">
          <h3 id="audioSettingsRoomH" class="audio-settings-section">Room controls</h3>
          <button
            type="button"
            class="audio-settings-row"
            id="openMicroMicSettingsMenuItem"
            (click)="close('micro-mic')"
          >
            <mat-icon aria-hidden="true">timer</mat-icon>
            <span class="audio-settings-row-copy">
              <span>30-second mic</span>
              <span class="audio-settings-row-sub">
                {{ data.microMicEnabled() ? 'On' : 'Off' }}
              </span>
            </span>
          </button>
          <p class="audio-settings-note" role="note">
            <mat-icon aria-hidden="true">hearing</mat-icon>
            <span>Echo? Mute the highlighted speaker.</span>
          </p>
        </section>
      }
    </mat-dialog-content>
  `,
})
export class RoomAudioSettingsDialog {
  private readonly sheetRef = inject<
    MatBottomSheetRef<RoomAudioSettingsDialog, AudioSettingsResult>
  >(MatBottomSheetRef, { optional: true });
  private readonly dialogRef = inject<MatDialogRef<RoomAudioSettingsDialog, AudioSettingsResult>>(
    MatDialogRef,
    { optional: true },
  );
  protected readonly isSheet = this.sheetRef !== null;
  protected readonly data = this.isSheet
    ? inject<RoomAudioSettingsData>(MAT_BOTTOM_SHEET_DATA)
    : inject<RoomAudioSettingsData>(MAT_DIALOG_DATA);

  /** LiveKit device switching needs enumerateDevices + getUserMedia. */
  protected readonly micCapability = computed(
    () =>
      typeof navigator !== 'undefined' &&
      typeof navigator.mediaDevices?.enumerateDevices === 'function' &&
      typeof navigator.mediaDevices?.getUserMedia === 'function',
  );

  /**
   * Output routing needs setSinkId (LiveKit uses it under the hood);
   * Safari/iOS do not expose it, so the section explains instead of hiding.
   */
  protected readonly speakerCapability = computed(
    () => typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype,
  );

  protected close(result?: AudioSettingsResult): void {
    if (this.sheetRef) this.sheetRef.dismiss(result);
    else this.dialogRef?.close(result);
  }
}

/**
 * Toolbar trigger for audio settings. Opens a dialog on desktop and a
 * bottom sheet on compact screens (same sheet pattern as the invite dialog).
 */
@Component({
  selector: 'app-room-audio-settings-menu',
  imports: [MatButtonModule, MatIconModule, MatTooltipModule],
  styleUrl: './room-audio-settings-menu.scss',
  template: `
    @if (showTrigger()) {
      <button
        matIconButton
        class="room-header-icon-btn"
        id="audioSettingsBtn"
        type="button"
        aria-haspopup="dialog"
        [attr.aria-label]="audioStatusLabel() + '. Audio settings'"
        [matTooltip]="audioStatusLabel()"
        (click)="openAudioSettings()"
      >
        <mat-icon aria-hidden="true">
          {{
            audioStatus() === 'failed'
              ? 'signal_wifi_off'
              : noiseIsolationMode() === 'krisp-active'
                ? 'noise_aware'
                : 'graphic_eq'
          }}
        </mat-icon>
      </button>
    }
  `,
})
export class RoomAudioSettingsMenu {
  private readonly dialog = inject(MatDialog);
  private readonly bottomSheet = inject(MatBottomSheet);
  private readonly breakpoints = inject(BreakpointObserver);

  readonly showTrigger = input(true);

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
    if (this.audioStatus() === 'failed') {
      return 'Audio off';
    }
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

  openAudioSettings(restoreTarget?: string): void {
    this.refreshAudioDevices.emit();
    const data: RoomAudioSettingsData = {
      audioStatus: () => this.audioStatus(),
      deafened: () => this.deafened(),
      noiseIsolationEnabled: () => this.noiseIsolationEnabled(),
      noiseIsolationMode: () => this.noiseIsolationMode(),
      audioInputDevices: () => this.audioInputDevices(),
      selectedAudioInputId: () => this.selectedAudioInputId(),
      audioOutputDevices: () => this.audioOutputDevices(),
      selectedAudioOutputId: () => this.selectedAudioOutputId(),
      canModerate: () => this.canModerate(),
      microMicEnabled: () => this.microMicEnabled(),
      statusLabel: () => this.audioStatusLabel(),
      noiseLabel: () => this.noiseIsolationLabel(),
      onToggleNoiseIsolation: () => this.toggleNoiseIsolation.emit(),
      onToggleDeafened: () => this.toggleDeafened.emit(),
      onSelectAudioDevice: (deviceId) => this.selectAudioDevice.emit(deviceId),
      onSelectAudioOutputDevice: (deviceId) => this.selectAudioOutputDevice.emit(deviceId),
      onRefreshAudioDevices: () => this.refreshAudioDevices.emit(),
      onReconnectAudio: () => this.reconnectAudio.emit(),
    };
    const closed = this.breakpoints.isMatched(COMPACT_ROOM_CONTROLS)
      ? this.bottomSheet
          .open<RoomAudioSettingsDialog, RoomAudioSettingsData, AudioSettingsResult>(
            RoomAudioSettingsDialog,
            {
              data,
              ariaLabel: 'Audio settings',
              autoFocus: 'dialog',
              panelClass: 'sada-room-audio-settings-sheet',
              restoreFocus: restoreTarget ?? true,
            },
          )
          .afterDismissed()
      : this.dialog
          .open<RoomAudioSettingsDialog, RoomAudioSettingsData, AudioSettingsResult>(
            RoomAudioSettingsDialog,
            {
              data,
              autoFocus: 'dialog',
              ariaLabelledBy: 'audioSettingsTitle',
              width: 'min(26rem, 92vw)',
              maxWidth: '92vw',
              maxHeight: '84dvh',
            },
          )
          .afterClosed();
    // Let the current modal finish closing before opening the moderator's studio.
    closed.subscribe((result) => {
      if (result === 'micro-mic') this.openMicroMicSettings.emit();
    });
  }
}
