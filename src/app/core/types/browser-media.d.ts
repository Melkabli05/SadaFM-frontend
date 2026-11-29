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

declare global {
  interface Navigator {
    readonly audioSession?: BrowserAudioSession;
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
