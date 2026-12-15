import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injectable,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

@Injectable({ providedIn: 'root' })
class VoicePlayback {
  private active?: HTMLAudioElement;

  claim(audio: HTMLAudioElement): void {
    if (this.active !== audio) this.active?.pause();
    this.active = audio;
  }

  release(audio: HTMLAudioElement): void {
    if (this.active === audio) this.active = undefined;
  }
}

export function voiceTime(seconds: number): string {
  const whole = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
}

@Component({
  selector: 'app-voice-player',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <audio
      #audio
      preload="metadata"
      (loadedmetadata)="update()"
      (durationchange)="update()"
      (timeupdate)="update()"
      (waiting)="loading.set(true)"
      (canplay)="loading.set(false)"
      (playing)="onPlaying()"
      (pause)="playing.set(false)"
      (ended)="onEnded()"
      (error)="onError()"
    ></audio>
    <div class="player">
      <button
        type="button"
        class="play"
        [class.playing]="playing()"
        [disabled]="(!src() && !loadSource()) || loading()"
        [attr.aria-label]="
          failed()
            ? 'Retry voice message'
            : playing()
              ? 'Pause voice message'
              : 'Play voice message'
        "
        (click)="toggle()"
      >
        <mat-icon aria-hidden="true">{{
          failed() ? 'refresh' : playing() ? 'pause' : 'play_arrow'
        }}</mat-icon>
      </button>
      <div class="content">
        <div class="seek" dir="ltr">
          <div class="wave" aria-hidden="true">
            @for (level of bars(); track $index) {
              <span
                [class.elapsed]="($index + 1) / bars().length <= progress()"
                [style.height.%]="level"
              ></span>
            }
          </div>
          <input
            type="range"
            min="0"
            [max]="total()"
            step="0.1"
            [value]="cursor()"
            [disabled]="total() <= 0 || !seekable()"
            aria-label="Voice message position"
            [attr.aria-valuetext]="elapsedLabel() + ' of ' + totalLabel()"
            (input)="seek($event)"
          />
        </div>
        <div class="meta">
          <span dir="ltr">{{ elapsedLabel() }} / {{ totalLabel() }}</span>
          <button
            type="button"
            class="rate"
            [attr.aria-label]="'Playback speed ' + rate() + ' times. Change speed'"
            (click)="cycleRate()"
          >
            {{ rate() }}×
          </button>
        </div>
        @if (loading()) {
          <span role="status">Loading audio…</span>
        }
        @if (failed()) {
          <span role="status">Couldn’t play audio</span>
        }
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
      inline-size: min(100%, 20rem);
    }
    .player {
      display: grid;
      grid-template-columns: 48px minmax(0, 1fr);
      align-items: start;
      gap: var(--sp-s);
    }
    button {
      border: 0;
      font: inherit;
      cursor: pointer;
      display: grid;
      place-items: center;
      min-inline-size: 48px;
      min-block-size: 48px;
    }
    .play {
      border-radius: var(--r-full);
      background: var(--mat-sys-primary);
      color: var(--mat-sys-on-primary);
      transition: border-radius var(--motion-effects) var(--motion-standard-easing);
    }
    .play.playing {
      border-radius: var(--r-m);
    }
    button:disabled {
      opacity: 0.55;
      cursor: default;
    }
    .content {
      min-inline-size: 0;
    }
    .seek {
      position: relative;
      display: grid;
      align-items: center;
      min-block-size: 48px;
    }
    .wave {
      display: flex;
      gap: var(--sp-xxs);
      align-items: center;
      block-size: 32px;
      pointer-events: none;
    }
    .wave span {
      flex: 1;
      min-inline-size: 1px;
      border-radius: var(--r-full);
      background: var(--mat-sys-outline);
    }
    .wave .elapsed {
      background: var(--mat-sys-primary);
    }
    input {
      position: absolute;
      inset: 0;
      inline-size: 100%;
      block-size: 100%;
      margin: 0;
      opacity: 0;
      cursor: pointer;
    }
    input:disabled {
      cursor: default;
    }
    .seek:focus-within,
    button:focus-visible {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: 3px;
      border-radius: 4px;
    }
    .meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--sp-xs);
      font-size: 0.8rem;
      color: var(--mat-sys-on-surface-variant);
    }
    .rate {
      border-radius: var(--r-full);
      padding: 0 6px;
      background: var(--mat-sys-surface-container-low);
      color: var(--mat-sys-on-surface);
    }
    @media (prefers-reduced-motion: reduce) {
      .play {
        transition: none;
      }
    }
  `,
})
export class VoicePlayer implements OnDestroy {
  readonly src = input<string | null>(null);
  readonly loadSource = input<(() => Promise<string>) | null>(null);
  readonly durationMs = input(0);
  readonly waveform = input<readonly number[]>([]);
  readonly retry = output<void>();
  readonly audio = viewChild.required<ElementRef<HTMLAudioElement>>('audio');
  private readonly playback = inject(VoicePlayback);
  private loadedSource: string | null = null;
  private revision = 0;

  readonly cursor = signal(0);
  readonly actualDuration = signal(0);
  readonly seekable = signal(false);
  readonly playing = signal(false);
  readonly loading = signal(false);
  readonly failed = signal(false);
  readonly rate = signal(1);
  readonly total = computed(() => this.actualDuration() || Math.max(0, this.durationMs() / 1000));
  readonly progress = computed(() => (this.total() > 0 ? this.cursor() / this.total() : 0));
  readonly elapsedLabel = computed(() => voiceTime(this.cursor()));
  readonly totalLabel = computed(() => voiceTime(this.total()));
  readonly bars = computed(() =>
    this.waveform().length
      ? this.waveform()
          .slice(0, 40)
          .map((value) => (Number.isFinite(value) ? Math.min(100, Math.max(8, value * 100)) : 8))
      : Array.from({ length: 28 }, () => 10),
  );

  constructor() {
    effect(() => {
      const url = this.src();
      const audio = this.audio().nativeElement;
      this.loadSource();
      this.revision++;
      this.loadedSource = null;
      this.playback.release(audio);
      audio.pause();
      this.cursor.set(0);
      this.actualDuration.set(0);
      this.seekable.set(false);
      this.playing.set(false);
      this.loading.set(false);
      this.failed.set(false);
      if (url) audio.src = url;
      else audio.removeAttribute('src');
      audio.load();
    });
  }

  async toggle(): Promise<void> {
    const audio = this.audio().nativeElement;
    if (this.playing() || !audio.paused) {
      audio.pause();
      return;
    }
    const token = this.revision;
    this.loading.set(true);
    try {
      if (this.failed()) {
        this.retry.emit();
        this.loadedSource = null;
        this.failed.set(false);
        if (this.src()) audio.load();
      }
      const load = this.loadSource();
      if (!this.src() && !this.loadedSource && load) {
        const url = await load();
        if (this.revision !== token) return;
        this.loadedSource = url;
        audio.src = url;
      }
      if (!this.src() && !this.loadedSource) return;
      this.playback.claim(audio);
      await audio.play();
    } catch (error) {
      if (
        this.revision === token &&
        !(error instanceof DOMException && error.name === 'AbortError')
      )
        this.onError();
    } finally {
      if (this.revision === token) this.loading.set(false);
    }
  }

  update(): void {
    const audio = this.audio().nativeElement;
    this.cursor.set(audio.currentTime);
    this.actualDuration.set(
      Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0,
    );
    this.seekable.set(audio.seekable.length > 0 || this.actualDuration() > 0);
  }

  seek(event: Event): void {
    const audio = this.audio().nativeElement;
    const value = Number((event.target as HTMLInputElement).value);
    if (!Number.isFinite(value) || !this.seekable()) return;
    audio.currentTime = Math.min(this.total(), Math.max(0, value));
    this.update();
  }

  cycleRate(): void {
    const rates = [1, 1.5, 2, 0.75];
    const next = rates[(rates.indexOf(this.rate()) + 1) % rates.length]!;
    this.rate.set(next);
    this.audio().nativeElement.playbackRate = next;
  }

  onPlaying(): void {
    const audio = this.audio().nativeElement;
    if (audio.paused) return;
    this.playback.claim(audio);
    this.loading.set(false);
    this.playing.set(true);
  }

  onEnded(): void {
    this.playing.set(false);
    this.update();
    this.playback.release(this.audio().nativeElement);
  }

  onError(): void {
    if (!this.src() && !this.loadSource()) return;
    this.playing.set(false);
    this.loading.set(false);
    this.failed.set(true);
    this.playback.release(this.audio().nativeElement);
  }

  ngOnDestroy(): void {
    this.revision++;
    const audio = this.audio().nativeElement;
    this.playback.release(audio);
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }
}
