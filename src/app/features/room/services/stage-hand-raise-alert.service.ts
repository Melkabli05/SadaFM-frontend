import { isPlatformBrowser } from '@angular/common';
import { effect, inject, PLATFORM_ID, Service } from '@angular/core';
import { PreferencesStore } from '../../../core/preferences/preferences.store';
import { ToastNotifier } from '../../../core/services/toast-notifier';
import { RoomSoundEffects } from './room-sound-effects.service';

const VIBRATION_PATTERN_MS = [65, 45, 65];

@Service()
export class StageHandRaiseAlert {
  private readonly preferences = inject(PreferencesStore);
  private readonly toast = inject(ToastNotifier);
  private readonly soundEffects = inject(RoomSoundEffects);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));

  constructor() {
    effect(() => {
      if (!this.soundEnabled()) this.soundEffects.cancelPendingHandRaise();
    });
  }

  notify(raisedCount: number): void {
    if (!this.browser) return;

    const notifications = this.preferences.preferences()?.notifications;
    const count = Math.max(1, raisedCount);
    const message =
      count === 1
        ? 'Someone raised a hand to join your stage.'
        : `${count} listeners raised their hands to join your stage.`;

    this.toast.show(message);
    if (notifications?.stageHandRaiseSound ?? true) this.soundEffects.playHandRaise();
    if (notifications?.stageHandRaiseVibration) this.vibrate();
  }

  private soundEnabled(): boolean {
    return this.preferences.preferences()?.notifications.stageHandRaiseSound ?? true;
  }

  private vibrate(): void {
    if (typeof navigator.vibrate !== 'function') return;
    try {
      navigator.vibrate(VIBRATION_PATTERN_MS);
    } catch {
      return;
    }
  }
}
