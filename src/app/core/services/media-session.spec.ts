import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { MediaSessionService } from './media-session';

describe('MediaSessionService', () => {
  const originalMediaSession = Object.getOwnPropertyDescriptor(
    navigator,
    'mediaSession',
  );
  const originalMediaMetadata = globalThis.MediaMetadata;

  afterEach(() => {
    if (originalMediaSession) {
      Object.defineProperty(navigator, 'mediaSession', originalMediaSession);
    } else {
      Reflect.deleteProperty(navigator, 'mediaSession');
    }
    globalThis.MediaMetadata = originalMediaMetadata;
    vi.restoreAllMocks();
  });

  it('registers handlers, tolerates unsupported actions, updates mic state, and cleans up', () => {
    const handlers = new Map<string, MediaSessionActionHandler | null>();
    const setActionHandler = vi.fn(
      (action: string, handler: MediaSessionActionHandler | null) => {
        if (action === 'hangup') {
          throw new TypeError('Unsupported action: hangup');
        }
        handlers.set(action, handler);
      },
    );
    const setMicrophoneActive = vi.fn().mockResolvedValue(undefined);
    const fakeSession = {
      metadata: null as MediaMetadata | null,
      playbackState: 'none' as MediaSessionPlaybackState,
      setActionHandler,
      setMicrophoneActive,
    };

    Object.defineProperty(navigator, 'mediaSession', {
      configurable: true,
      value: fakeSession,
    });
    globalThis.MediaMetadata = class MockMediaMetadata {
      title: string;
      artist: string;
      album: string;
      artwork: readonly MediaImage[];
      constructor(init: MediaMetadataInit = {}) {
        this.title = init.title ?? '';
        this.artist = init.artist ?? '';
        this.album = init.album ?? '';
        this.artwork = init.artwork ?? [];
      }
    } as unknown as typeof MediaMetadata;

    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    const service = TestBed.inject(MediaSessionService);

    const onToggleMic = vi.fn();
    const onHangUp = vi.fn();
    const onTogglePlayback = vi.fn();

    expect(() =>
      service.activate({
        title: 'Japanese Practice',
        hostName: 'Kenji',
        onToggleMic,
        onHangUp,
        onTogglePlayback,
      }),
    ).not.toThrow();

    expect(service.active()).toBe(true);
    expect(fakeSession.playbackState).toBe('playing');
    expect(fakeSession.metadata?.title).toBe('Japanese Practice');
    expect(fakeSession.metadata?.artist).toBe('Kenji');

    handlers.get('togglemicrophone')?.({
      action: 'play',
    } as MediaSessionActionDetails);
    expect(onToggleMic).toHaveBeenCalledTimes(1);

    handlers.get('pause')?.({ action: 'pause' } as MediaSessionActionDetails);
    expect(onTogglePlayback).toHaveBeenCalledTimes(1);

    service.updateMicrophoneState(true, true);
    expect(setMicrophoneActive).toHaveBeenCalledWith(true);

    service.updateMicrophoneState(true, false);
    expect(setMicrophoneActive).toHaveBeenCalledWith(false);

    service.deactivate();
    expect(service.active()).toBe(false);
    expect(fakeSession.metadata).toBeNull();
    expect(fakeSession.playbackState).toBe('none');
    expect(handlers.get('togglemicrophone')).toBeNull();
  });
});
