import { ApplicationConfig, inject, provideAppInitializer } from '@angular/core';
import { provideIonicAngular } from '@ionic/angular';
import { routes } from './app.routes';
import { provideBrowserAuth0 } from './core/auth/auth.providers';
import { NativeRuntime } from './core/native/native-runtime';
import { provideCore } from './core/provide-core';

export const nativeAppConfig: ApplicationConfig = {
  providers: [
    provideCore(routes),
    provideIonicAngular({ mode: 'md' }),
    provideBrowserAuth0(),
    provideAppInitializer(() => inject(NativeRuntime).initialize()),
  ],
};
