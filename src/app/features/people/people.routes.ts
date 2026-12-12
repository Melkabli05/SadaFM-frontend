import { Routes } from '@angular/router';
import type { RouteSeoData } from '../../core/seo/seo.models';
import { PeopleFacade } from './store/people.facade';
import { PeopleStore } from './store/people.store';

const PRIVATE_PEOPLE_SEO: RouteSeoData = {
  description: 'Find language partners on SadaFM.',
  robots: 'noindex, nofollow',
  includeCanonical: false,
};

export const PEOPLE_ROUTES: Routes = [
  {
    path: '',
    providers: [PeopleStore, PeopleFacade],
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'People',
        data: { seo: PRIVATE_PEOPLE_SEO },
        loadComponent: () => import('./pages/people-page/people-page').then((m) => m.PeoplePage),
      },
      {
        path: ':id',
        title: 'Profile',
        data: { seo: PRIVATE_PEOPLE_SEO },
        loadComponent: () =>
          import('./pages/public-profile-page/public-profile-page').then(
            (m) => m.PublicProfilePage,
          ),
      },
    ],
  },
];
