import { isPlatformBrowser } from '@angular/common';
import {
  computed,
  DestroyRef,
  inject,
  PLATFORM_ID,
  Service,
  signal,
} from '@angular/core';
import type {
  BrowserAudioSession,
  BrowserAudioSessionState,
} from '../types/browser-media';

@Service()
export class AudioSessionService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  private readonly sessionStateSignal = signal<
    BrowserAudioSessionState | 'unsupported'
  >('unsupported');

  private listening = false;
  private active = false;

  readonly sessionState = this.sessionStateSignal.asReadonly();
  readonly interrupted = computed(
    () => this.sessionStateSignal() === 'interrupted',
  );

  private readonly onStateChange = (): void => {
    const session = this.getAudioSession();
    if (!session) return;
    this.sessionStateSignal.set(session.state ?? 'active');
  };

  constructor() {
    this.destroyRef.onDestroy(() => this.deactivate());
  }

  get supported(): boolean {
    return this.getAudioSession() !== null;
  }

  activate(): void {
    const session = this.getAudioSession();
    if (!session) {
      this.sessionStateSignal.set('unsupported');
      return;
    }

    this.active = true;
    try {
      session.type = 'play-and-record';
    } catch {
      /* Ignore browsers where setting audioSession.type is restricted. */
    }

    if (!this.listening) {
      session.addEventListener('statechange', this.onStateChange);
      this.listening = true;
    }

    this.sessionStateSignal.set(session.state ?? 'active');
  }

  deactivate(): void {
    const session = this.getAudioSession();
    if (session && this.listening) {
      session.removeEventListener('statechange', this.onStateChange);
      this.listening = false;
    }

    if (session && this.active) {
      try {
        session.type = 'auto';
      } catch {
        /* Ignore reset failures when AudioSession cannot revert. */
      }
      this.sessionStateSignal.set(session.state ?? 'inactive');
    } else if (!session) {
      this.sessionStateSignal.set('unsupported');
    }

    this.active = false;
  }

  private getAudioSession(): BrowserAudioSession | null {
    if (!isPlatformBrowser(this.platformId) || typeof navigator === 'undefined') {
      return null;
    }
    return navigator.audioSession ?? null;
  }
}
