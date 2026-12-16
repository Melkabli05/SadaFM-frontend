import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  OnDestroy,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { VoicePlayer, voiceTime } from './voice-player';

export interface VoiceDraft {
  readonly recording: Blob;
  readonly durationMs: number;
  readonly waveform: readonly number[];
}

const formats = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'] as const;

export function isVoiceRecordingSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== 'undefined' &&
    formats.some((format) => MediaRecorder.isTypeSupported(format))
  );
}

@Component({
  selector: 'app-voice-recorder',
  imports: [MatIconModule, VoicePlayer],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:visibilitychange)': 'visibilityChanged()' },
  template: `
    <div class="recorder" [class.preview]="draft()">
      @if (draft(); as preview) {
        <div
          #previewFocus
          class="preview-focus"
          role="group"
          aria-label="Voice message preview"
          tabindex="-1"
        >
          <app-voice-player
            [src]="previewUrl()"
            [durationMs]="preview.durationMs"
            [waveform]="preview.waveform"
          />
        </div>
        <button
          type="button"
          class="discard"
          aria-label="Discard voice message"
          [disabled]="sending()"
          (click)="dismiss()"
        >
          <mat-icon aria-hidden="true">delete_outline</mat-icon>
        </button>
        <button
          type="button"
          class="primary"
          [disabled]="sending() || !(maySend() ?? mayRecord())"
          aria-label="Send voice message"
          (click)="submit(preview)"
        >
          <mat-icon aria-hidden="true">arrow_upward</mat-icon>
        </button>
      } @else {
        <button
          #cancel
          type="button"
          class="discard"
          aria-label="Cancel recording"
          (click)="dismiss()"
        >
          <mat-icon aria-hidden="true">delete_outline</mat-icon>
        </button>
        @if (state() === 'recording' || state() === 'stopping') {
          <span class="time" aria-label="Recording duration" dir="ltr">{{ duration() }}</span>
          <div class="wave" aria-hidden="true" dir="ltr">
            @for (level of levels(); track $index) {
              <span [style.height.%]="level"></span>
            }
          </div>
          <button
            #stopOrRetry
            type="button"
            class="primary is-stop"
            aria-label="Stop recording"
            [disabled]="state() === 'stopping'"
            (click)="stop()"
          >
            <mat-icon aria-hidden="true">stop</mat-icon>
          </button>
        } @else if (state() === 'error') {
          <button
            #stopOrRetry
            type="button"
            class="primary"
            aria-label="Try recording again"
            [disabled]="!mayRecord()"
            (click)="start()"
          >
            <mat-icon aria-hidden="true">refresh</mat-icon>
          </button>
        }
      }
      <span class="status" [class.sr-only]="!showStatus()" role="status" aria-atomic="true">
        {{ announcement() }}
      </span>
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
    }
    .recorder {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--sp-xs);
      padding: var(--sp-xs);
      padding-inline-end: var(--voice-recorder-inline-end, var(--sp-xs));
      border-radius: var(--r-l-max, var(--r-xl));
      background: var(--mat-sys-surface-container);
      color: var(--mat-sys-on-surface);
    }
    @media (prefers-reduced-motion: no-preference) {
      @starting-style {
        .recorder {
          opacity: 0;
        }
        .primary.is-stop {
          border-radius: var(--r-full);
        }
      }
      .primary.is-stop {
        transition: border-radius var(--motion-standard) var(--motion-standard-easing);
      }
      .recorder {
        transition:
          opacity var(--motion-standard) var(--motion-standard-easing),
          background-color var(--motion-effects) var(--motion-standard-easing);
      }
      button mat-icon {
        transition: scale var(--motion-fast) var(--motion-standard-easing);
      }
      button:active:not(:disabled) mat-icon {
        scale: 0.9;
      }
    }
    .preview {
      background: var(--mat-sys-surface-container-high);
    }
    .preview-focus {
      flex: 1 1 8rem;
      min-inline-size: 0;
    }
    .preview-focus:focus-visible {
      outline: 2px solid var(--focus-ring);
      outline-offset: 2px;
      border-radius: var(--r-m);
    }
    button {
      display: grid;
      place-items: center;
      inline-size: var(--touch-min);
      block-size: var(--touch-min);
      flex: none;
      border: 0;
      border-radius: var(--r-full);
      cursor: pointer;
    }
    .primary {
      border-radius: var(--r-m);
      background: var(--mat-sys-primary);
      color: var(--mat-sys-on-primary);
    }
    .discard {
      background: transparent;
      color: inherit;
    }
    .primary:disabled {
      background: var(--mat-sys-surface-container-high);
      color: var(--mat-sys-on-surface-variant);
    }
    button:disabled {
      cursor: default;
    }
    button:focus-visible {
      outline: 2px solid currentColor;
      outline-offset: 2px;
    }
    .time {
      display: inline-flex;
      align-items: center;
      gap: var(--sp-xs);
      font-size: 0.8rem;
      color: var(--mat-sys-error);
      font-variant-numeric: tabular-nums;
    }
    .time::before {
      content: '';
      inline-size: 0.5rem;
      block-size: 0.5rem;
      border-radius: var(--r-full);
      background: currentColor;
    }
    .status {
      flex: 1;
      min-inline-size: 0;
      font-size: 0.85rem;
    }
    .status:not(.sr-only) {
      order: 1;
    }
    .primary {
      order: 2;
    }
    .wave {
      flex: 1;
      display: flex;
      gap: var(--sp-xxs);
      align-items: center;
      block-size: 1.5rem;
      justify-content: center;
      min-inline-size: 20px;
    }
    .wave span {
      flex: 1;
      min-inline-size: 1px;
      max-inline-size: 4px;
      border-radius: var(--r-full);
      background: var(--mat-sys-primary);
    }
  `,
})
export class VoiceRecorder implements OnDestroy {
  readonly mayRecord = input(false);
  readonly maySend = input<boolean | null>(null);
  readonly initialDraft = input<VoiceDraft | null>(null);
  readonly draftReady = output<VoiceDraft>();
  readonly sending = input(false);
  readonly maxDurationMs = input(60_000);
  readonly maxBytes = input(2_000_000);
  readonly sendVoice = output<VoiceDraft>();
  readonly closed = output<void>();

