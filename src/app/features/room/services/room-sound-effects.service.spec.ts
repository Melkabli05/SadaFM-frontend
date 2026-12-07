import { PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RoomSoundEffects } from './room-sound-effects.service';

interface FakeGain {
  readonly setValueAtTime: ReturnType<typeof vi.fn>;
  readonly linearRampToValueAtTime: ReturnType<typeof vi.fn>;
}

interface FakeAudioParam {
  readonly setValueAtTime: ReturnType<typeof vi.fn>;
}

interface FakeSoundSource {
  buffer: { duration: number } | null;
  readonly connect: ReturnType<typeof vi.fn>;
  readonly start: ReturnType<typeof vi.fn>;
}

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];

  state: 'running' | 'suspended' | 'closed' = 'running';
  currentTime = 0;
  readonly destination = {};
  readonly gains: { gain: FakeGain; connect: ReturnType<typeof vi.fn> }[] = [];
  readonly sources: FakeSoundSource[] = [];
  readonly compressors: {
    threshold: FakeAudioParam;
    knee: FakeAudioParam;
    ratio: FakeAudioParam;
    attack: FakeAudioParam;
    release: FakeAudioParam;
    connect: ReturnType<typeof vi.fn>;
  }[] = [];
  readonly decodeAudioData = vi.fn(async () => ({ duration: 4 }));
  readonly resume = vi.fn(async () => {
    this.state = 'running';
  });
  readonly close = vi.fn(async () => {
    this.state = 'closed';
  });

  constructor() {
    FakeAudioContext.instances.push(this);
  }

  createGain() {
    const gain = {
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
    };
    const node = { gain, connect: vi.fn() };
    this.gains.push(node);
    return node;
  }

  createDynamicsCompressor() {
    const compressor = {
      threshold: { setValueAtTime: vi.fn() },
      knee: { setValueAtTime: vi.fn() },
      ratio: { setValueAtTime: vi.fn() },
      attack: { setValueAtTime: vi.fn() },
      release: { setValueAtTime: vi.fn() },
      connect: vi.fn(),
    };
    this.compressors.push(compressor);
    return compressor;
  }

  createBufferSource() {
    const buffer: { duration: number } | null = null;
    const source = { buffer, connect: vi.fn(), start: vi.fn() };
    this.sources.push(source);
    return source;
  }
}

describe('RoomSoundEffects', () => {
  const originalAudioContext = Object.getOwnPropertyDescriptor(window, 'AudioContext');
  const originalVisibilityState = Object.getOwnPropertyDescriptor(document, 'visibilityState');

  beforeEach(() => {
    FakeAudioContext.instances = [];
    Object.defineProperty(window, 'AudioContext', {
      configurable: true,
      value: FakeAudioContext,
    });
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        arrayBuffer: async () => new ArrayBuffer(8),
      })),
    );
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
    if (originalAudioContext) {
      Object.defineProperty(window, 'AudioContext', originalAudioContext);
    } else {
      Reflect.deleteProperty(window, 'AudioContext');
    }
    if (originalVisibilityState) {
      Object.defineProperty(document, 'visibilityState', originalVisibilityState);
    } else {
      Reflect.deleteProperty(document, 'visibilityState');
    }
  });

  function createService(): RoomSoundEffects {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: PLATFORM_ID, useValue: 'browser' },
        RoomSoundEffects,
      ],
    });
    return TestBed.inject(RoomSoundEffects);
  }

  function audioContext(): FakeAudioContext {
    const context = FakeAudioContext.instances[0];
    if (!context) throw new Error('Audio context was not created');
    return context;
  }

  it('plays the next-question cue through the shared output chain', async () => {
    const service = createService();
    service.playNewRound();

    await vi.waitFor(() => expect(audioContext().sources).toHaveLength(1));

    expect(fetch).toHaveBeenCalledWith('/assets/audio/round-start.mp3', {
      cache: 'force-cache',
    });
    expect(audioContext().sources[0]?.start).toHaveBeenCalledWith(0, 0, 4);
    expect(audioContext().gains[0]?.connect).toHaveBeenCalledWith(audioContext().compressors[0]);
    expect(audioContext().compressors[0]?.connect).toHaveBeenCalledWith(audioContext().destination);
    expect(audioContext().gains[1]?.connect).toHaveBeenCalledWith(audioContext().gains[0]);
    expect(audioContext().gains[0]?.gain.setValueAtTime).toHaveBeenCalledWith(0.5, 0);
    expect(audioContext().gains[1]?.gain.setValueAtTime).toHaveBeenCalledWith(0.35, 0);
  });

  it('uses the solo celebration and timed group applause for standings', async () => {
    const service = createService();
    service.playGamificationResults(1);
    await vi.waitFor(() => expect(audioContext().sources).toHaveLength(1));

    service.playGamificationResults(2);
    await vi.waitFor(() => expect(audioContext().sources).toHaveLength(2));

    expect(fetch).toHaveBeenNthCalledWith(1, '/assets/audio/gamification-results-celebration.mp3', {
      cache: 'force-cache',
    });
    expect(fetch).toHaveBeenNthCalledWith(2, '/assets/audio/standings-applause.mp3', {
      cache: 'force-cache',
    });
    expect(audioContext().gains[1]?.gain.setValueAtTime).toHaveBeenCalledWith(0.65, 0);
    expect(audioContext().gains[2]?.gain.setValueAtTime).toHaveBeenCalledWith(0.6, 0);
    expect(audioContext().sources[1]?.start).toHaveBeenCalledWith(0, 0, 2.4);
    expect(audioContext().gains[2]?.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0, 2.4);
  });

  it('removes browser listeners and closes its audio context on destroy', async () => {
    const addWindowListener = vi.spyOn(window, 'addEventListener');
    const removeWindowListener = vi.spyOn(window, 'removeEventListener');
    const addDocumentListener = vi.spyOn(document, 'addEventListener');
    const removeDocumentListener = vi.spyOn(document, 'removeEventListener');
    const service = createService();
    service.playNewRound();
    await vi.waitFor(() => expect(audioContext().sources).toHaveLength(1));

    const pointerDown = addWindowListener.mock.calls.find(([type]) => type === 'pointerdown');
    const keyDown = addWindowListener.mock.calls.find(([type]) => type === 'keydown');
    const visibilityChange = addDocumentListener.mock.calls.find(
      ([type]) => type === 'visibilitychange',
    );
    expect(pointerDown).toBeDefined();
    expect(keyDown).toBeDefined();
    expect(visibilityChange).toBeDefined();

    TestBed.resetTestingModule();

    expect(removeWindowListener).toHaveBeenCalledWith('pointerdown', pointerDown?.[1], true);
    expect(removeWindowListener).toHaveBeenCalledWith('keydown', keyDown?.[1], true);
    expect(removeDocumentListener).toHaveBeenCalledWith('visibilitychange', visibilityChange?.[1]);
    expect(audioContext().close).toHaveBeenCalledOnce();
  });
});
