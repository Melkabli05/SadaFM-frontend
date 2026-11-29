import { Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import {
  AUDIO_RECOVERY_CONFIG,
  type AudioSessionState,
} from '../../../features/room/models/livekit.model';

@Component({
  selector: 'app-audio-recovery-banner',
  imports: [MatButtonModule, MatIconModule],
  templateUrl: './audio-recovery-banner.html',
  styleUrl: './audio-recovery-banner.scss',
})
export class AudioRecoveryBanner {
  readonly inRoom = input.required<boolean>();
  readonly audioState = input.required<AudioSessionState>();
  readonly showIosNotice = input(false);
  readonly iosNoticeText = input('');

  readonly resumeAudio = output<void>();
  readonly dismissIosNotice = output<void>();

  readonly statusConfig = computed<{
    readonly tone: 'warn' | 'error' | 'info';
    readonly icon: string;
    readonly message: string;
    readonly actionLabel: string | null;
    readonly spinning: boolean;
  } | null>(() => {
    if (!this.inRoom()) return null;
    const state = this.audioState();
    switch (state.status) {
      case 'blocked':
        return {
          tone: 'warn',
          icon: state.reason === 'mic-permission' ? 'mic_off' : 'volume_off',
          message:
            state.reason === 'mic-permission'
              ? 'Microphone access was paused. Tap Resume audio to reconnect your mic.'
              : 'Tap Resume audio to hear people in this room.',
          actionLabel: 'Resume audio',
          spinning: false,
        };
      case 'interrupted':
        return {
          tone: 'warn',
          icon:
            state.reason === 'network'
              ? 'wifi_off'
              : state.reason === 'device'
                ? 'headset_off'
                : 'pause_circle',
          message:
            state.reason === 'network'
              ? 'Network connection lost. Waiting to reconnect.'
              : state.reason === 'device'
                ? 'Audio device changed. Tap Resume audio if sound paused.'
                : 'Audio was paused while away from Jtalk. Tap Resume audio to continue.',
          actionLabel: state.reason === 'network' ? 'Reconnect' : 'Resume audio',
          spinning: false,
        };
      case 'reconnecting':
        return {
          tone: 'info',
          icon: 'sync',
          message: `Reconnecting voice audio (attempt ${state.attempt} of ${AUDIO_RECOVERY_CONFIG.maxAttempts})…`,
          actionLabel: null,
          spinning: true,
        };
      case 'failed':
        return {
          tone: 'error',
          icon: 'error_outline',
          message: state.message || 'Voice connection dropped. Tap Reconnect to rejoin.',
          actionLabel: 'Reconnect',
          spinning: false,
        };
      default:
        return null;
    }
  });
}