  readonly state = signal<'requesting' | 'recording' | 'stopping' | 'preview' | 'error'>(
    'requesting',
  );
  readonly draft = signal<VoiceDraft | null>(null);
  readonly previewUrl = signal<string | null>(null);
  readonly error = signal('');
  readonly showStatus = computed(() => this.state() === 'requesting' || this.state() === 'error');
  readonly announcement = computed(() => {
    switch (this.state()) {
      case 'requesting':
        return 'Starting microphone…';
      case 'recording':
        return 'Recording started.';
      case 'stopping':
        return '';
      case 'preview':
        return this.sending() ? 'Sending voice message…' : 'Recording ready to review.';
      case 'error':
        return this.error();
    }
  });
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly cancelButton = viewChild<ElementRef<HTMLButtonElement>>('cancel');
  private readonly stopOrRetry = viewChild<ElementRef<HTMLButtonElement>>('stopOrRetry');
  private readonly previewFocus = viewChild<ElementRef<HTMLElement>>('previewFocus');
  readonly durationMs = signal(0);
  readonly duration = computed(() => voiceTime(this.durationMs() / 1000));
  private readonly live = signal<readonly number[]>([]);
  readonly levels = computed(() =>
    this.live()
      .slice(-28)
      .map((value) => Math.max(8, value * 100)),
  );

  private started = false;
  private destroyed = false;
  private generation = 0;
  private stream?: MediaStream;
  private media?: MediaRecorder;
  private context?: AudioContext;
  private ticker?: ReturnType<typeof setInterval>;
  private timer?: ReturnType<typeof setTimeout>;
  private beganAt = 0;
  private samples: number[] = [];
  private discarded = false;

  constructor() {
    effect(() => {
      if (!this.started) {
        this.started = true;
        const restored = this.initialDraft();
        if (restored) this.showPreview(restored);
        else void this.start();
      } else if (
        !this.mayRecord() &&
        ['requesting', 'recording', 'stopping'].includes(this.state())
      ) {
        this.fail('Leave the voice room to record privately.');
      }
    });
  }

