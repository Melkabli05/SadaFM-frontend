import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, inject, PLATFORM_ID, Service } from '@angular/core';

interface SoundNote {
  readonly frequencyHz: number;
  readonly offsetSeconds: number;
  readonly durationSeconds: number;
  readonly peakGain: number;
  readonly waveform?: OscillatorType;
}

const HAND_RAISE_NOTES: readonly SoundNote[] = [
  {
    frequencyHz: 880,
    offsetSeconds: 0,
    durationSeconds: 0.16,
    peakGain: 0.14,
    waveform: 'triangle',
  },
  {
    frequencyHz: 1175,
    offsetSeconds: 0.13,
    durationSeconds: 0.24,
    peakGain: 0.14,
    waveform: 'triangle',
  },
];
const GAMIFICATION_RESULTS_AUDIO_URL = '/assets/audio/gamification-results-celebration.mp3';
const GAMIFICATION_RESULTS_GAIN = 1.8;
const PENDING_EFFECT_TTL_MS = 3_000;

type BrowserWindow = Window & typeof globalThis & { webkitAudioContext?: typeof AudioContext };
type RoomSoundEffect =
  | 'hand-raise'
  | 'answer-submitted'
  | 'answer-reveal'
  | 'answer-correct'
  | 'round-start'
  | 'story-turn'
  | 'gamification-results';

const SOUND_NOTES: Readonly<
  Record<Exclude<RoomSoundEffect, 'hand-raise' | 'gamification-results'>, readonly SoundNote[]>
> = {
  'answer-submitted': [
    { frequencyHz: 587, offsetSeconds: 0, durationSeconds: 0.055, peakGain: 0.035 },
  ],
  'answer-reveal': [
    { frequencyHz: 440, offsetSeconds: 0, durationSeconds: 0.105, peakGain: 0.045 },
    { frequencyHz: 554, offsetSeconds: 0.095, durationSeconds: 0.12, peakGain: 0.045 },
  ],
  'answer-correct': [
    { frequencyHz: 659, offsetSeconds: 0, durationSeconds: 0.11, peakGain: 0.065 },
    { frequencyHz: 880, offsetSeconds: 0.105, durationSeconds: 0.16, peakGain: 0.065 },
  ],
  'round-start': [
    { frequencyHz: 494, offsetSeconds: 0, durationSeconds: 0.07, peakGain: 0.04 },
    { frequencyHz: 659, offsetSeconds: 0.075, durationSeconds: 0.095, peakGain: 0.04 },
  ],
  'story-turn': [
    { frequencyHz: 523, offsetSeconds: 0, durationSeconds: 0.06, peakGain: 0.035 },
    { frequencyHz: 659, offsetSeconds: 0.07, durationSeconds: 0.085, peakGain: 0.035 },
  ],
};

@Service()
export class RoomSoundEffects {
  private readonly destroyRef = inject(DestroyRef);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private audioContext: AudioContext | null = null;
  private engagementGain: GainNode | null = null;
  private gamificationResultsBuffer: AudioBuffer | null = null;
  private gamificationResultsBufferPromise: Promise<AudioBuffer | null> | null = null;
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

  playAnswerSubmitted(): void {
    this.play('answer-submitted');
  }

  playAnswerReveal(isCorrect: boolean): void {
    this.play(isCorrect ? 'answer-correct' : 'answer-reveal');
  }

  playNewRound(): void {
    this.play('round-start');
  }

  playStoryTurnPassed(): void {
    this.play('story-turn');
  }

  playGamificationResults(): void {
    this.play('gamification-results');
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

    this.playEffect(context, effect);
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
    if (this.audioContext?.state === 'closed') {
      this.audioContext = null;
      this.engagementGain = null;
    }
    if (this.audioContext) return this.audioContext;

    const browserWindow = window as BrowserWindow;
    const AudioContextConstructor = browserWindow.AudioContext ?? browserWindow.webkitAudioContext;
    if (!AudioContextConstructor) return null;

    let context: AudioContext | null = null;
    try {
      context = new AudioContextConstructor();
      this.createEngagementOutput(context);
      this.audioContext = context;
      return context;
    } catch {
      this.audioContext = null;
      this.engagementGain = null;
      if (context && context.state !== 'closed') void context.close().catch(() => undefined);
      return null;
    }
  }

