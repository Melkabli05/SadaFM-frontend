import { InjectionToken } from '@angular/core';

export interface NativeToastPresenter {
  show(
    message: string,
    durationMs: number,
    actionLabel?: string,
    onAction?: () => void,
  ): Promise<void>;
}

export const NATIVE_TOAST_PRESENTER = new InjectionToken<NativeToastPresenter>(
  'NATIVE_TOAST_PRESENTER',
);
