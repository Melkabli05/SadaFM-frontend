import { ApplicationConfig } from '@angular/core';
import { routes } from './app.routes';
import { provideBrowserAuth0 } from './core/auth/auth.providers';
import { provideCore } from './core/provide-core';

export const nativeAppConfig: ApplicationConfig = {
  providers: [provideCore(routes), provideBrowserAuth0()],
};
