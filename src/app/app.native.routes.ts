import type { Route, Routes } from '@angular/router';
import { routes } from './app.routes';

const replaceNativeShell = (route: Route): Route => {
  if (route.path === '' && route.pathMatch === 'full') {
    return {
      ...route,
      loadChildren: () =>
        import('./features/home/native-home.routes').then((module) => module.NATIVE_HOME_ROUTES),
    };
  }

  return route.path === '' && route.children
    ? {
        ...route,
        loadComponent: () =>
          import('./layout/native-main-layout/native-main-layout').then(
            (module) => module.NativeMainLayout,
          ),
        children: route.children.map((child) => {
          if (child.path === 'rooms') {
            return {
              ...child,
              loadChildren: () =>
                import('./features/rooms/native-rooms.routes').then(
                  (module) => module.NATIVE_ROOMS_ROUTES,
                ),
            };
          }
          if (child.path === 'room') {
            return {
              ...child,
              loadChildren: () =>
                import('./features/room/native-room.routes').then(
                  (module) => module.NATIVE_ROOM_ROUTES,
                ),
            };
          }
          if (child.path === 'notifications') {
            return {
              ...child,
              loadChildren: () =>
                import('./features/notifications/native-notifications.routes').then(
                  (module) => module.NATIVE_NOTIFICATIONS_ROUTES,
                ),
            };
          }
          return child;
        }),
      }
    : route;
};

export const nativeRoutes: Routes = routes.map(replaceNativeShell);
