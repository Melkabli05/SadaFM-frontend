import type { Routes } from '@angular/router';
import { HOME_ROUTES } from './home.routes';

export const NATIVE_HOME_ROUTES: Routes = HOME_ROUTES.map((route) => ({
  ...route,
  loadComponent: () =>
    import('./pages/native-home-page/native-home-page').then((module) => module.NativeHomePage),
}));
