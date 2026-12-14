import { ApplicationConfig, inject, isDevMode, provideAppInitializer } from '@angular/core';
import { provideServiceWorker } from '@angular/service-worker';
import { inject as injectVercelAnalytics } from '@vercel/analytics';
import { injectSpeedInsights } from '@vercel/speed-insights';
import { environment } from '../environments/environment';
import { routes } from './app.routes';
import { provideBrowserAuth0 } from './core/auth/auth.providers';
import { provideCore } from './core/provide-core';
import { GoogleAnalyticsService } from './core/services/google-analytics';
import { GrafanaFaroService } from './core/services/grafana-faro';
import { PwaService } from './core/services/pwa';

export const appConfig: ApplicationConfig = {
  providers: [
    // Grafana Faro RUM first, so errors and Web Vitals are captured from the
    // start of bootstrap. No-ops (SDK never downloads) when
    // NG_APP_GRAFANA_FARO_COLLECTOR_URL is unset — see grafana-faro.ts.
    provideAppInitializer(() => {
      inject(GrafanaFaroService).init();
    }),
    provideCore(routes),
    provideBrowserAuth0(),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      // Register immediately: waiting for app stability can starve the
      // service worker (and its update checks) when bootstrap work such
      // as the Auth0 session check stays pending.
      registrationStrategy: 'registerImmediately',
    }),
    provideAppInitializer(() => {
      inject(PwaService).init();
    }),
    // Vercel Web Analytics + Speed Insights (free tier). This config is
    // browser-only (main.ts); the SSR server uses app.config.server.ts.
    provideAppInitializer(() => {
      if (environment.enableVercelTelemetry === false) return;
      injectVercelAnalytics({ mode: isDevMode() ? 'development' : 'production' });
      injectSpeedInsights();
    }),
    // Google Analytics 4 (Measurement Protocol, direct send) — no-ops when NG_APP_GA_MEASUREMENT_ID
    // is unset, so local dev and SSR are unaffected.
    provideAppInitializer(() => {
      inject(GoogleAnalyticsService).init();
    }),
  ],
};
