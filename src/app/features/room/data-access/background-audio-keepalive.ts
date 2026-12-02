/**
 * Builds a tiny valid 8-bit mono PCM silent WAV data URI (100ms of 0x80 digital silence).
 * Looped behind WebRTC remote playback so mobile Safari/iOS doesn't suspend the audio
 * session during quiet pauses between speakers while backgrounded or screen-locked.
 */
export function createSilentWavDataUrl(): string {
  const sampleRate = 8000;
  const numSamples = 800; // 100ms
  const dataSize = numSamples;
  const totalSize = 44 + dataSize;
  const buffer = new Uint8Array(totalSize);
  const view = new DataView(buffer.buffer);

  const writeAscii = (offset: number, text: string): void => {
    for (let i = 0; i < text.length; i++) {
      buffer[offset + i] = text.charCodeAt(i);
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true); // byte rate
  view.setUint16(32, 1, true); // block align
  view.setUint16(34, 8, true); // 8-bit unsigned PCM
  writeAscii(36, 'data');
  view.setUint32(40, dataSize, true);
  buffer.fill(0x80, 44);

  let binary = '';
  for (const byte of buffer) {
    binary += String.fromCharCode(byte);
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

export interface BackgroundAudioKeepAlive {
  start(): void;
  pause(): void;
  setSinkId(deviceId: string): Promise<void>;
  dispose(): void;
}

const SILENT_WAV_DATA_URL = createSilentWavDataUrl();

export function createBackgroundAudioKeepAlive(host: HTMLElement): BackgroundAudioKeepAlive {
  let element: HTMLAudioElement | null = null;
  let disposed = false;

  const ensureElement = (): HTMLAudioElement | null => {
    if (disposed || typeof document === 'undefined') return null;
    if (element) return element;
    const audio = document.createElement('audio');
    audio.src = SILENT_WAV_DATA_URL;
    audio.loop = true;
    audio.volume = 0.01;
    audio.setAttribute('playsinline', '');
    audio.setAttribute('data-sadafm-keepalive', 'true');
    host.append(audio);
    element = audio;
    return audio;
  };

  return {
    start(): void {
      const audio = ensureElement();
      if (!audio) return;
      if (audio.paused) {
        void audio.play().catch(() => undefined);
      }
    },
    pause(): void {
      if (!element) return;
      if (!element.paused) {
        element.pause();
      }
    },
    async setSinkId(deviceId: string): Promise<void> {
      if (!element || typeof element.setSinkId !== 'function') return;
      try {
        await element.setSinkId(deviceId);
      } catch {
        /* Ignore sink switch failures on silent keep-alive element. */
      }
    },
    dispose(): void {
      disposed = true;
      if (!element) return;
      try {
        element.pause();
        element.removeAttribute('src');
        element.load();
      } catch {
        /* Ignore media teardown errors. */
      }
      element.remove();
      element = null;
    },
  };
}
