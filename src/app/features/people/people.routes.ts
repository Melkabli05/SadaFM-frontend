import { Routes } from '@angular/router';
import type { RouteSeoData } from '../../core/seo/seo.models';
import { PeopleFacade } from './store/people.facade';
import { PeopleStore } from './store/people.store';

const PRIVATE_PEOPLE_SEO: RouteSeoData = {
  description: 'Find speaking partners and connect with people inside your Jtalk account.',
  robots: 'noindex, nofollow',
  includeCanonical: false,
};

export const PEOPLE_ROUTES: Routes = [
  {
    path: '',
    title: 'People',
    data: { seo: PRIVATE_PEOPLE_SEO },
    providers: [PeopleStore, PeopleFacade],
    loadComponent: () => import('./pages/people-page/people-page').then((m) => m.PeoplePage),
  },
];
