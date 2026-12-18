import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import VoiceNoteRecorderService, { rmsPeaks } from './voice-note-recorder.service';

describe('DM voice recording', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('retains real transient peaks and never fills silent samples with fake activity', () => {
    expect(rmsPeaks([], 48)).toEqual([]);
    expect(rmsPeaks([0, 0, 0, 0], 2)).toEqual([0, 0]);
    expect(rmsPeaks([0, 30, 0, 0, 50, 0], 2)).toEqual([30, 50]);
  });

  it.each([650, 120_000])(
    'retains the recorded draft and releases microphone tracks at %sms',
    async (durationMs) => {
      vi.useFakeTimers();
      const stopTrack = vi.fn(),
        disconnect = vi.fn(),
        connect = vi.fn(),
        close = vi.fn().mockResolvedValue(undefined);
      const analyser = {
        fftSize: 0,
        getFloatTimeDomainData: vi.fn((samples: Float32Array) => samples.fill(0.125)),
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
      vi.stubGlobal('navigator', {
        mediaDevices: {
          getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [{ stop: stopTrack }] }),
        },
      });
      vi.stubGlobal(
        'AudioContext',
        class {
          createAnalyser() {
            return analyser;
          }
          createMediaStreamSource() {
            return { connect, disconnect };
          }
          resume() {
            return Promise.resolve();
          }
          close = close;
        },
      );
      vi.stubGlobal(
        'MediaRecorder',
        class {
          static isTypeSupported() {
            return true;
          }
          readonly mimeType = 'audio/ogg;codecs=opus';
          state = 'inactive';
          ondataavailable?: ((e: { data: Blob }) => void) | null;
          onstop?: (() => void) | null;
          start() {
            this.state = 'recording';
          }
          stop() {
            this.state = 'inactive';
            setTimeout(() => {
              this.ondataavailable?.({ data: new Blob(['recorded sound']) });
              this.onstop?.();
            }, 0);
          }
        },
      );
      const service = TestBed.inject(VoiceNoteRecorderService);
      await service.start();
      await vi.advanceTimersByTimeAsync(durationMs);
      expect(connect).toHaveBeenCalledExactlyOnceWith(analyser);
      expect(analyser.connect).not.toHaveBeenCalled();
      expect(service.livePeaks()).toEqual(Array(durationMs === 650 ? 4 : 48).fill(40));
      if (durationMs === 120_000) expect(service.state()).toBe('stopping');
      const pending = service.stop();
      expect(stopTrack).toHaveBeenCalledOnce();
      expect(close).toHaveBeenCalledOnce();
      await vi.advanceTimersByTimeAsync(1);
      expect(await pending).toMatchObject({
        contentType: 'audio/ogg',
        durationMs,
        waveform: Array(durationMs === 650 ? 4 : 48).fill(40),
      });
      expect(service.draft()).not.toBeNull();
      service.cancel();
      expect(service.draft()).toBeNull();
    },
  );

  it('tears down media when a permission request resolves after cancellation', async () => {
    let grant!: (stream: unknown) => void;
    vi.stubGlobal(
      'MediaRecorder',
      class {
        static isTypeSupported() {
          return true;
        }
      },
    );
    vi.stubGlobal('navigator', {
      mediaDevices: {
        getUserMedia: () =>
          new Promise((resolve) => {
            grant = resolve;
          }),
      },
    });
    const stop = vi.fn();
    const service = TestBed.inject(VoiceNoteRecorderService);
    const pending = service.start();
    service.cancel();
    grant({ getTracks: () => [{ stop }] });
    await pending;
    expect(stop).toHaveBeenCalledOnce();
    expect(service.state()).toBe('idle');
    expect(service.draft()).toBeNull();
  });
});
