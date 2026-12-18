import { isPlatformBrowser } from '@angular/common';
import { computed, DestroyRef, effect, inject, PLATFORM_ID, Service } from '@angular/core';
import { LiveKitAudioEngine } from '../data-access/livekit-audio-engine';

const PENDING_EFFECT_TTL_MS = 3_000;
const GAME_CUE_TTL_MS = 750;
const GAME_GAIN_QUIET = 0.72;
const GAME_GAIN_DURING_SPEECH = 0.21;

type RoomSoundEffect = 'hand-raise' | 'answer-correct' | 'story-turn';
type GameCue = Exclude<RoomSoundEffect, 'hand-raise'>;

interface SoundEffectAsset {
  readonly url: string;
  readonly gain: number;
  readonly playbackDurationSeconds?: number;
  readonly fadeOutSeconds?: number;
}

const SOUND_EFFECT_ASSETS: Readonly<Record<RoomSoundEffect, SoundEffectAsset>> = {
  'hand-raise': { url: '/assets/audio/hand-raise-welcome.mp3', gain: 0.25 },
  'answer-correct': {
    url: '/assets/audio/answer-correct.mp3',
    gain: 0.46,
    playbackDurationSeconds: 0.62,
    fadeOutSeconds: 0.18,
  },
  'story-turn': {
    url: '/assets/audio/story-turn.mp3',
    gain: 0.62,
    playbackDurationSeconds: 0.48,
    fadeOutSeconds: 0.13,
  },
};

@Service()
export class RoomSoundEffects {
  private readonly destroyRef = inject(DestroyRef);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly audio = inject(LiveKitAudioEngine);
  private readonly speaking = computed(() => this.audio.speakingIds().length > 0);
  private gameCueRevision = 0;
  private gamePlayingUntil = 0;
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
      effect(() => this.updateGameGain(this.speaking()));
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

  playAnswerCorrect(): void {
    this.playGameCue('answer-correct');
  }

  playYourStoryTurn(): void {
    this.playGameCue('story-turn');
  }

  private playGameCue(cue: GameCue): void {
    if (!this.browser || document.visibilityState !== 'visible') return;

    // Never replay an old game sound on a later tap or after changing tabs.
    const context = this.audioContext;
    if (context?.state !== 'running' || context.currentTime < this.gamePlayingUntil) return;
    void this.playAsset(context, cue, {
      revision: ++this.gameCueRevision,
      expiresAt: performance.now() + GAME_CUE_TTL_MS,
    });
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
      this.gameCueRevision++;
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

    const AudioContextConstructor = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContextConstructor) return null;

    let context: AudioContext | null = null;
    try {
      context = new AudioContextConstructor();
      this.createEngagementOutput(context);
      this.gamePlayingUntil = 0;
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

    volume.gain.setValueAtTime(this.speaking() ? GAME_GAIN_DURING_SPEECH : GAME_GAIN_QUIET, now);
    compressor.threshold.setValueAtTime(-4, now);
    compressor.knee.setValueAtTime(4, now);
    compressor.ratio.setValueAtTime(12, now);
    compressor.attack.setValueAtTime(0.003, now);
    compressor.release.setValueAtTime(0.18, now);
    volume.connect(compressor);
    compressor.connect(context.destination);

    this.engagementGain = volume;
  }

  private updateGameGain(speaking: boolean): void {
    const gain = this.engagementGain?.gain;
    const context = this.audioContext;
    if (!gain || context?.state !== 'running') return;

    const now = context.currentTime;
    gain.cancelScheduledValues(now);
    // Duck quickly; release more slowly to avoid pumping between words.
    gain.setTargetAtTime(
      speaking ? GAME_GAIN_DURING_SPEECH : GAME_GAIN_QUIET,
      now,
      speaking ? 0.018 : 0.18,
    );
  }

  private async playAsset(
    context: AudioContext,
    effect: RoomSoundEffect,
    gameCue?: { revision: number; expiresAt: number },
  ): Promise<void> {
    const buffer = await this.loadSoundBuffer(context, effect);
    if (
      !buffer ||
      !this.browser ||
      document.visibilityState !== 'visible' ||
      context.state === 'closed' ||
      (gameCue &&
        (gameCue.revision !== this.gameCueRevision ||
          performance.now() > gameCue.expiresAt ||
          context.currentTime < this.gamePlayingUntil))
    ) {
      return;
    }

    if (context.state !== 'running') {
      if (!gameCue) {
        this.queuePendingEffect(effect);
        this.resumeAudioContext(context);
      }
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
      volume.connect(gameCue && this.engagementGain ? this.engagementGain : context.destination);
      source.start(now, 0, duration);
      if (gameCue) this.gamePlayingUntil = now + duration;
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
      .then(() => {
        this.updateGameGain(this.speaking());
        this.flushPendingEffect();
      })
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
