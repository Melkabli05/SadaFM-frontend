import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  IonContent,
  IonInfiniteScroll,
  IonInfiniteScrollContent,
  IonRefresher,
  IonRefresherContent,
} from '@ionic/angular';
import type { InfiniteScrollCustomEvent, RefresherCustomEvent } from '@ionic/core';
import { NotificationsStore } from '../../store/notifications.store';
import { NotificationInbox } from '../../ui/notification-inbox/notification-inbox';

@Component({
  selector: 'app-native-notifications-page',
  imports: [
    IonContent,
    IonInfiniteScroll,
    IonInfiniteScrollContent,
    IonRefresher,
    IonRefresherContent,
    NotificationInbox,
  ],
  templateUrl: './native-notifications-page.html',
  styleUrl: './native-notifications-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NativeNotificationsPage {
  readonly store = inject(NotificationsStore);
  readonly active = signal(true);

  ionViewWillEnter(): void {
    this.active.set(true);
  }

  ionViewWillLeave(): void {
    this.active.set(false);
  }

  async onRefresh(event: RefresherCustomEvent): Promise<void> {
    try {
      await this.store.refresh();
    } finally {
      await event.target.complete();
    }
  }

  async onLoadMore(event: InfiniteScrollCustomEvent): Promise<void> {
    try {
      await this.store.loadMore();
    } finally {
      await event.target.complete();
    }
  }
}
