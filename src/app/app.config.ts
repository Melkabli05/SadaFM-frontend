import { ApplicationConfig, DOCUMENT, inject, isDevMode, provideAppInitializer } from '@angular/core';
import { provideServiceWorker } from '@angular/service-worker';
import { environment } from '../environments/environment';
import { loadCloudflareWebAnalytics } from './core/services/cloudflare-web-analytics';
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
    provideAppInitializer(() => {
      loadCloudflareWebAnalytics(inject(DOCUMENT), environment.cloudflareWebAnalyticsToken);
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
    // Google Analytics 4 (Measurement Protocol, direct send) — no-ops when NG_APP_GA_MEASUREMENT_ID
    // is unset, so local dev and SSR are unaffected.
    provideAppInitializer(() => {
      inject(GoogleAnalyticsService).init();
    }),
  ],
};
