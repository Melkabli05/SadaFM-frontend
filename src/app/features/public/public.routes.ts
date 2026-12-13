import { Routes } from '@angular/router';
import type { RouteSeoData } from '../../core/seo/seo.models';

export const PUBLIC_ROUTES: Routes = [
  {
    path: 'about',
    title: 'About',
    data: {
      seo: {
        description:
          'SadaFM is a free place to practise languages in live audio rooms. Audio only, no camera — listen or speak when you are ready.',
        robots: 'index, follow',
        includeCanonical: true,
        ogType: 'website',
        structuredData: true,
        faqStructuredData: true,
      } satisfies RouteSeoData,
    },
    loadComponent: () => import('./pages/about-page/about-page').then((m) => m.AboutPage),
  },
  {
    path: 'privacy',
    title: 'Privacy Policy',
    data: {
      seo: {
        description:
          'Privacy Policy for SadaFM — what data we collect, how we use it, and your rights.',
        robots: 'index, follow',
        includeCanonical: true,
        ogType: 'website',
        structuredData: true,
      } satisfies RouteSeoData,
    },
    loadComponent: () => import('./pages/privacy-page/privacy-page').then((m) => m.PrivacyPage),
  },
];
