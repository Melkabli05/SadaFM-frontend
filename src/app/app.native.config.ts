import { ApplicationConfig, inject, provideAppInitializer } from '@angular/core';
import { RouteReuseStrategy } from '@angular/router';
import { IonicRouteStrategy, provideIonicAngular } from '@ionic/angular';
import { nativeRoutes } from './app.native.routes';
import { provideNativeAuth0 } from './core/auth/auth.providers';
import { IonicActionMenuPresenter } from './core/native/ionic-action-menu-presenter';
import { NativeRuntime } from './core/native/native-runtime';
import { IonicDialogPresenter } from './core/native/ionic-dialog-presenter';
import { NATIVE_DIALOG_PRESENTER } from './core/native/native-dialog-presenter';
import { NATIVE_ACTION_MENU_PRESENTER } from './core/native/native-action-menu';
import { IonicToastPresenter } from './core/native/native-toast';
import { provideCore } from './core/provide-core';
import { NATIVE_TOAST_PRESENTER } from './core/services/native-toast-presenter';

export const nativeAppConfig: ApplicationConfig = {
  providers: [
    provideCore(nativeRoutes),
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    provideIonicAngular({
      mode: 'md',
      animated: true,
      rippleEffect: false,
      swipeBackEnabled: true,
      hardwareBackButton: true,
      statusTap: true,
      scrollAssist: true,
      inputBlurring: false,
      toastDuration: 2800,
      tabButtonLayout: 'icon-top',
    }),
    provideNativeAuth0(),
    { provide: NATIVE_TOAST_PRESENTER, useClass: IonicToastPresenter },
    { provide: NATIVE_DIALOG_PRESENTER, useClass: IonicDialogPresenter },
    { provide: NATIVE_ACTION_MENU_PRESENTER, useClass: IonicActionMenuPresenter },
    provideAppInitializer(() => inject(NativeRuntime).initialize()),
  ],
};
