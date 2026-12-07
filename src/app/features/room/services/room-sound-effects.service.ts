import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, inject, PLATFORM_ID, Service } from '@angular/core';

const PENDING_EFFECT_TTL_MS = 3_000;
const ENGAGEMENT_OUTPUT_GAIN = 0.5;

type BrowserWindow = Window & typeof globalThis & { webkitAudioContext?: typeof AudioContext };
type RoomSoundEffect =
  | 'hand-raise'
  | 'answer-submitted'
  | 'answer-reveal'
  | 'answer-correct'
  | 'answer-incorrect'
  | 'round-start'
  | 'story-turn'
  | 'gamification-results'
  | 'gamification-applause';

interface SoundEffectAsset {
  readonly url: string;
  readonly gain: number;
  readonly playbackDurationSeconds?: number;
  readonly fadeOutSeconds?: number;
}

const SOUND_EFFECT_ASSETS: Readonly<Record<RoomSoundEffect, SoundEffectAsset>> = {
  'hand-raise': { url: '/assets/audio/hand-raise-welcome.mp3', gain: 0.5 },
  'answer-submitted': { url: '/assets/audio/answer-submit.mp3', gain: 0.45 },
  'answer-reveal': { url: '/assets/audio/answer-reveal.mp3', gain: 0.45 },
  'answer-correct': { url: '/assets/audio/answer-correct.mp3', gain: 0.55 },
  'answer-incorrect': { url: '/assets/audio/answer-incorrect.mp3', gain: 0.4 },
  'round-start': { url: '/assets/audio/round-start.mp3', gain: 0.35 },
  'story-turn': { url: '/assets/audio/story-turn.mp3', gain: 0.4 },
  'gamification-results': {
    url: '/assets/audio/gamification-results-celebration.mp3',
    gain: 0.65,
  },
  'gamification-applause': {
    url: '/assets/audio/standings-applause.mp3',
    gain: 0.6,
    playbackDurationSeconds: 2.4,
    fadeOutSeconds: 0.6,
  },
};

@Service()
export class RoomSoundEffects {
  private readonly destroyRef = inject(DestroyRef);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private audioContext: AudioContext | null = null;
  private engagementGain: GainNode | null = null;
  private readonly soundBuffers = new Map<RoomSoundEffect, AudioBuffer>();
  private readonly soundBufferPromises = new Map<RoomSoundEffect, Promise<AudioBuffer | null>>();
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

  playAnswerReveal(isCorrect: boolean | null): void {
    const effect =
      isCorrect === null ? 'answer-reveal' : isCorrect ? 'answer-correct' : 'answer-incorrect';
    this.play(effect);
  }

  playNewRound(): void {
    this.play('round-start');
  }

  playStoryTurnPassed(): void {
    this.play('story-turn');
  }

  playGamificationResults(playerCount: number): void {
    this.play(playerCount > 1 ? 'gamification-applause' : 'gamification-results');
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

    void this.playAsset(context, effect);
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

    volume.gain.setValueAtTime(ENGAGEMENT_OUTPUT_GAIN, now);
    compressor.threshold.setValueAtTime(-4, now);
    compressor.knee.setValueAtTime(4, now);
    compressor.ratio.setValueAtTime(12, now);
    compressor.attack.setValueAtTime(0.003, now);
    compressor.release.setValueAtTime(0.18, now);
    volume.connect(compressor);
    compressor.connect(context.destination);

    this.engagementGain = volume;
  }

  private async playAsset(context: AudioContext, effect: RoomSoundEffect): Promise<void> {
    const buffer = await this.loadSoundBuffer(context, effect);
    if (
      !buffer ||
      !this.browser ||
      document.visibilityState !== 'visible' ||
      context.state === 'closed'
    ) {
      return;
    }

    if (context.state !== 'running') {
      this.queuePendingEffect(effect);
      this.resumeAudioContext(context);
      return;
    }

    try {
      const source = context.createBufferSource();
      const volume = context.createGain();
      const now = context.currentTime;
      const asset = SOUND_EFFECT_ASSETS[effect];
      const duration = Math.min(asset.playbackDurationSeconds ?? buffer.duration, buffer.duration);
      const fadeOut = Math.min(asset.fadeOutSeconds ?? 0, duration);

      source.buffer = buffer;
      volume.gain.setValueAtTime(asset.gain, now);
      if (fadeOut > 0) {
        volume.gain.setValueAtTime(asset.gain, now + duration - fadeOut);
        volume.gain.linearRampToValueAtTime(0, now + duration);
      }
      source.connect(volume);
      volume.connect(this.engagementGain ?? context.destination);
      source.start(now, 0, duration);
    } catch {
      return;
    }
  }

  private loadSoundBuffer(
    context: AudioContext,
    effect: RoomSoundEffect,
  ): Promise<AudioBuffer | null> {
    const cachedBuffer = this.soundBuffers.get(effect);
    if (cachedBuffer) return Promise.resolve(cachedBuffer);

    const pendingLoad = this.soundBufferPromises.get(effect);
    if (pendingLoad) return pendingLoad;

    const promise = fetch(SOUND_EFFECT_ASSETS[effect].url, { cache: 'force-cache' })
      .then((response) => (response.ok ? response.arrayBuffer() : null))
      .then((audio) => (audio ? context.decodeAudioData(audio) : null))
      .then((buffer) => {
        if (buffer) this.soundBuffers.set(effect, buffer);
        return buffer;
      })
      .catch(() => null)
      .finally(() => this.soundBufferPromises.delete(effect));

    this.soundBufferPromises.set(effect, promise);
    return promise;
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
    void this.playAsset(context, effect);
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
