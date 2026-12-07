export type BrowserAudioSessionType =
  | 'auto'
  | 'playback'
  | 'transient'
  | 'transient-solo'
  | 'ambient'
  | 'play-and-record';

export type BrowserAudioSessionState = 'inactive' | 'active' | 'interrupted';

export interface BrowserAudioSession extends EventTarget {
  type: BrowserAudioSessionType;
  readonly state?: BrowserAudioSessionState;
}

export type ExtendedMediaSessionAction =
  | MediaSessionAction
  | 'togglemicrophone'
  | 'hangup';

export interface DocumentPictureInPictureRequestOptions {
  readonly width?: number;
  readonly height?: number;
  readonly disallowReturnToOpener?: boolean;
}

export interface DocumentPictureInPicture extends EventTarget {
  readonly window: Window | null;
  requestWindow(options?: DocumentPictureInPictureRequestOptions): Promise<Window>;
}

declare global {
  interface Navigator {
    readonly audioSession?: BrowserAudioSession;
  }

  interface Window {
    readonly documentPictureInPicture?: DocumentPictureInPicture;
    readonly webkitAudioContext?: typeof AudioContext;
  }

  interface HTMLMediaElement {
    setSinkId?(sinkId: string): Promise<void>;
  }

  interface MediaSession {
    setActionHandler(
      action: ExtendedMediaSessionAction,
      handler: MediaSessionActionHandler | null,
    ): void;
  }

  interface DocumentEventMap {
    freeze: Event;
    resume: Event;
  }
}
