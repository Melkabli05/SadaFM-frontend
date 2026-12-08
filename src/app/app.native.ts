import { Component, inject } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular';
import { PreferencesStore } from './core/preferences/preferences.store';

@Component({
  selector: 'app-root',
  imports: [IonApp, IonRouterOutlet],
  template: '<ion-app><ion-router-outlet /></ion-app>',
})
export class NativeApp {
  constructor() {
    inject(PreferencesStore);
  }
}
