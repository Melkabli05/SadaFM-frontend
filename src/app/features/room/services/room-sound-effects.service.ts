import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, inject, PLATFORM_ID, Service } from '@angular/core';

const HAND_RAISE_NOTES = [
  { frequencyHz: 740, offsetSeconds: 0, durationSeconds: 0.12 },
  { frequencyHz: 988, offsetSeconds: 0.14, durationSeconds: 0.2 },
] as const;
const HAND_RAISE_PEAK_GAIN = 0.08;
const GAMIFICATION_RESULTS_AUDIO_URL = '/assets/audio/gamification-results-celebration.mp3';
const GAMIFICATION_RESULTS_GAIN = 1.6;
const PENDING_EFFECT_TTL_MS = 3_000;

type BrowserWindow = Window & typeof globalThis & { webkitAudioContext?: typeof AudioContext };
type RoomSoundEffect = 'hand-raise' | 'gamification-results';

@Service()
export class RoomSoundEffects {
  private readonly destroyRef = inject(DestroyRef);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private audioContext: AudioContext | null = null;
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

  private playEffect(context: AudioContext, effect: RoomSoundEffect): void {
    if (effect === 'gamification-results') {
      void this.playGamificationResultsSound(context);
      return;
    }

    try {
      const startAt = context.currentTime + 0.01;
      for (const note of HAND_RAISE_NOTES) {
        const noteStart = startAt + note.offsetSeconds;
        const noteEnd = noteStart + note.durationSeconds;
        const oscillator = context.createOscillator();
        const volume = context.createGain();

        volume.gain.setValueAtTime(0.0001, noteStart);
        volume.gain.exponentialRampToValueAtTime(HAND_RAISE_PEAK_GAIN, noteStart + 0.012);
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
      const gain = context.createGain();
      const compressor = context.createDynamicsCompressor();
      const now = context.currentTime;

      source.buffer = buffer;
      gain.gain.setValueAtTime(GAMIFICATION_RESULTS_GAIN, now);
      compressor.threshold.setValueAtTime(-9, now);
      compressor.knee.setValueAtTime(8, now);
      compressor.ratio.setValueAtTime(4, now);
      compressor.attack.setValueAtTime(0.003, now);
      compressor.release.setValueAtTime(0.2, now);
      source.connect(gain);
      gain.connect(compressor);
      compressor.connect(context.destination);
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
    if (context && context.state !== 'closed') void context.close().catch(() => undefined);
  }
}
