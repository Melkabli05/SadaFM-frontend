// SadaFM PWA Service Worker
// Caches static shell & brand assets while strictly bypassing /api/*, SSE, Auth0, and LiveKit.

const CACHE_NAME = 'SadaFM-shell-v4';
const OFFLINE_URL = '/offline.html';
const PRECACHE_URLS = [
  OFFLINE_URL,
  '/brand/SadaFM-mark.svg',
  '/brand/SadaFM-mark-dark.svg',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
];

const CODE_EXT_PATTERN = /\.(?:js|mjs|css)$/i;
const ASSET_EXT_PATTERN = /\.(?:svg|png|jpg|jpeg|webp|ico|woff2?)$/i;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .catch(() => undefined),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept API calls, SSE streams, auth callbacks, crawler files, or Vite dev-server modules.
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/node_modules/') ||
    url.searchParams.has('v') ||
    url.pathname === '/robots.txt' ||
    url.pathname === '/sitemap.xml' ||
    url.pathname === '/main.js' ||
    url.pathname === '/polyfills.js' ||
    url.pathname === '/styles.css'
  ) {
    return;
  }
  const accept = request.headers.get('accept') || '';
  if (accept.includes('text/event-stream')) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cachedOffline = await caches.match(OFFLINE_URL);
        return cachedOffline || new Response('Offline', { status: 503, statusText: 'Offline' });
      }),
    );
    return;
  }

  // Network-first for JS/CSS so updated builds and dev chunks are never served stale.
  if (CODE_EXT_PATTERN.test(url.pathname)) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const clone = response.clone();
            void caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          return cached || new Response('', { status: 503, statusText: 'Offline' });
        }),
    );
    return;
  }

  if (ASSET_EXT_PATTERN.test(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.ok && response.type === 'basic') {
              void cache.put(request, response.clone());
            }
            return response;
          })
          .catch(() => cached);
        return cached || networkPromise;
      }),
    );
  }
});

function readNonEmptyString(obj, key) {
  if (!obj || typeof obj !== 'object') return null;
  const val = obj[key];
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : null;
}

function normalizeSameOriginPath(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed, self.location.origin);
    if (parsed.origin === self.location.origin) {
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
  } catch {
    // Ignore malformed URLs.
  }
  return null;
}

function resolvePushTargetUrl(data, action) {
  const actionMap = data && typeof data === 'object' ? data.onActionClick : null;
  if (action && actionMap && actionMap[action] && typeof actionMap[action].url === 'string') {
    const normalized = normalizeSameOriginPath(actionMap[action].url);
    if (normalized) return normalized;
  }
  if (actionMap && actionMap.default && typeof actionMap.default.url === 'string') {
    const normalized = normalizeSameOriginPath(actionMap.default.url);
    if (normalized) return normalized;
  }
  const direct =
    normalizeSameOriginPath(readNonEmptyString(data, 'url')) ||
    normalizeSameOriginPath(readNonEmptyString(data, 'clickUrl'));
  if (direct) return direct;

  const type = readNonEmptyString(data, 'type');
  const referenceId = readNonEmptyString(data, 'referenceId');
  const actorName = readNonEmptyString(data, 'actorName');

  if (type === 'NEW_FOLLOWER') {
    return actorName && actorName.length >= 2
      ? `/people?q=${encodeURIComponent(actorName)}`
      : '/people';
  }
  if (
    type === 'HOST_WENT_LIVE' ||
    type === 'ROOM_DIRECT_INVITE' ||
    type === 'COMMENT_MENTION' ||
    type === 'COMMENT_REPLY'
  ) {
    return referenceId ? `/room/${encodeURIComponent(referenceId)}` : '/rooms';
  }
  if (referenceId) {
    return `/room/${encodeURIComponent(referenceId)}`;
  }
  return '/notifications';
}

function defaultTitleForPushType(type, actorName) {
  const actor = actorName || 'Someone';
  switch (type) {
    case 'HOST_WENT_LIVE':
      return `${actor} went live`;
    case 'ROOM_DIRECT_INVITE':
      return `${actor} invited you to a room`;
    case 'COMMENT_MENTION':
      return `${actor} mentioned you`;
    case 'COMMENT_REPLY':
      return `${actor} replied to your comment`;
    case 'NEW_FOLLOWER':
      return `${actor} started following you`;
    default:
      return 'SadaFM';
  }
}

