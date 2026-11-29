import { Routes } from '@angular/router';
import type { RouteSeoData } from '../../core/seo/seo.models';
import { HomeStore } from './store/home.store';

export const HOME_ROUTES: Routes = [
  {
    path: '',
    title: 'Practise a language by talking',
    data: {
      seo: {
        description:
          'Join live audio language practice rooms on Jtalk. Listen in, step up to the stage, and practise speaking with people worldwide.',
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
