import { inject, Service } from '@angular/core';
import { ToastController } from '@ionic/angular';
import type { NativeToastPresenter } from '../services/native-toast-presenter';

@Service()
export class IonicToastPresenter implements NativeToastPresenter {
  private readonly controller = inject(ToastController);

  async show(
    message: string,
    durationMs: number,
    actionLabel?: string,
    onAction?: () => void,
  ): Promise<void> {
    const toast = await this.controller.create({
      message,
      duration: durationMs,
      position: 'bottom',
      cssClass: 'sadafm-native-toast',
      ...(actionLabel && onAction ? { buttons: [{ text: actionLabel, handler: onAction }] } : {}),
    });
    await toast.present();
  }
}
