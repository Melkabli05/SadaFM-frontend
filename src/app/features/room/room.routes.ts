import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import type { RouteSeoData } from '../../core/seo/seo.models';
import { LiveRoomStore } from './store/live-room-store';

const PRIVATE_ROOM_SEO: RouteSeoData = {
  description: 'Live audio room conversation on Jtalk.',
  robots: 'noindex, nofollow',
  includeCanonical: false,
};

export const ROOM_ROUTES: Routes = [
  {
    path: ':id',
    title: 'Live room',
    data: { seo: PRIVATE_ROOM_SEO },
    loadComponent: () => import('./pages/room-page/room-page').then((m) => m.RoomPage),
  },
  {
    path: '',
    pathMatch: 'full',
    redirectTo: () => {
      const roomId = inject(LiveRoomStore).resumeRoomId();
      const router = inject(Router);
      return router.createUrlTree(roomId ? ['/room', roomId] : ['/rooms']);
    },
  },
];
