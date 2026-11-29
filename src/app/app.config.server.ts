import { ApplicationConfig } from '@angular/core';
import { provideServerRendering, withRoutes } from '@angular/ssr';
import { routes } from './app.routes';
import { serverRoutes } from './app.routes.server';
import { provideServerAuthStub } from './core/auth/auth.providers';
import { provideCore } from './core/provide-core';
import { SITE_ORIGIN } from './core/seo/seo.models';
import { normalizeSiteOrigin } from './core/seo/seo.utils';

export const config: ApplicationConfig = {
  providers: [
    provideCore(routes),
    provideServerRendering(withRoutes(serverRoutes)),
    provideServerAuthStub(),
    {
      provide: SITE_ORIGIN,
      useFactory: () => normalizeSiteOrigin(process.env['SITE_URL']),
    },
  ],
};
