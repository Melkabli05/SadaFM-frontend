import { isPlatformBrowser } from '@angular/common';
import {
  DestroyRef,
  inject,
  PLATFORM_ID,
  Service,
  signal,
} from '@angular/core';
import type { ExtendedMediaSessionAction } from '../types/browser-media';

export interface MediaSessionRoomOptions {
  readonly title: string;
  readonly hostName?: string | null;
  readonly artworkUrl?: string | null;
  readonly onToggleMic: () => void;
  readonly onHangUp: () => void;
  readonly onTogglePlayback?: () => void;
}

const DEFAULT_ARTWORK_URL = '/icons/icon-192x192.png';
const DEFAULT_ARTWORK_LG_URL = '/icons/icon-512x512.png';

const REGISTERED_ACTIONS: readonly ExtendedMediaSessionAction[] = [
  'togglemicrophone',
  'hangup',
  'play',
  'pause',
];

@Service()
export class MediaSessionService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  private readonly activeSignal = signal(false);
  readonly active = this.activeSignal.asReadonly();

  constructor() {
    this.destroyRef.onDestroy(() => this.deactivate());
  }

  get supported(): boolean {
    return this.getMediaSession() !== null;
  }

  activate(options: MediaSessionRoomOptions): void {
    const session = this.getMediaSession();
    if (!session) return;

    this.activeSignal.set(true);
    this.applyMetadata(
      session,
      options.title,
      options.hostName,
      options.artworkUrl,
    );

    this.safeSetActionHandler(session, 'togglemicrophone', () => {
      options.onToggleMic();
    });
    this.safeSetActionHandler(session, 'hangup', () => {
      options.onHangUp();
    });

    if (options.onTogglePlayback) {
      const togglePlayback = options.onTogglePlayback;
      this.safeSetActionHandler(session, 'play', () => {
        togglePlayback();
      });
      this.safeSetActionHandler(session, 'pause', () => {
        togglePlayback();
      });
    } else {
      this.safeSetActionHandler(session, 'play', null);
      this.safeSetActionHandler(session, 'pause', null);
    }

    this.updatePlaybackState('playing');
  }

  updateMetadata(
    title: string,
    hostName?: string | null,
    artworkUrl?: string | null,
  ): void {
    const session = this.getMediaSession();
    if (!session || !this.activeSignal()) return;
    this.applyMetadata(session, title, hostName, artworkUrl);
  }

  updateMicrophoneState(micActive: boolean, canPublish: boolean): void {
    const session = this.getMediaSession();
    if (!session || typeof session.setMicrophoneActive !== 'function') return;

    try {
      const result = session.setMicrophoneActive(canPublish && micActive);
      if (result && typeof result.catch === 'function') {
        void result.catch(() => undefined);
      }
    } catch {
      /* Ignore browsers that restrict setMicrophoneActive outside capture. */
    }
  }

  updatePlaybackState(state: MediaSessionPlaybackState): void {
    const session = this.getMediaSession();
    if (!session) return;
    try {
      session.playbackState = state;
    } catch {
      /* Ignore read-only playbackState environments. */
    }
  }

  deactivate(): void {
    const session = this.getMediaSession();
    this.activeSignal.set(false);
    if (!session) return;

    try {
      session.metadata = null;
    } catch {
      /* Ignore metadata clearing errors. */
    }

    this.updatePlaybackState('none');
    this.updateMicrophoneState(false, false);

    for (const action of REGISTERED_ACTIONS) {
      this.safeSetActionHandler(session, action, null);
    }
  }

  private applyMetadata(
    session: MediaSession,
    title: string,
    hostName?: string | null,
    artworkUrl?: string | null,
  ): void {
    if (typeof MediaMetadata === 'undefined') return;

    const cleanTitle = title.trim() || 'SadaFM Voice Room';
    const artist = hostName?.trim() || 'SadaFM Voice Room';
    const origin =
      typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
    const toAbsoluteUrl = (path: string): string =>
      path.startsWith('/') && origin ? `${origin}${path}` : path;
    const trimmedArtwork = artworkUrl?.trim();
    const artwork: MediaImage[] = trimmedArtwork
      ? [{ src: toAbsoluteUrl(trimmedArtwork), sizes: '256x256' }]
      : [
          { src: toAbsoluteUrl(DEFAULT_ARTWORK_URL), sizes: '192x192', type: 'image/png' },
          { src: toAbsoluteUrl(DEFAULT_ARTWORK_LG_URL), sizes: '512x512', type: 'image/png' },
        ];

    try {
      session.metadata = new MediaMetadata({
        title: cleanTitle,
        artist,
        album: 'SadaFM',
        artwork,
      });
    } catch {
      /* Ignore MediaMetadata construction issues in restricted environments. */
    }
  }

  private safeSetActionHandler(
    session: MediaSession,
    action: ExtendedMediaSessionAction,
    handler: MediaSessionActionHandler | null,
  ): void {
    if (typeof session.setActionHandler !== 'function') return;
    try {
      session.setActionHandler(action, handler);
    } catch {
      /* Browser does not support this MediaSession action. */
    }
  }

  private getMediaSession(): MediaSession | null {
    if (
      !isPlatformBrowser(this.platformId) ||
      typeof navigator === 'undefined' ||
      !('mediaSession' in navigator)
    ) {
      return null;
    }
    return navigator.mediaSession ?? null;
  }
}
