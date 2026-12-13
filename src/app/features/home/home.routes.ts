import { Routes } from '@angular/router';
import type { RouteSeoData } from '../../core/seo/seo.models';
import { HomeStore } from './store/home.store';

export const HOME_ROUTES: Routes = [
  {
    path: '',
    title: 'SadaFM — Practise a language by talking',
    data: {
      seo: {
        description:
          'Practise speaking in live audio rooms on SadaFM. Listen in or join the stage when you are ready.',
        robots: 'index, follow',
        includeCanonical: true,
        ogType: 'website',
        structuredData: true,
      } satisfies RouteSeoData,
    },
    providers: [HomeStore],
    loadComponent: () => import('./pages/home-page/home-page').then((m) => m.HomePage),
  },
];
