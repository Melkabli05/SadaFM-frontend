import { ApplicationConfig, inject, isDevMode, provideAppInitializer } from '@angular/core';
import { provideServiceWorker } from '@angular/service-worker';
import { routes } from './app.routes';
import { provideBrowserAuth0 } from './core/auth/auth.providers';
import { provideCore } from './core/provide-core';
import { GoogleAnalyticsService } from './core/services/google-analytics';
import { PwaService } from './core/services/pwa';

export const appConfig: ApplicationConfig = {
  providers: [
    provideCore(routes),
    provideBrowserAuth0(),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:5000',
    }),
    provideAppInitializer(() => {
      inject(PwaService).init();
    }),
    // Google Analytics 4 (Measurement Protocol, direct send) — no-ops when NG_APP_GA_MEASUREMENT_ID
    // is unset, so local dev and SSR are unaffected.
    provideAppInitializer(() => {
      inject(GoogleAnalyticsService).init();
    }),
  ],
};
