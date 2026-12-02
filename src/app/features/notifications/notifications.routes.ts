import type { Routes } from '@angular/router';
import type { RouteSeoData } from '../../core/seo/seo.models';

const PRIVATE_NOTIFICATIONS_SEO: RouteSeoData = {
  description: 'Your live room alerts and activity on SadaFM.',
  robots: 'noindex, nofollow',
  includeCanonical: false,
};

export const NOTIFICATIONS_ROUTES: Routes = [
  {
    path: '',
    title: 'Notifications',
    data: { seo: PRIVATE_NOTIFICATIONS_SEO },
    loadComponent: () =>
      import('./pages/notifications-page/notifications-page').then((m) => m.NotificationsPage),
  },
];
