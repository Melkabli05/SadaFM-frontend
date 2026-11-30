import { Routes } from '@angular/router';
import type { RouteSeoData } from '../../core/seo/seo.models';

export const PUBLIC_ROUTES: Routes = [
  {
    path: 'about',
    title: 'About',
    data: {
      seo: {
        description:
          'SadaFM is a free place to practice speaking languages in live audio rooms. Audio only, no camera — listen in or join on stage.',
        robots: 'index, follow',
        includeCanonical: true,
        ogType: 'website',
        structuredData: true,
      } satisfies RouteSeoData,
    },
    loadComponent: () => import('./pages/about-page/about-page').then((m) => m.AboutPage),
  },
];
