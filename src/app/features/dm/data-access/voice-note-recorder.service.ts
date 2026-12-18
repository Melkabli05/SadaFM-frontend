import { DestroyRef, inject, Service, signal } from '@angular/core';
import { DM_LIMITS, VOICE_RECORDING_TYPES } from '../constants/dm.constants';
import type { RecordedVoiceNote } from '../models/dm.models';

export function rmsPeaks(samples: readonly number[], max: number): readonly number[] {
  const buckets = Math.min(samples.length, max);
  return Array.from({ length: buckets }, (_, i) => {
    const from = Math.floor((i * samples.length) / buckets);
    const to = Math.floor(((i + 1) * samples.length) / buckets);
    return Math.max(0, ...samples.slice(from, to));
  });
}

@Service()
export default class VoiceNoteRecorderService {
  private readonly status = signal<'idle' | 'requesting' | 'recording' | 'stopping'>('idle');
  private readonly elapsed = signal(0);
  private readonly peaks = signal<readonly number[]>([]);
  private readonly note = signal<RecordedVoiceNote | null>(null);
  private readonly failure = signal<string | null>(null);
  private generation = 0;
  private stream?: MediaStream;
  private context?: AudioContext;
  private source?: MediaStreamAudioSourceNode;
  private analyser?: AnalyserNode;
  private media?: MediaRecorder;
  private ticker?: ReturnType<typeof setInterval>;
  private limitTimer?: ReturnType<typeof setTimeout>;
  private stopTimer?: ReturnType<typeof setTimeout>;
  private started = 0;
  private finish?: (note: RecordedVoiceNote | null) => void;
  private stopped?: Promise<RecordedVoiceNote | null>;

  readonly state = this.status.asReadonly();
  readonly elapsedMs = this.elapsed.asReadonly();
  readonly livePeaks = this.peaks.asReadonly();
  readonly draft = this.note.asReadonly();
  readonly error = this.failure.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.cancel());
  }

  async start(): Promise<void> {
    if (this.status() !== 'idle') return;
    this.note.set(null);
    this.failure.set(null);
    this.elapsed.set(0);
    this.peaks.set([]);
    const mimeType =
      typeof MediaRecorder !== 'undefined'
        ? VOICE_RECORDING_TYPES.find((type) => MediaRecorder.isTypeSupported(type))
        : undefined;
    if (!mimeType || typeof navigator === 'undefined' || !navigator.mediaDevices) {
      this.failure.set('Voice recording isn’t supported in this browser.');
      return;
    }
    const generation = ++this.generation;
    this.status.set('requesting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (generation !== this.generation) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      this.stream = stream;
      const ctx = (this.context = new AudioContext());
      const analyser = (this.analyser = ctx.createAnalyser());
      analyser.fftSize = 256;
      this.source = ctx.createMediaStreamSource(stream);
      this.source.connect(analyser); // Local metering only. Never connect to destination.
      void ctx.resume().catch(() => undefined);
      const buffer = new Float32Array(analyser.fftSize);
      const chunks: Blob[] = [];
      const samples: number[] = [];
      const recorder = (this.media = new MediaRecorder(stream, {
        mimeType,
        audioBitsPerSecond: 32_000,
      }));
      let bytes = 0;
      let end = 0;
      this.stopped = new Promise((resolve) => {
        this.finish = resolve;
      });
      recorder.ondataavailable = ({ data }) => {
        if (generation !== this.generation || !data.size) return;
        bytes += data.size;
        if (bytes > DM_LIMITS.maxVoiceBytes) {
          this.fail('Recording is too large.');
          return;
        }
        chunks.push(data);
      };
      recorder.onerror = () => {
        if (generation === this.generation) this.fail('Couldn’t finish recording.');
      };
      recorder.onstop = () => {
        if (generation !== this.generation) return;
        const durationMs = Math.round(
          Math.min(DM_LIMITS.maxVoiceDurationMs, (end || performance.now()) - this.started),
        );
        const contentType = (recorder.mimeType || mimeType).split(';', 1)[0]!;
        const blob = new Blob(chunks, { type: contentType });
        const note =
          durationMs >= DM_LIMITS.minVoiceDurationMs &&
          blob.size &&
          VOICE_RECORDING_TYPES.some((type) => type.split(';', 1)[0] === contentType)
            ? {
                blob,
                contentType,
                durationMs,
                waveform: rmsPeaks(samples, DM_LIMITS.maxWaveformPeaks),
              }
            : null;
        this.note.set(note);
        if (!note) this.failure.set('No audio recorded. Try a longer recording.');
        this.cleanup(note);
      };
      this.started = performance.now();
      recorder.start(250);
      this.status.set('recording');
      this.ticker = setInterval(() => {
        if (generation !== this.generation || this.status() !== 'recording') return;
        analyser.getFloatTimeDomainData(buffer);
        let squares = 0;
        for (const sample of buffer) squares += sample * sample;
        samples.push(Math.min(100, Math.round(Math.sqrt(squares / buffer.length) * 320)));
        this.elapsed.set(Math.round(performance.now() - this.started));
        this.peaks.set(rmsPeaks(samples, DM_LIMITS.maxWaveformPeaks));
      }, 150);
      this.limitTimer = setTimeout(() => void this.stop(), DM_LIMITS.maxVoiceDurationMs);
      // Remember the time the stop was requested, not when the browser delivers the final chunk.
      this.recordStopTime = () => {
        end = performance.now();
      };
    } catch {
      if (generation === this.generation) this.fail('Couldn’t start your microphone.');
    }
  }

  private recordStopTime?: () => void;

  stop(): Promise<RecordedVoiceNote | null> {
    const result = this.stopped;
    if (this.status() === 'requesting') {
      this.cancel();
      return Promise.resolve(null);
    }
    if (!result || !this.media) return Promise.resolve(this.note());
    if (this.status() === 'recording') {
      this.status.set('stopping');
      this.recordStopTime?.();
      clearInterval(this.ticker);
      clearTimeout(this.limitTimer);
      this.stopTimer = setTimeout(() => this.fail('Couldn’t finish recording.'), 3000);
      try {
        this.media.stop();
      } catch {
        this.fail('Couldn’t finish recording.');
      }
      this.stopCapture();
    }
    return result;
  }

  discard(): void {
    this.note.set(null);
  }
  cancel(): void {
    this.note.set(null);
    this.failure.set(null);
    this.cleanup(null);
  }

  private fail(message: string): void {
    this.failure.set(message);
    this.cleanup(null);
  }

  private stopCapture(): void {
    this.source?.disconnect();
    this.analyser?.disconnect();
    this.source = undefined;
    this.analyser = undefined;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = undefined;
    if (this.context) void this.context.close().catch(() => undefined);
    this.context = undefined;
  }

  private cleanup(note: RecordedVoiceNote | null): void {
    this.generation++;
    clearInterval(this.ticker);
    clearTimeout(this.limitTimer);
    clearTimeout(this.stopTimer);
    if (this.media) {
      this.media.ondataavailable = null;
      this.media.onstop = null;
      this.media.onerror = null;
      if (this.media.state !== 'inactive') {
        try {
          this.media.stop();
        } catch {
          /* Tracks still need cleanup on an invalid recorder state. */
        }
      }
    }
    this.stopCapture();
    this.media = undefined;
    this.recordStopTime = undefined;
    this.finish?.(note);
    this.finish = undefined;
    this.stopped = undefined;
    this.status.set('idle');
    this.elapsed.set(0);
    this.peaks.set([]);
  }
}
