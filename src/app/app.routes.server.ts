import { RenderMode, ServerRoute } from '@angular/ssr';
import { environment } from '../environments/environment';

const PRIVATE_NOINDEX_HEADERS = {
  'X-Robots-Tag': 'noindex, nofollow',
  'Cache-Control': 'private, no-store',
} as const;

export const serverRoutes: ServerRoute[] = [
  {
    path: '',
    renderMode: RenderMode.Prerender,
  },
  {
    path: 'rooms',
    renderMode: RenderMode.Client,
    headers: PRIVATE_NOINDEX_HEADERS,
  },
  {
    path: 'rooms/**',
    renderMode: RenderMode.Client,
    headers: PRIVATE_NOINDEX_HEADERS,
  },
  {
    path: 'room',
    renderMode: RenderMode.Client,
    headers: PRIVATE_NOINDEX_HEADERS,
  },
  {
    path: 'room/**',
    renderMode: RenderMode.Client,
    headers: PRIVATE_NOINDEX_HEADERS,
  },
  {
    path: 'people',
    renderMode: RenderMode.Client,
    headers: PRIVATE_NOINDEX_HEADERS,
  },
  {
    path: 'people/**',
    renderMode: RenderMode.Client,
    headers: PRIVATE_NOINDEX_HEADERS,
  },
  ...(environment.production
    ? []
    : [
        {
          path: 'chats/preview',
          renderMode: RenderMode.Client,
          headers: PRIVATE_NOINDEX_HEADERS,
        },
      ]),
  {
    path: 'notifications',
    renderMode: RenderMode.Client,
    headers: PRIVATE_NOINDEX_HEADERS,
  },
  {
    path: 'notifications/**',
    renderMode: RenderMode.Client,
    headers: PRIVATE_NOINDEX_HEADERS,
  },
  {
    path: 'profile',
    renderMode: RenderMode.Client,
    headers: PRIVATE_NOINDEX_HEADERS,
  },
  {
    path: 'profile/**',
    renderMode: RenderMode.Client,
    headers: PRIVATE_NOINDEX_HEADERS,
  },
  {
    path: 'about',
    renderMode: RenderMode.Prerender,
  },
  {
    path: 'privacy',
    renderMode: RenderMode.Prerender,
  },
  {
    path: '**',
    renderMode: RenderMode.Server,
    status: 404,
    headers: {
      'X-Robots-Tag': 'noindex, nofollow',
      'Cache-Control': 'no-store',
    },
  },
];
