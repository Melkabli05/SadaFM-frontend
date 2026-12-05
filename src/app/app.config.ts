import { ApplicationConfig, inject, isDevMode, provideAppInitializer } from '@angular/core';
import { provideServiceWorker } from '@angular/service-worker';
import { inject as injectVercelAnalytics } from '@vercel/analytics';
import { injectSpeedInsights } from '@vercel/speed-insights';
import { routes } from './app.routes';
import { provideBrowserAuth0 } from './core/auth/auth.providers';
import { provideCore } from './core/provide-core';
import { PwaService } from './core/services/pwa';

export const appConfig: ApplicationConfig = {
  providers: [
    provideCore(routes),
    provideBrowserAuth0(),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerImmediately',
    }),
    provideAppInitializer(() => {
      inject(PwaService).init();
    }),
    // Vercel Web Analytics + Speed Insights (free tier). This config is
    // browser-only (main.ts); the SSR server uses app.config.server.ts.
    provideAppInitializer(() => {
      if (!isDevMode()) {
        injectVercelAnalytics({ mode: 'production' });
        injectSpeedInsights();
      }
    }),
  ],
};
