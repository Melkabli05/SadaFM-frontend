import { Location } from '@angular/common';
import { afterNextRender, effect, inject, Service } from '@angular/core';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { MatDialog } from '@angular/material/dialog';
import { OverlayContainer } from '@angular/cdk/overlay';
import { ThemeService } from '../services/theme';
import {
  configureNativeKeyboard,
  exitNativeApp,
  hideNativeSplash,
  listenForNativeBackButton,
  setNativeStatusBarTheme,
} from './platform';

@Service()
export class NativeRuntime {
  private readonly location = inject(Location);
  private readonly dialogs = inject(MatDialog);
  private readonly bottomSheets = inject(MatBottomSheet);
  private readonly overlays = inject(OverlayContainer);
  private readonly theme = inject(ThemeService);

  initialize(): void {
    afterNextRender(() => void hideNativeSplash().catch(() => undefined));
    effect(() => void setNativeStatusBarTheme(this.theme.isDark()).catch(() => undefined));
    void configureNativeKeyboard().catch(() => undefined);
    void listenForNativeBackButton(({ canGoBack }) => this.handleBack(canGoBack)).catch(
      () => undefined,
    );
  }

  private handleBack(canGoBack: boolean): void {
    const dialogs = this.dialogs.openDialogs;
    const topDialog = dialogs.at(-1);
    if (topDialog) {
      topDialog.close();
      return;
    }

    if (this.overlays.getContainerElement().querySelector('.mat-bottom-sheet-container')) {
      this.bottomSheets.dismiss();
      return;
    }

    if (canGoBack) {
      this.location.back();
      return;
    }

    void exitNativeApp().catch(() => undefined);
  }
}
