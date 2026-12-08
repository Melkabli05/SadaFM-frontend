import { Component, input, viewChild } from '@angular/core';
import { IonContent } from '@ionic/angular';
import { RoomPage } from '../room-page/room-page';

@Component({
  selector: 'app-native-room-page',
  imports: [IonContent, RoomPage],
  templateUrl: './native-room-page.html',
  styleUrl: './native-room-page.scss',
})
export class NativeRoomPage {
  readonly id = input.required<string>();
  private readonly roomPage = viewChild(RoomPage);

  ionViewWillEnter(): void {
    this.roomPage()?.ionViewWillEnter();
  }

  ionViewWillLeave(): void {
    this.roomPage()?.ionViewWillLeave();
  }
}
