import { DOCUMENT } from '@angular/common';
import { afterNextRender, effect, inject, Service } from '@angular/core';
import { Platform } from '@ionic/angular';
import { AppDialogService } from '../services/app-dialog';
import { ThemeService } from '../services/theme';
import {
  configureNativeKeyboard,
  exitNativeApp,
  getNativeLaunchUrl,
  hideNativeSplash,
  listenForNativeAppUrlOpen,
  setNativeStatusBarTheme,
} from './platform';
import { NativeAuthCallbackHandler } from './native-auth-callback';

@Service()
export class NativeRuntime {
  private readonly document = inject(DOCUMENT);
  private readonly dialogs = inject(AppDialogService);
  private readonly ionicPlatform = inject(Platform);
  private readonly theme = inject(ThemeService);
  private readonly authCallback = inject(NativeAuthCallbackHandler);

  initialize(): void {
    afterNextRender(() => void hideNativeSplash().catch(() => undefined));
    effect(() => {
      const isDark = this.theme.isDark();
      this.document.documentElement.classList.toggle('ion-palette-dark', isDark);
      void setNativeStatusBarTheme(isDark).catch(() => undefined);
    });
    void configureNativeKeyboard().catch(() => undefined);
    this.ionicPlatform.backButton.subscribeWithPriority(1000, (processNextHandler) => {
      if (this.dialogs.closeTopmost()) return;
      processNextHandler();
    });
    this.ionicPlatform.backButton.subscribeWithPriority(-1, () => {
      void exitNativeApp().catch(() => undefined);
    });
    void listenForNativeAppUrlOpen(({ url }) => this.authCallback.handle(url))
      .then(async () => {
        const launchUrl = await getNativeLaunchUrl();
        if (launchUrl) this.authCallback.handle(launchUrl.url);
      })
      .catch(() => undefined);
  }
}
