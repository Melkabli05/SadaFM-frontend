import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, inject, PLATFORM_ID, Service } from '@angular/core';

const HAND_RAISE_NOTES = [
  { frequencyHz: 740, offsetSeconds: 0, durationSeconds: 0.12 },
  { frequencyHz: 988, offsetSeconds: 0.14, durationSeconds: 0.2 },
] as const;
const LEADERBOARD_RESULTS_NOTES = [
  { frequencyHz: 523, offsetSeconds: 0, durationSeconds: 0.16 },
  { frequencyHz: 659, offsetSeconds: 0.12, durationSeconds: 0.16 },
  { frequencyHz: 784, offsetSeconds: 0.24, durationSeconds: 0.24 },
] as const;
const QUIZ_RESULTS_NOTES = [
  { frequencyHz: 523, offsetSeconds: 0, durationSeconds: 0.18 },
  { frequencyHz: 659, offsetSeconds: 0.13, durationSeconds: 0.18 },
  { frequencyHz: 784, offsetSeconds: 0.26, durationSeconds: 0.2 },
  { frequencyHz: 1047, offsetSeconds: 0.4, durationSeconds: 0.42 },
] as const;
const HAND_RAISE_PEAK_GAIN = 0.08;
const LEADERBOARD_RESULTS_PEAK_GAIN = 0.055;
const QUIZ_RESULTS_PEAK_GAIN = 0.35;
const PENDING_EFFECT_TTL_MS = 3_000;

type BrowserWindow = Window & typeof globalThis & { webkitAudioContext?: typeof AudioContext };
type RoomSoundEffect = 'hand-raise' | 'leaderboard-results' | 'quiz-results-celebration';

@Service()
export class RoomSoundEffects {
  private readonly destroyRef = inject(DestroyRef);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private audioContext: AudioContext | null = null;
  private pendingEffect: RoomSoundEffect | null = null;
  private pendingEffectTimer: number | null = null;

  constructor() {
    if (this.browser) {
      window.addEventListener('pointerdown', this.unlockAudio, { capture: true, passive: true });
      window.addEventListener('keydown', this.unlockAudio, { capture: true });
      document.addEventListener('visibilitychange', this.resumeAudioWhenVisible);
    }

    this.destroyRef.onDestroy(() => {
      if (this.browser) {
        window.removeEventListener('pointerdown', this.unlockAudio, true);
        window.removeEventListener('keydown', this.unlockAudio, true);
        document.removeEventListener('visibilitychange', this.resumeAudioWhenVisible);
      }
      this.clearPendingEffect();
      this.closeAudioContext();
    });
  }

  playHandRaise(): void {
    this.play('hand-raise');
  }

  playLeaderboardResults(): void {
    this.play('leaderboard-results');
  }

  playQuizResultsCelebration(): void {
    this.play('quiz-results-celebration');
  }

  cancelPendingHandRaise(): void {
    if (this.pendingEffect === 'hand-raise') this.clearPendingEffect();
  }

  private play(effect: RoomSoundEffect): void {
    if (!this.browser || document.visibilityState !== 'visible') return;

    const context = this.getOrCreateAudioContext();
    if (!context) return;

    if (context.state !== 'running') {
      this.queuePendingEffect(effect);
      this.resumeAudioContext(context);
      return;
    }

    this.playNotes(context, effect);
  }

  private readonly unlockAudio = (): void => {
    if (!this.browser) return;

    const context = this.getOrCreateAudioContext();
    if (!context) return;

    if (context.state === 'running') {
      this.flushPendingEffect();
      return;
    }

    this.resumeAudioContext(context);
  };

  private readonly resumeAudioWhenVisible = (): void => {
    if (document.visibilityState !== 'visible') {
      this.clearPendingEffect();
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

  private playNotes(context: AudioContext, effect: RoomSoundEffect): void {
    const sound = {
      'hand-raise': { notes: HAND_RAISE_NOTES, peakGain: HAND_RAISE_PEAK_GAIN },
      'leaderboard-results': {
        notes: LEADERBOARD_RESULTS_NOTES,
        peakGain: LEADERBOARD_RESULTS_PEAK_GAIN,
      },
      'quiz-results-celebration': {
        notes: QUIZ_RESULTS_NOTES,
        peakGain: QUIZ_RESULTS_PEAK_GAIN,
      },
    }[effect];

    try {
      const startAt = context.currentTime + 0.01;
      for (const note of sound.notes) {
        const noteStart = startAt + note.offsetSeconds;
        const noteEnd = noteStart + note.durationSeconds;
        const oscillator = context.createOscillator();
        const volume = context.createGain();

        volume.gain.setValueAtTime(0.0001, noteStart);
        volume.gain.exponentialRampToValueAtTime(sound.peakGain, noteStart + 0.012);
        volume.gain.exponentialRampToValueAtTime(0.0001, noteEnd);
        oscillator.frequency.setValueAtTime(note.frequencyHz, noteStart);
        oscillator.type = 'sine';
        oscillator.connect(volume);
        volume.connect(context.destination);
        oscillator.start(noteStart);
        oscillator.stop(noteEnd);
      }
    } catch {
      return;
    }
  }

  private resumeAudioContext(context: AudioContext): void {
    if (context.state === 'closed') return;
    void context
      .resume()
      .then(() => this.flushPendingEffect())
      .catch(() => undefined);
  }

  private flushPendingEffect(): void {
    const effect = this.pendingEffect;
    const context = this.audioContext;
    if (!effect || context?.state !== 'running') return;

    this.clearPendingEffect();
    this.playNotes(context, effect);
  }

  private queuePendingEffect(effect: RoomSoundEffect): void {
    if (this.pendingEffect === effect) return;
    this.clearPendingEffect();
    this.pendingEffect = effect;
    this.pendingEffectTimer = window.setTimeout(
      () => this.clearPendingEffect(),
      PENDING_EFFECT_TTL_MS,
    );
  }

  private clearPendingEffect(): void {
    this.pendingEffect = null;
    if (this.pendingEffectTimer === null) return;
    window.clearTimeout(this.pendingEffectTimer);
    this.pendingEffectTimer = null;
  }

  private closeAudioContext(): void {
    const context = this.audioContext;
    this.audioContext = null;
    if (context && context.state !== 'closed') void context.close().catch(() => undefined);
  }
}
