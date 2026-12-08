import type { Routes } from '@angular/router';
import { NOTIFICATIONS_ROUTES } from './notifications.routes';

export const NATIVE_NOTIFICATIONS_ROUTES: Routes = NOTIFICATIONS_ROUTES.map((route) => ({
  ...route,
  loadComponent: () =>
    import('./pages/native-notifications-page/native-notifications-page').then(
      (module) => module.NativeNotificationsPage,
    ),
}));
