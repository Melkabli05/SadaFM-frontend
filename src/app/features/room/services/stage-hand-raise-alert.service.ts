import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, effect, inject, PLATFORM_ID, Service } from '@angular/core';
import { PreferencesStore } from '../../../core/preferences/preferences.store';
import { ToastNotifier } from '../../../core/services/toast-notifier';

const CHIME_PEAK_GAIN = 0.08;
const CHIME_NOTES = [
  { frequencyHz: 740, offsetSeconds: 0, durationSeconds: 0.12 },
  { frequencyHz: 988, offsetSeconds: 0.14, durationSeconds: 0.2 },
] as const;
const VIBRATION_PATTERN_MS = [65, 45, 65];
const PENDING_CHIME_TTL_MS = 3_000;

type BrowserWindow = Window & typeof globalThis & { webkitAudioContext?: typeof AudioContext };

@Service()
export class StageHandRaiseAlert {
  private readonly preferences = inject(PreferencesStore);
  private readonly toast = inject(ToastNotifier);
  private readonly destroyRef = inject(DestroyRef);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private audioContext: AudioContext | null = null;
  private pendingChime = false;
  private pendingChimeTimer: number | null = null;

  constructor() {
    if (this.browser) {
      window.addEventListener('pointerdown', this.unlockAudio, { capture: true, passive: true });
      window.addEventListener('keydown', this.unlockAudio, { capture: true });
      document.addEventListener('visibilitychange', this.resumeAudioWhenVisible);

      effect(() => {
        if (this.soundEnabled()) return;
        this.clearPendingChime();
        this.closeAudioContext();
      });
    }

    this.destroyRef.onDestroy(() => {
      if (this.browser) {
        window.removeEventListener('pointerdown', this.unlockAudio, true);
        window.removeEventListener('keydown', this.unlockAudio, true);
        document.removeEventListener('visibilitychange', this.resumeAudioWhenVisible);
      }
      this.clearPendingChime();
      this.closeAudioContext();
    });
  }

  notify(raisedCount: number): void {
    if (!this.browser) return;

    const notifications = this.preferences.preferences()?.notifications;
    const count = Math.max(1, raisedCount);
    const message =
      count === 1
        ? 'Someone raised a hand to join your stage.'
        : `${count} listeners raised their hands to join your stage.`;

    this.toast.show(message);
    if (notifications?.stageHandRaiseSound ?? true) this.playChime();
    if (notifications?.stageHandRaiseVibration) this.vibrate();
  }

  private soundEnabled(): boolean {
    return this.preferences.preferences()?.notifications.stageHandRaiseSound ?? true;
  }

  private readonly unlockAudio = (): void => {
    if (!this.browser || !this.soundEnabled()) return;

    const context = this.getOrCreateAudioContext();
    if (!context) return;

    if (context.state === 'running') {
      this.flushPendingChime();
      return;
    }

    this.resumeAudioContext(context);
  };

  private readonly resumeAudioWhenVisible = (): void => {
    if (document.visibilityState !== 'visible') {
      this.clearPendingChime();
      return;
    }
    const context = this.audioContext;
    if (context && context.state !== 'running') this.resumeAudioContext(context);
  };

  private getOrCreateAudioContext(): AudioContext | null {
    if (this.audioContext?.state === 'closed') this.audioContext = null;
    if (this.audioContext) return this.audioContext;

    const browserWindow = window as BrowserWindow;
    const AudioContextConstructor = browserWindow.AudioContext ?? browserWindow.webkitAudioContext;
    if (!AudioContextConstructor) return null;

    try {
      this.audioContext = new AudioContextConstructor();
      return this.audioContext;
    } catch {
      return null;
    }
  }

  private playChime(): void {
    if (!this.soundEnabled()) return;

    const context = this.audioContext;
    if (!context || context.state !== 'running') {
      this.queuePendingChime();
      if (context) this.resumeAudioContext(context);
      return;
    }

    this.pendingChime = false;
    try {
      const startAt = context.currentTime + 0.01;
      for (const note of CHIME_NOTES) {
        const noteStart = startAt + note.offsetSeconds;
        const noteEnd = noteStart + note.durationSeconds;
        const oscillator = context.createOscillator();
        const volume = context.createGain();

        volume.gain.setValueAtTime(0.0001, noteStart);
        volume.gain.exponentialRampToValueAtTime(CHIME_PEAK_GAIN, noteStart + 0.012);
        volume.gain.exponentialRampToValueAtTime(0.0001, noteEnd);
        oscillator.frequency.setValueAtTime(note.frequencyHz, noteStart);
        oscillator.type = 'sine';
        oscillator.connect(volume);
        volume.connect(context.destination);
        oscillator.start(noteStart);
        oscillator.stop(noteEnd);
      }
    } catch {
      this.queuePendingChime();
    }
  }

  private resumeAudioContext(context: AudioContext): void {
    if (context.state === 'closed') return;
    void context
      .resume()
      .then(() => this.flushPendingChime())
      .catch(() => undefined);
  }

  private flushPendingChime(): void {
    if (!this.pendingChime || !this.soundEnabled() || this.audioContext?.state !== 'running')
      return;
    this.clearPendingChime();
    this.playChime();
  }

  private queuePendingChime(): void {
    if (this.pendingChime) return;
    this.pendingChime = true;
    this.pendingChimeTimer = window.setTimeout(
      () => this.clearPendingChime(),
      PENDING_CHIME_TTL_MS,
    );
  }

  private clearPendingChime(): void {
    this.pendingChime = false;
    if (this.pendingChimeTimer === null) return;
    window.clearTimeout(this.pendingChimeTimer);
    this.pendingChimeTimer = null;
  }

  private closeAudioContext(): void {
    const context = this.audioContext;
    this.audioContext = null;
    if (context && context.state !== 'closed') void context.close().catch(() => undefined);
  }

  private vibrate(): void {
    if (typeof navigator.vibrate !== 'function') return;
    try {
      navigator.vibrate(VIBRATION_PATTERN_MS);
    } catch {
      return;
    }
  }
}
