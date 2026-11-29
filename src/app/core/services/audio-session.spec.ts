import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import type {
  BrowserAudioSession,
  BrowserAudioSessionState,
  BrowserAudioSessionType,
} from '../types/browser-media';
import { AudioSessionService } from './audio-session';

class FakeAudioSession extends EventTarget implements BrowserAudioSession {
  type: BrowserAudioSessionType = 'auto';
  state: BrowserAudioSessionState = 'inactive';
}

describe('AudioSessionService', () => {
  const originalAudioSession = Object.getOwnPropertyDescriptor(
    navigator,
    'audioSession',
  );

  afterEach(() => {
    if (originalAudioSession) {
      Object.defineProperty(navigator, 'audioSession', originalAudioSession);
    } else {
      Reflect.deleteProperty(navigator, 'audioSession');
    }
    vi.restoreAllMocks();
  });

  it('sets play-and-record when supported, tracks interruptions, and resets to auto', () => {
    const fakeSession = new FakeAudioSession();
    Object.defineProperty(navigator, 'audioSession', {
      configurable: true,
      value: fakeSession,
    });

    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    const service = TestBed.inject(AudioSessionService);

    expect(service.supported).toBe(true);

    fakeSession.state = 'active';
    service.activate();
    expect(fakeSession.type).toBe('play-and-record');
    expect(service.sessionState()).toBe('active');
    expect(service.interrupted()).toBe(false);

    fakeSession.state = 'interrupted';
    fakeSession.dispatchEvent(new Event('statechange'));
    expect(service.sessionState()).toBe('interrupted');
    expect(service.interrupted()).toBe(true);

    fakeSession.state = 'inactive';
    service.deactivate();
    expect(fakeSession.type).toBe('auto');
    expect(service.interrupted()).toBe(false);
  });

  it('degrades gracefully when navigator.audioSession is unavailable', () => {
    Reflect.deleteProperty(navigator, 'audioSession');

    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    const service = TestBed.inject(AudioSessionService);

    expect(service.supported).toBe(false);
    expect(() => service.activate()).not.toThrow();
    expect(service.sessionState()).toBe('unsupported');
    expect(() => service.deactivate()).not.toThrow();
  });
});
