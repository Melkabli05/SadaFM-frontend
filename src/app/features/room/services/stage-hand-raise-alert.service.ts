import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, effect, inject, PLATFORM_ID, Service } from '@angular/core';
import { PreferencesStore } from '../../../core/preferences/preferences.store';
import { ToastNotifier } from '../../../core/services/toast-notifier';

const CHIME_DURATION_SECONDS = 0.19;
const CHIME_FREQUENCY_HZ = 740;
const CHIME_VOLUME = 0.035;
const VIBRATION_DURATION_MS = 35;

@Service()
export class StageHandRaiseAlert {
  private readonly preferences = inject(PreferencesStore);
  private readonly toast = inject(ToastNotifier);
  private readonly destroyRef = inject(DestroyRef);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private audioContext: AudioContext | null = null;

  constructor() {
    effect((onCleanup) => {
      if (!this.browser) return;
      const notifications = this.preferences.preferences()?.notifications;
      if (!notifications?.stageHandRaiseSound) {
        this.closeAudioContext();
        return;
      }

      window.addEventListener('pointerdown', this.unlockAudio, { passive: true });
      window.addEventListener('keydown', this.unlockAudio);
      onCleanup(() => {
        window.removeEventListener('pointerdown', this.unlockAudio);
        window.removeEventListener('keydown', this.unlockAudio);
      });
    });

    this.destroyRef.onDestroy(() => this.closeAudioContext());
  }

  notify(raisedCount: number): void {
    if (!this.browser) return;
    const preferences = this.preferences.preferences()?.notifications;
    if (!preferences?.stageHandRaiseSound && !preferences?.stageHandRaiseVibration) return;

    const count = Math.max(1, raisedCount);
    const message =
      count === 1
        ? 'Someone raised a hand to join your stage.'
        : `${count} listeners raised their hands to join your stage.`;
    this.toast.show(message);
    if (preferences.stageHandRaiseSound) this.playChime();
    if (preferences.stageHandRaiseVibration) this.vibrate();
  }

  private readonly unlockAudio = (): void => {
    if (!this.browser || !window.AudioContext) return;

    try {
      this.audioContext ??= new window.AudioContext();
      if (this.audioContext.state === 'suspended') {
        void this.audioContext.resume().catch(() => undefined);
      }
    } catch {
      this.audioContext = null;
    }
  };

  private playChime(): void {
    const context = this.audioContext;
    if (!context || context.state !== 'running') return;

    try {
      const startAt = context.currentTime;
      const oscillator = context.createOscillator();
      const volume = context.createGain();
      volume.gain.setValueAtTime(0.0001, startAt);
      volume.gain.exponentialRampToValueAtTime(CHIME_VOLUME, startAt + 0.015);
      volume.gain.exponentialRampToValueAtTime(0.0001, startAt + CHIME_DURATION_SECONDS);
      oscillator.frequency.setValueAtTime(CHIME_FREQUENCY_HZ, startAt);
      oscillator.type = 'sine';
      oscillator.connect(volume);
      volume.connect(context.destination);
      oscillator.start(startAt);
      oscillator.stop(startAt + CHIME_DURATION_SECONDS);
    } catch {
      return;
    }
  }

  private closeAudioContext(): void {
    const context = this.audioContext;
    this.audioContext = null;
    if (context && context.state !== 'closed') void context.close().catch(() => undefined);
  }

  private vibrate(): void {
    if (typeof navigator.vibrate !== 'function') return;
    try {
      navigator.vibrate(VIBRATION_DURATION_MS);
    } catch {
      return;
    }
  }
}
