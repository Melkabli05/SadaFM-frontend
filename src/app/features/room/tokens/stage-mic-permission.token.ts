import { InjectionToken } from '@angular/core';

export type MicPermissionResult =
  | { readonly granted: true }
  | { readonly granted: false; readonly message: string };

export type StageMicPermissionRequester = () => Promise<MicPermissionResult>;

async function defaultStageMicPermissionRequester(): Promise<MicPermissionResult> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== 'function'
  ) {
    return { granted: true };
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    for (const track of stream.getTracks()) {
      track.stop();
    }
    return { granted: true };
  } catch (err: unknown) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return {
        granted: false,
        message:
          'Microphone access is blocked. Allow microphone permission in your browser settings, then tap Accept again.',
      };
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return {
        granted: false,
        message: 'No microphone was found on this device. Connect a microphone and try again.',
      };
    }
    return {
      granted: false,
      message:
        'Could not access your microphone. Check your browser audio permissions and try again.',
    };
  }
}

export const STAGE_MIC_PERMISSION_REQUESTER = new InjectionToken<StageMicPermissionRequester>(
  'STAGE_MIC_PERMISSION_REQUESTER',
  {
    providedIn: 'root',
    factory: () => defaultStageMicPermissionRequester,
  },
);