  async start(): Promise<void> {
    if (this.destroyed) return;
    this.cleanup();
    if (!this.mayRecord() || this.maxBytes() <= 0 || this.maxDurationMs() <= 0) {
      this.fail('Leave the voice room to record privately.');
      return;
    }
    if (!isVoiceRecordingSupported()) {
      this.fail('Voice recording isn’t supported in this browser.');
      return;
    }
    const token = this.generation;
    this.state.set('requesting');
    this.moveFocus(() => this.cancelButton()?.nativeElement);
    this.durationMs.set(0);
    this.samples = [];
    this.live.set([]);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (token !== this.generation || !this.mayRecord()) {
        stream.getTracks().forEach((track) => track.stop());
        if (token === this.generation) this.fail('Leave the voice room to record privately.');
        return;
      }
      this.stream = stream;
      const mimeType = formats.find((value) => MediaRecorder.isTypeSupported(value));
      const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 64_000 });
      this.media = recorder;
      let analyser: AnalyserNode | undefined;
      try {
        this.context = new AudioContext();
        analyser = this.context.createAnalyser();
        this.context.createMediaStreamSource(stream).connect(analyser);
        void this.context.resume().catch(() => undefined);
      } catch {
        // Recording remains usable if waveform analysis is unavailable.
      }
      const chunks: Blob[] = [];
      let bytes = 0;
      recorder.ondataavailable = ({ data }) => {
        if (token !== this.generation || !data.size) return;
        bytes += data.size;
        if (bytes > this.maxBytes()) {
          this.fail('Voice message is too large. Try a shorter recording.');
          return;
        }
        chunks.push(data);
        if (bytes >= 0.9 * this.maxBytes()) this.stop();
      };
      recorder.onstop = () => {
        if (token !== this.generation) return;
        const ms = this.durationMs();
        const waveform = this.compactSamples();
        if (!this.mayRecord()) {
          this.fail('Leave the voice room to record privately.');
          return;
        }
        const blob = new Blob(chunks, { type: recorder.mimeType || mimeType });
        this.cleanup();
        if (!blob.size || !ms) {
          this.fail('No audio recorded. Try again.');
          return;
        }
        const draft = { recording: blob, durationMs: ms, waveform };
        this.showPreview(draft);
        this.moveFocus(() => this.previewFocus()?.nativeElement);
        this.draftReady.emit(draft);
      };
      recorder.onerror = () => {
        if (token === this.generation) this.fail('Couldn’t finish recording. Try again.');
      };
      for (const track of stream.getAudioTracks())
        track.addEventListener('ended', () => {
          if (token === this.generation && this.state() === 'recording') this.stop();
        });
      this.beganAt = performance.now();
      recorder.start(250);
      this.state.set('recording');
      this.moveFocus(() => this.stopOrRetry()?.nativeElement);
      const buffer = analyser ? new Uint8Array(analyser.fftSize) : undefined;
      this.ticker = setInterval(() => {
        if (!this.mayRecord()) {
          this.fail('Leave the voice room to record privately.');
          return;
        }
        this.refreshTime();
        if (!analyser || !buffer) return;
        analyser.getByteTimeDomainData(buffer);
        let energy = 0;
        for (const value of buffer) energy += ((value - 128) / 128) ** 2;
        const level = Math.min(1, Math.sqrt(energy / buffer.length) * 3);
        this.samples.push(level);
        this.live.set(this.samples.slice(-28));
      }, 100);
      this.timer = setTimeout(() => this.stop(), this.limit());
    } catch (reason) {
      if (token !== this.generation) return;
      this.fail(
        reason instanceof DOMException && reason.name === 'NotAllowedError'
          ? 'Allow microphone access to record.'
          : 'Couldn’t start recording. Try again.',
      );
    }
  }

  visibilityChanged(): void {
    if (document.visibilityState !== 'hidden') return;
    if (this.state() === 'recording') this.stop();
    else if (this.state() === 'requesting') this.fail('Recording paused when you left this tab.');
  }

  stop(): void {
    if (this.state() !== 'recording' || this.media?.state !== 'recording') return;
    this.refreshTime();
    this.clearTimers();
    this.state.set('stopping');
    this.media.stop();
    this.stream?.getTracks().forEach((track) => track.stop());
  }

  submit(draft: VoiceDraft): void {
    if (!this.sending() && (this.maySend() ?? this.mayRecord())) this.sendVoice.emit(draft);
  }

  dismiss(): void {
    if (this.sending() || this.discarded) return;
    this.discarded = true;
    this.ngOnDestroy();
    this.closed.emit();
  }

  ngOnDestroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.cleanup();
    const url = this.previewUrl();
    if (url) URL.revokeObjectURL(url);
    this.previewUrl.set(null);
    this.draft.set(null);
  }

  private showPreview(draft: VoiceDraft): void {
    const priorUrl = this.previewUrl();
    if (priorUrl) URL.revokeObjectURL(priorUrl);
    this.previewUrl.set(URL.createObjectURL(draft.recording));
    this.draft.set(draft);
    this.state.set('preview');
  }

  private compactSamples(): readonly number[] {
    const n = Math.min(32, this.samples.length);
    return Array.from({ length: n }, (_, i) => {
      const start = Math.floor((i * this.samples.length) / n);
      const end = Math.floor(((i + 1) * this.samples.length) / n);
      return Math.max(...this.samples.slice(start, end));
    });
  }

  private limit(): number {
    return this.maxDurationMs();
  }

  private refreshTime(): void {
    this.durationMs.set(Math.min(this.limit(), Math.round(performance.now() - this.beganAt)));
  }

  private fail(message: string): void {
    this.cleanup();
    this.error.set(message);
    this.state.set('error');
    this.moveFocus(() => {
      const retry = this.stopOrRetry()?.nativeElement;
      return retry && !retry.disabled ? retry : this.cancelButton()?.nativeElement;
    });
  }

  private moveFocus(target: () => HTMLElement | undefined): void {
    // Replace focus lost during a recorder transition, but don't pull someone
    // back if they moved to a different control while permission was pending.
    afterNextRender(
      () => {
        const current = this.host.nativeElement.ownerDocument.activeElement;
        if (
          current === this.host.nativeElement.ownerDocument.body ||
          this.host.nativeElement.contains(current)
        ) {
          target()?.focus({ preventScroll: true });
        }
      },
      { injector: this.injector },
    );
  }

  private clearTimers(): void {
    clearInterval(this.ticker);
    clearTimeout(this.timer);
  }

  private cleanup(): void {
    this.generation++;
    this.clearTimers();
    if (this.media) {
      this.media.onstop = this.media.onerror = this.media.ondataavailable = null;
      if (this.media.state !== 'inactive') this.media.stop();
    }
    this.media = undefined;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = undefined;
    if (this.context) void this.context.close().catch(() => undefined);
    this.context = undefined;
  }
}
