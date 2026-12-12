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
        loadComponent: () => import('./pages/profile-page/profile-page').then((m) => m.ProfilePage),
      },
      {
        path: 'edit',
        pathMatch: 'full',
        title: 'Edit profile',
        data: { seo: PRIVATE_PROFILE_SEO },
        canDeactivate: [unsavedProfileGuard],
        loadComponent: () => import('./pages/profile-page/profile-page').then((m) => m.ProfilePage),
      },
      {
        path: 'achievements',
        title: 'Your progress',
        data: { seo: PRIVATE_PROFILE_SEO },
        loadComponent: () =>
          import('./pages/profile-achievements-page/profile-achievements-page').then(
            (m) => m.ProfileAchievementsPage,
          ),
      },
      {
        path: 'notebook',
        title: 'My notebook',
        data: { seo: PRIVATE_PROFILE_SEO },
        loadComponent: () =>
          import('./pages/profile-notebook-page/profile-notebook-page').then(
            (m) => m.ProfileNotebookPage,
          ),
      },
      {
        path: 'connections',
        title: 'Connections',
        data: { seo: PRIVATE_PROFILE_SEO },
        loadComponent: () =>
          import('./pages/profile-connections-page/profile-connections-page').then(
            (m) => m.ProfileConnectionsPage,
          ),
      },
      {
        path: 'account/:section',
        title: 'Settings',
        data: { seo: PRIVATE_PROFILE_SEO },
        loadComponent: () =>
          import('./pages/profile-account-page/profile-account-page').then(
            (m) => m.ProfileAccountPage,
          ),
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
