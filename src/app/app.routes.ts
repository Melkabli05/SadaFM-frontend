import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guards';
import { environment } from '../environments/environment';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadChildren: () => import('./features/home/home.routes').then((m) => m.HOME_ROUTES),
  },
  {
    path: '',
    loadComponent: () => import('./layout/main-layout/main-layout').then((m) => m.MainLayout),
    canActivate: [authGuard],
    children: [
      {
        path: 'rooms',
        loadChildren: () => import('./features/rooms/rooms.routes').then((m) => m.ROOMS_ROUTES),
      },
      {
        path: 'rooms/:id',
        redirectTo: '/room/:id',
      },
      {
        path: 'room',
        loadChildren: () => import('./features/room/room.routes').then((m) => m.ROOM_ROUTES),
      },
      {
        path: 'people',
        loadChildren: () => import('./features/people/people.routes').then((m) => m.PEOPLE_ROUTES),
      },
      ...(environment.production
        ? []
        : [
            {
              path: 'chats/preview',
              title: 'Chats preview',
              loadComponent: () =>
                import('./features/chats/preview/chat-preview').then((m) => m.ChatPreview),
            },
          ]),
      {
        path: 'notifications',
        loadChildren: () =>
          import('./features/notifications/notifications.routes').then(
            (m) => m.NOTIFICATIONS_ROUTES,
          ),
      },
      {
        path: 'profile',
        loadChildren: () =>
          import('./features/profile/profile.routes').then((m) => m.PROFILE_ROUTES),
      },
    ],
  },
  {
    path: '',
    loadChildren: () => import('./features/public/public.routes').then((m) => m.PUBLIC_ROUTES),
  },
  {
    path: '**',
    title: 'Page not found',
    data: {
      seo: {
        description: "That page isn't here.",
        robots: 'noindex, nofollow',
        includeCanonical: false,
      },
    },
    loadComponent: () => import('./features/not-found/not-found-page').then((m) => m.NotFoundPage),
  },
];
