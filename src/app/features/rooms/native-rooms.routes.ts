import type { Routes } from '@angular/router';
import { ROOMS_ROUTES } from './rooms.routes';

export const NATIVE_ROOMS_ROUTES: Routes = ROOMS_ROUTES.map((route) => ({
  ...route,
  loadComponent: () =>
    import('./pages/native-rooms-page/native-rooms-page').then((module) => module.NativeRoomsPage),
}));
