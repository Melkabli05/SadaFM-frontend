import { inject, Service } from '@angular/core';
import { PopoverController } from '@ionic/angular';
import type { NativeActionMenuPresenter, NativeActionMenuRequest } from './native-action-menu';
import { IonicActionMenuPopover } from './ionic-action-menu-popover';

@Service()
export class IonicActionMenuPresenter implements NativeActionMenuPresenter {
  private readonly popovers = inject(PopoverController);

  async present({ event, label, groups }: NativeActionMenuRequest): Promise<string | undefined> {
    if (!groups.some((group) => group.items.length > 0 || group.message)) return undefined;

    const popover = await this.popovers.create({
      component: IonicActionMenuPopover,
      componentProps: { groups },
      event,
      reference: 'trigger',
      side: 'bottom',
      alignment: 'end',
      showBackdrop: false,
      backdropDismiss: true,
      cssClass: 'sadafm-native-action-menu',
      htmlAttributes: { 'aria-label': label },
    });

    const dismissed = popover.onDidDismiss<string>();
    await popover.present();
    const result = await dismissed;
    return result.role === 'select' ? result.data : undefined;
  }
}
