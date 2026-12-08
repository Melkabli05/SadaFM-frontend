import { Component, inject } from '@angular/core';
import { IonApp } from '@ionic/angular';
import { RouterOutlet } from '@angular/router';
import { PreferencesStore } from './core/preferences/preferences.store';

@Component({
  selector: 'app-root',
  imports: [IonApp, RouterOutlet],
  template: '<ion-app><router-outlet /></ion-app>',
})
export class NativeApp {
  constructor() {
    inject(PreferencesStore);
  }
}
