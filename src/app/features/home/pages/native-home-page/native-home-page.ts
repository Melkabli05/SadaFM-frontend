import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonButton, IonContent, IonIcon } from '@ionic/angular';
import { HomePage } from '../home-page/home-page';

@Component({
  selector: 'app-native-home-page',
  imports: [RouterLink, IonButton, IonContent, IonIcon],
  templateUrl: './native-home-page.html',
  styleUrl: './native-home-page.scss',
})
export class NativeHomePage extends HomePage {}
