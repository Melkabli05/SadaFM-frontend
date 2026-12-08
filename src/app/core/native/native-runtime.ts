import { DOCUMENT } from '@angular/common';
import { afterNextRender, effect, inject, Service } from '@angular/core';
import { OverlayContainer } from '@angular/cdk/overlay';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { MatDialog } from '@angular/material/dialog';
import { Platform } from '@ionic/angular';
import { ThemeService } from '../services/theme';
import { getNativeLaunchUrl, listenForNativeAppUrlOpen } from './platform';
import {
  configureNativeKeyboard,
  exitNativeApp,
  hideNativeSplash,
  setNativeStatusBarTheme,
} from './platform';
import { NativeAuthCallbackHandler } from './native-auth-callback';

@Service()
export class NativeRuntime {
  private readonly document = inject(DOCUMENT);
  private readonly dialogs = inject(MatDialog);
  private readonly bottomSheets = inject(MatBottomSheet);
  private readonly overlays = inject(OverlayContainer);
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
      if (this.closeMaterialOverlay()) return;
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

  private closeMaterialOverlay(): boolean {
    const dialogs = this.dialogs.openDialogs;
    const topDialog = dialogs.at(-1);
    if (topDialog) {
      topDialog.close();
      return true;
    }

    if (this.overlays.getContainerElement().querySelector('.mat-bottom-sheet-container')) {
      this.bottomSheets.dismiss();
      return true;
    }
    return false;
  }
}
