import type { Routes } from '@angular/router';
import { ROOM_ROUTES } from './room.routes';

export const NATIVE_ROOM_ROUTES: Routes = ROOM_ROUTES.map((route) =>
  route.path === ':id'
    ? {
        ...route,
        loadComponent: () =>
          import('./pages/native-room-page/native-room-page').then(
            (module) => module.NativeRoomPage,
          ),
      }
    : route,
);
