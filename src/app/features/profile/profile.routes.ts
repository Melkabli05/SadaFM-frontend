import type { Routes } from '@angular/router';
import type { RouteSeoData } from '../../core/seo/seo.models';
import { unsavedProfileGuard } from './guards/unsaved-profile.guard';
import { ProfileStore } from './store/profile.store';

const PRIVATE_PROFILE_SEO: RouteSeoData = {
  description: 'Manage your SadaFM profile, languages, and account settings.',
  robots: 'noindex, nofollow',
  includeCanonical: false,
};

export const PROFILE_ROUTES: Routes = [
  {
    path: '',
    providers: [ProfileStore],
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'Profile',
        data: { seo: PRIVATE_PROFILE_SEO },
        canDeactivate: [unsavedProfileGuard],
        loadComponent: () =>
          import('./pages/profile-page/profile-page').then((m) => m.ProfilePage),
      },
      {
        path: 'edit',
        pathMatch: 'full',
        redirectTo: '',
      },
      {
        path: 'account',
        title: 'Account settings',
        data: { seo: PRIVATE_PROFILE_SEO },
        loadComponent: () =>
          import('./pages/profile-account-page/profile-account-page').then(
            (m) => m.ProfileAccountPage,
          ),
      },
    ],
  },
];
