import { computed, DestroyRef, DOCUMENT, inject, Service, signal } from '@angular/core';
import { DM_LIMITS } from '../constants/dm.constants';
import { dmRequest } from '../utils/dm.utils';
import { DmApi } from './dm.api';

interface Grant {
  readonly url: string;
  readonly until: number;
}

@Service()
export class VoiceNotePlayerService {
  private readonly api = inject(DmApi);
  private readonly document = inject(DOCUMENT);
  private readonly cache = new Map<string, Grant>();
  private audio?: HTMLAudioElement;
  private attempt = new AbortController();
  private readonly listener = new AbortController();
  private readonly active = signal<string | null>(null);
  private readonly loading = signal<string | null>(null);
  private readonly playing = signal(false);
  private readonly time = signal(0);
  private readonly duration = signal(0);
  private readonly rate = signal<1 | 1.5>(1);
  private readonly error = signal<string | null>(null);
  readonly activeMessageId = this.active.asReadonly();
  readonly loadingId = this.loading.asReadonly();
  readonly isPlaying = this.playing.asReadonly();
  readonly playbackRate = this.rate.asReadonly();
  readonly errorMessageId = this.error.asReadonly();
  readonly progressRatio = computed(() =>
    this.duration() ? Math.min(1, this.time() / this.duration()) : 0,
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.listener.abort();
      this.reset();
      this.audio = undefined;
    });
  }

  async toggle(messageId: string): Promise<void> {
    if (!this.document.defaultView || this.loading() === messageId) return;
    const audio = (this.audio ??= this.createAudio());
    this.error.set(null);
    if (this.active() === messageId && !audio.paused) {
      audio.pause();
      return;
    }
    const resume = this.active() === messageId;
    if (!resume) this.stop();
    const scope = this.attempt.signal;
    this.loading.set(messageId);
    try {
      let grant = this.cached(messageId);
      if (!resume || !grant) {
        grant ??= await this.getGrant(messageId, scope);
        scope.throwIfAborted();
        audio.src = grant.url;
      }
      this.active.set(messageId);
      audio.playbackRate = this.rate();
      try {
        await audio.play();
      } catch (error) {
        scope.throwIfAborted();
        // A gesture denial is not an expired grant.
        if (error instanceof DOMException && error.name === 'NotAllowedError') throw error;
        this.cache.delete(messageId);
        const fresh = await this.getGrant(messageId, scope);
        scope.throwIfAborted();
        audio.src = fresh.url;
        audio.playbackRate = this.rate();
        await audio.play();
      }
    } catch {
      if (!scope.aborted) {
        this.stop();
        this.error.set(messageId);
      }
    } finally {
      if (!scope.aborted) this.loading.set(null);
    }
  }

  seek(messageId: string, ratio: number): void {
    if (
      this.active() === messageId &&
      this.audio &&
      this.duration() > 0 &&
      Number.isFinite(ratio)
    ) {
      this.audio.currentTime = this.duration() * Math.max(0, Math.min(1, ratio));
    }
  }

  cycleSpeed(): void {
    this.rate.update((rate) => (rate === 1 ? 1.5 : 1));
    if (this.audio) this.audio.playbackRate = this.rate();
  }

  stop(): void {
    this.attempt.abort();
    this.attempt = new AbortController();
    this.active.set(null);
    this.loading.set(null);
    this.playing.set(false);
    this.time.set(0);
    this.duration.set(0);
    if (this.audio?.hasAttribute('src')) {
      this.audio.pause();
      this.audio.removeAttribute('src');
      this.audio.load();
    }
  }

  reset(): void {
    this.stop();
    this.cache.clear();
    this.error.set(null);
    this.rate.set(1);
  }

  evict(messageId: string): void {
    this.cache.delete(messageId);
    if (this.active() === messageId || this.loading() === messageId) this.stop();
  }

  private cached(id: string): Grant | undefined {
    const cached = this.cache.get(id);
    if (!cached) return undefined;
    this.cache.delete(id);
    if (cached.until <= Date.now() + DM_LIMITS.signedUrlSafetyMarginMs) return undefined;
    this.cache.set(id, cached);
    return cached;
  }

  private async getGrant(id: string, scope: AbortSignal): Promise<Grant> {
    const response = await dmRequest(this.api.requestVoicePlayback(id), scope);
    scope.throwIfAborted();
    const url = new URL(response.playbackUrl),
      until = Date.parse(response.expiresAt);
    if (
      response.messageId !== id ||
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.hash ||
      !Number.isFinite(until)
    ) {
      throw new Error('Invalid playback grant');
    }
    const grant = { url: response.playbackUrl, until };
    this.cache.delete(id);
    if (this.cache.size >= DM_LIMITS.signedUrlCacheMaxEntries) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    this.cache.set(id, grant);
    return grant;
  }

  private createAudio(): HTMLAudioElement {
    const audio = this.document.createElement('audio');
    audio.crossOrigin = 'anonymous';
    audio.preload = 'none';
    const signal = this.listener.signal;
    const update = () => {
      if (!this.active()) return;
      this.playing.set(!audio.paused && !audio.ended);
      this.time.set(audio.currentTime);
      this.duration.set(Number.isFinite(audio.duration) ? audio.duration : 0);
    };
    for (const event of ['play', 'pause', 'ended', 'timeupdate', 'loadedmetadata']) {
      audio.addEventListener(event, update, { signal });
    }
    return audio;
  }
}
