import { PLATFORM_ID, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LiveKitAudioEngine } from '../data-access/livekit-audio-engine';
import { RoomSoundEffects } from './room-sound-effects.service';

interface FakeGain {
  readonly setValueAtTime: ReturnType<typeof vi.fn>;
  readonly cancelScheduledValues: ReturnType<typeof vi.fn>;
  readonly setTargetAtTime: ReturnType<typeof vi.fn>;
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
      cancelScheduledValues: vi.fn(),
      setTargetAtTime: vi.fn(),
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
  const speakingIds = signal<readonly string[]>([]);
  const originalAudioContext = Object.getOwnPropertyDescriptor(window, 'AudioContext');
  const originalVisibilityState = Object.getOwnPropertyDescriptor(document, 'visibilityState');

  beforeEach(() => {
    FakeAudioContext.instances = [];
    speakingIds.set([]);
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
        { provide: LiveKitAudioEngine, useValue: { speakingIds } },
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

  function unlockGameAudio(): void {
    window.dispatchEvent(new Event('pointerdown'));
    TestBed.tick();
  }

  it('keeps game cues short and prevents them from stacking', async () => {
    const service = createService();
    unlockGameAudio();
    service.playAnswerCorrect();
    const context = audioContext();
    await vi.waitFor(() => expect(context.sources).toHaveLength(1));
    expect(context.sources[0]?.start).toHaveBeenCalledWith(0, 0, 0.62);
    expect(context.gains[1]?.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0, 0.62);
    expect(context.gains[1]?.connect).toHaveBeenCalledWith(context.gains[0]);

    service.playYourStoryTurn();
    expect(fetch).toHaveBeenCalledTimes(1);
    context.currentTime = 1;
    service.playYourStoryTurn();
    await vi.waitFor(() => expect(context.sources).toHaveLength(2));
    expect(context.sources[1]?.start).toHaveBeenCalledWith(1, 0, 0.48);
    expect(fetch).toHaveBeenLastCalledWith('/assets/audio/story-turn.mp3', {
      cache: 'force-cache',
    });
  });

  it('ducks the game bus during speech and preserves the separate hand-raise level', async () => {
    const service = createService();
    unlockGameAudio();
    const context = audioContext();
    expect(context.gains[0]?.gain.setValueAtTime).toHaveBeenCalledWith(0.72, 0);
    speakingIds.set(['speaker']);
    TestBed.tick();
    expect(context.gains[0]?.gain.setTargetAtTime).toHaveBeenLastCalledWith(0.21, 0, 0.018);

    service.playHandRaise();
    await vi.waitFor(() => expect(context.sources).toHaveLength(1));
    expect(context.gains[1]?.gain.setValueAtTime).toHaveBeenCalledWith(0.25, 0);
    expect(context.gains[1]?.connect).toHaveBeenCalledWith(context.destination);
    speakingIds.set([]);
    TestBed.tick();
    expect(context.gains[0]?.gain.setTargetAtTime).toHaveBeenLastCalledWith(0.72, 0, 0.18);
  });

  it('does not fetch or replay a game cue from before audio unlock', () => {
    const service = createService();
    service.playAnswerCorrect();
    unlockGameAudio();
    expect(fetch).not.toHaveBeenCalled();
    expect(audioContext().sources).toHaveLength(0);
  });

  it('drops a stale cue if loading takes too long', async () => {
    const service = createService();
    unlockGameAudio();
    const time = vi.spyOn(performance, 'now').mockReturnValue(0);
    try {
      service.playAnswerCorrect();
      time.mockReturnValue(800);
      await vi.waitFor(() => expect(audioContext().decodeAudioData).toHaveBeenCalled());
      expect(audioContext().sources).toHaveLength(0);
    } finally {
      time.mockRestore();
    }
  });

  it('removes browser listeners and closes its audio context on destroy', async () => {
    const addWindowListener = vi.spyOn(window, 'addEventListener');
    const removeWindowListener = vi.spyOn(window, 'removeEventListener');
    const addDocumentListener = vi.spyOn(document, 'addEventListener');
    const removeDocumentListener = vi.spyOn(document, 'removeEventListener');
    const service = createService();
    service.playHandRaise();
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