  private createEngagementOutput(context: AudioContext): void {
    const volume = context.createGain();
    const compressor = context.createDynamicsCompressor();
    const now = context.currentTime;

    volume.gain.setValueAtTime(1, now);
    compressor.threshold.setValueAtTime(-4, now);
    compressor.knee.setValueAtTime(4, now);
    compressor.ratio.setValueAtTime(12, now);
    compressor.attack.setValueAtTime(0.003, now);
    compressor.release.setValueAtTime(0.18, now);
    volume.connect(compressor);
    compressor.connect(context.destination);

    this.engagementGain = volume;
  }

  private playEffect(context: AudioContext, effect: RoomSoundEffect): void {
    if (effect === 'gamification-results') {
      void this.playGamificationResultsSound(context);
      return;
    }

    if (effect === 'hand-raise') {
      this.playNotes(context, HAND_RAISE_NOTES, context.destination);
      return;
    }

    this.playNotes(context, SOUND_NOTES[effect], this.engagementGain ?? context.destination);
  }

  private playNotes(
    context: AudioContext,
    notes: readonly SoundNote[],
    destination: AudioNode,
  ): void {
    try {
      const startAt = context.currentTime + 0.01;
      for (const note of notes) {
        const noteStart = startAt + note.offsetSeconds;
        const noteEnd = noteStart + note.durationSeconds;
        const oscillator = context.createOscillator();
        const volume = context.createGain();

        volume.gain.setValueAtTime(0.0001, noteStart);
        volume.gain.exponentialRampToValueAtTime(note.peakGain, noteStart + 0.012);
        volume.gain.exponentialRampToValueAtTime(0.0001, noteEnd);
        oscillator.frequency.setValueAtTime(note.frequencyHz, noteStart);
        oscillator.type = note.waveform ?? 'sine';
        oscillator.connect(volume);
        volume.connect(destination);
        oscillator.start(noteStart);
        oscillator.stop(noteEnd);
      }
    } catch {
      return;
    }
  }

  private async playGamificationResultsSound(context: AudioContext): Promise<void> {
    const buffer = await this.loadGamificationResultsBuffer(context);
    if (!buffer) return;

    if (context.state !== 'running') {
      if (this.browser && document.visibilityState === 'visible') {
        this.queuePendingEffect('gamification-results');
        this.resumeAudioContext(context);
      }
      return;
    }

    if (!this.browser || document.visibilityState !== 'visible') return;

    try {
      const source = context.createBufferSource();
      const trim = context.createGain();
      const now = context.currentTime;

      source.buffer = buffer;
      trim.gain.setValueAtTime(GAMIFICATION_RESULTS_GAIN, now);
      source.connect(trim);
      trim.connect(this.engagementGain ?? context.destination);
      source.start(now);
    } catch {
      return;
    }
  }

  private loadGamificationResultsBuffer(context: AudioContext): Promise<AudioBuffer | null> {
    if (this.gamificationResultsBuffer) {
      return Promise.resolve(this.gamificationResultsBuffer);
    }
    if (this.gamificationResultsBufferPromise) return this.gamificationResultsBufferPromise;

    this.gamificationResultsBufferPromise = fetch(GAMIFICATION_RESULTS_AUDIO_URL, {
      cache: 'force-cache',
    })
      .then((response) => {
        if (!response.ok) return null;
        return response.arrayBuffer();
      })
      .then((audio) => (audio ? context.decodeAudioData(audio) : null))
      .then((buffer) => {
        this.gamificationResultsBuffer = buffer;
        return buffer;
      })
      .catch(() => null)
      .finally(() => {
        this.gamificationResultsBufferPromise = null;
      });

    return this.gamificationResultsBufferPromise;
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
    this.playEffect(context, effect);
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
    this.engagementGain = null;
    if (context && context.state !== 'closed') void context.close().catch(() => undefined);
  }
}