self.addEventListener('push', (event) => {
  let raw = {};
  if (event.data) {
    try {
      raw = event.data.json();
    } catch {
      raw = { title: 'SadaFM', body: event.data.text() };
    }
  }

  const envelope = raw && typeof raw === 'object' && raw.notification ? raw.notification : raw;
  const rawData =
    envelope && typeof envelope === 'object' && envelope.data && typeof envelope.data === 'object'
      ? { ...raw, ...envelope.data }
      : { ...(raw && typeof raw === 'object' ? raw : {}) };

  const type = readNonEmptyString(rawData, 'type');
  const referenceId = readNonEmptyString(rawData, 'referenceId');
  const actorName = readNonEmptyString(rawData, 'actorName');
  const notificationId =
    readNonEmptyString(rawData, 'notificationId') || readNonEmptyString(rawData, 'id');
  const targetUrl = resolvePushTargetUrl(rawData);

  const title =
    readNonEmptyString(envelope, 'title') || defaultTitleForPushType(type, actorName);
  const body = readNonEmptyString(envelope, 'body') || '';
  const icon = readNonEmptyString(envelope, 'icon') || '/icons/icon-192x192.png';
  const badge = readNonEmptyString(envelope, 'badge') || '/icons/icon-maskable-192x192.png';
  const fallbackTag =
    type && referenceId && (type === 'HOST_WENT_LIVE' || type === 'ROOM_DIRECT_INVITE')
      ? `sadafm:${type}:${referenceId}`
      : notificationId
        ? `sadafm:${notificationId}`
        : `sadafm:${type || 'alert'}`;
  const tag = readNonEmptyString(envelope, 'tag') || fallbackTag;

  const data = {
    ...rawData,
    ...(notificationId ? { notificationId } : {}),
    ...(type ? { type } : {}),
    ...(referenceId ? { referenceId } : {}),
    ...(actorName ? { actorName } : {}),
    url: targetUrl,
    onActionClick:
      rawData.onActionClick || {
        default: { operation: 'navigateLastFocusedOrOpen', url: targetUrl },
      },
  };

  const options = {
    body,
    icon,
    badge,
    tag,
    renotify: Boolean(envelope && envelope.renotify),
    requireInteraction: type === 'ROOM_DIRECT_INVITE' || Boolean(envelope && envelope.requireInteraction),
    ...(Array.isArray(envelope && envelope.actions) ? { actions: envelope.actions } : {}),
    data,
  };

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        const hasVisibleFocusedClient = clientList.some(
          (client) =>
            typeof client.url === 'string' &&
            client.url.startsWith(self.location.origin) &&
            client.focused &&
            client.visibilityState === 'visible',
        );
        for (const client of clientList) {
          client.postMessage({
            type: 'SADA_PUSH_MESSAGE',
            payload: raw,
          });
        }
        if (!hasVisibleFocusedClient) {
          return self.registration.showNotification(title, options);
        }
        return undefined;
      })
      .catch(() => self.registration.showNotification(title, options)),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = (event.notification && event.notification.data) || {};
  const targetUrl = resolvePushTargetUrl(data, event.action);
  const notificationId =
    readNonEmptyString(data, 'notificationId') || readNonEmptyString(data, 'id');

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(async (clientList) => {
        const originClients = clientList.filter(
          (c) => typeof c.url === 'string' && c.url.startsWith(self.location.origin),
        );
        const preferred =
          originClients.find((c) => c.focused) ||
          originClients.find((c) => c.visibilityState === 'visible') ||
          originClients[0];

        if (preferred) {
          if (preferred.url.endsWith('/offline.html') && typeof preferred.navigate === 'function') {
            await preferred.navigate(targetUrl).catch(() => undefined);
            if (typeof preferred.focus === 'function') {
              await preferred.focus().catch(() => undefined);
            }
            return;
          }
          if (typeof preferred.focus === 'function') {
            await preferred.focus().catch(() => undefined);
          }
          preferred.postMessage({
            type: 'SADA_PUSH_CLICK',
            notificationId,
            url: targetUrl,
            data,
          });
          return;
        }

        if (typeof self.clients.openWindow === 'function') {
          await self.clients.openWindow(targetUrl);
        }
      }),
  );
});

