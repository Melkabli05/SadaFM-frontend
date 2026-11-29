import type { Routes } from '@angular/router';
import type { RouteSeoData } from '../../core/seo/seo.models';
import { unsavedProfileGuard } from './guards/unsaved-profile.guard';
import { ProfileFacade } from './store/profile.facade';
import { ProfileStore } from './store/profile.store';

const PRIVATE_PROFILE_SEO: RouteSeoData = {
  description: 'Manage your Jtalk learner profile, languages, and account settings.',
  robots: 'noindex, nofollow',
  includeCanonical: false,
};

export const PROFILE_ROUTES: Routes = [
  {
    path: '',
    providers: [ProfileStore, ProfileFacade],
    loadComponent: () => import('./pages/profile-page/profile-page').then((m) => m.ProfilePage),
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'Profile',
        data: { seo: PRIVATE_PROFILE_SEO },
        loadComponent: () =>
          import('./pages/profile-overview-page/profile-overview-page').then(
            (m) => m.ProfileOverviewPage,
          ),
      },
      {
        path: 'edit',
        title: 'Edit profile',
        data: { seo: PRIVATE_PROFILE_SEO },
        canDeactivate: [unsavedProfileGuard],
        loadComponent: () =>
          import('./pages/profile-edit-page/profile-edit-page').then((m) => m.ProfileEditPage),
      },
      {
        path: 'account',
        title: 'Account',
        data: { seo: PRIVATE_PROFILE_SEO },
        loadComponent: () =>
          import('./pages/profile-account-page/profile-account-page').then(
            (m) => m.ProfileAccountPage,
          ),
      },
    ],
  },
];
