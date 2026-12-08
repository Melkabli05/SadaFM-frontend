import { Component, computed, viewChild } from '@angular/core';
import { IonContent, IonRefresher, IonRefresherContent } from '@ionic/angular';
import type { RefresherCustomEvent } from '@ionic/core';
import { RoomsPage } from '../rooms-page/rooms-page';

@Component({
  selector: 'app-native-rooms-page',
  imports: [IonContent, IonRefresher, IonRefresherContent, RoomsPage],
  templateUrl: './native-rooms-page.html',
  styleUrl: './native-rooms-page.scss',
})
export class NativeRoomsPage {
  private readonly roomsPage = viewChild(RoomsPage);
  readonly loading = computed(() => this.roomsPage()?.facade.loading() ?? false);

  ionViewWillEnter(): void {
    this.roomsPage()?.ionViewWillEnter();
  }

  ionViewWillLeave(): void {
    this.roomsPage()?.ionViewWillLeave();
  }

  onRefresh(event: RefresherCustomEvent): void {
    const page = this.roomsPage();
    if (!page) {
      void event.target.complete();
      return;
    }
    page.facade.refresh(() => void event.target.complete());
  }
}
