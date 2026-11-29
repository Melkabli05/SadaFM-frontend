import { Routes } from '@angular/router';
import type { RouteSeoData } from '../../core/seo/seo.models';

const PRIVATE_ROOMS_SEO: RouteSeoData = {
  description: 'Browse live audio language practice rooms inside your Jtalk account.',
  robots: 'noindex, nofollow',
  includeCanonical: false,
};

export const ROOMS_ROUTES: Routes = [
  {
    path: '',
    title: 'Live rooms',
    data: { seo: PRIVATE_ROOMS_SEO },
    loadComponent: () => import('./pages/rooms-page/rooms-page').then((m) => m.RoomsPage),
  },
];
