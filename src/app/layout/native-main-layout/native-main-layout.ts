import { Component, effect, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonContent,
  IonHeader,
  IonMenuButton,
  IonMenu,
  IonMenuToggle,
  IonRouterOutlet,
  IonSplitPane,
  IonTabBar,
  IonTabButton,
  IonTabs,
  IonTitle,
  IonToolbar,
  MenuController,
} from '@ionic/angular';
import { MatIconModule } from '@angular/material/icon';
import { MainLayout } from '../main-layout/main-layout';
import { AudioRecoveryBanner } from '../ui/audio-recovery-banner/audio-recovery-banner';
import { InRoomBanner } from '../ui/inroom-banner/inroom-banner';
import { Sidebar } from '../ui/sidebar/sidebar';
import { NotificationInbox } from '../../features/notifications/ui/notification-inbox/notification-inbox';

@Component({
  selector: 'app-native-main-layout',
  imports: [
    RouterLink,
    IonContent,
    IonHeader,
    IonMenuButton,
    IonMenu,
    IonMenuToggle,
    IonRouterOutlet,
    IonSplitPane,
    IonTabBar,
    IonTabButton,
    IonTabs,
    IonTitle,
    IonToolbar,
    MatIconModule,
    Sidebar,
    InRoomBanner,
    AudioRecoveryBanner,
    NotificationInbox,
  ],
  templateUrl: './native-main-layout.html',
  styleUrl: './native-main-layout.scss',
})
export class NativeMainLayout extends MainLayout {
  private readonly menuController = inject(MenuController);

  constructor() {
    super();
    effect(() => {
      const shouldOpen = this.showNotificationsDrawer();
      if (shouldOpen) {
        void this.menuController.open('native-notifications');
      } else {
        void this.menuController.close('native-notifications');
      }
    });
  }

  onNativeNotificationsClosed(): void {
    this.closeNotificationsDrawer();
    this.onNotificationsDrawerClosed();
  }
}
