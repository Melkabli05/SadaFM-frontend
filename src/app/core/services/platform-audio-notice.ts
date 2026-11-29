import { isPlatformBrowser } from '@angular/common';
import { inject, PLATFORM_ID, Service, signal } from '@angular/core';
import { BG_AUDIO_NOTICE_DISMISSED_STORAGE_KEY } from '../../shared/constants/storage-keys.constants';
import { BrowserStorage } from './browser-storage';

export const IOS_BACKGROUND_AUDIO_NOTICE =
  'On iPhone and iPad, Safari pauses voice audio and mutes your microphone if you lock your screen or switch apps. Jtalk will reconnect automatically when you come back.';

function detectIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent ?? '';
  if (/iPad|iPhone|iPod/.test(ua)) return true;
  // iPadOS 13+ Safari reports MacIntel platform with touch points > 1.
  return navigator.platform === 'MacIntel' && (navigator.maxTouchPoints ?? 0) > 1;
}

@Service()
export class PlatformAudioNoticeService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly storage = inject(BrowserStorage);

  private readonly isIosState = signal(
    isPlatformBrowser(this.platformId) && detectIosDevice(),
  );
  private readonly dismissedState = signal(
    this.storage.getString('local', BG_AUDIO_NOTICE_DISMISSED_STORAGE_KEY) ===
      'true',
  );

  readonly isIos = this.isIosState.asReadonly();
  readonly dismissed = this.dismissedState.asReadonly();
  readonly message = IOS_BACKGROUND_AUDIO_NOTICE;

  shouldShowNotice(inRoom: boolean): boolean {
    return inRoom && this.isIosState() && !this.dismissedState();
  }

  dismiss(): void {
    this.dismissedState.set(true);
    this.storage.setString(
      'local',
      BG_AUDIO_NOTICE_DISMISSED_STORAGE_KEY,
      'true',
    );
  }
}
