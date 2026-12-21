// Generates src/environments/environment.ts (production) and
// src/environments/environment.development.ts from environment variables,
// plus public/firebase-messaging-sw.js (the FCM background-message worker),
// so the Auth0 tenant config and Firebase web config live in Vercel
// (or a local .env file), not in the repository.
//
// Sources, in order of precedence:
//   1. process.env (Vercel exposes project env vars at build time)
//   2. a local .env file (gitignored; see .env.example)
//
// Required: NG_APP_AUTH0_DOMAIN, NG_APP_AUTH0_CLIENT_ID, NG_APP_AUTH0_AUDIENCE,
// NG_APP_KLIPY_API_KEY (the KLIPY key ships in the frontend bundle: it is a
// client-side key for browser-originated GIF search, not a server secret),
// NG_APP_FIREBASE_* (FCM push config) and NG_APP_GA_MEASUREMENT_ID (GA4 tag).
// Optional: NG_APP_API_BASE_URL (defaults to '/api') and the Grafana Faro
// pair NG_APP_GRAFANA_FARO_COLLECTOR_URL / NG_APP_GRAFANA_FARO_APP_KEY
// (local development only; production builds always emit empty Faro config).
//
// On Vercel a missing required variable fails the build loudly, so a deploy
// can never ship without Auth0 config. Locally it warns and writes
// placeholders instead, so `ng serve` / tests still run without a .env file.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const envFile = join(root, '.env');

function loadDotEnv(path) {
  const values = {};
  if (!existsSync(path)) return values;
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

const dotenv = loadDotEnv(envFile);
const cloudflareBuild = process.env.SADAFM_CLOUDFLARE_BUILD === '1';
const cloudflarePreview = cloudflareBuild && process.env.SADAFM_CLOUDFLARE_PREVIEW === '1';
// Any hosted/CI build (Cloudflare Workers Builds, Vercel, generic CI) must
// never ship placeholder config, even when the dashboard build command is a
// generic `npm run build` that skips the Cloudflare staging script.
const hostedBuild = Boolean(
  process.env.VERCEL || process.env.CI || process.env.WORKERS_CI || process.env.CF_PAGES || cloudflareBuild,
);
// Public production Auth0 SPA config: already visible in the production
// bundle and README, not a secret. Used only when build variables are absent
// (e.g. a branch preview project without dashboard build variables) so
// sign-in reaches the real tenant instead of a placeholder domain. The
// preview origin still needs to be allowed in Auth0 for login to complete.
const PUBLIC_AUTH0 = {
  domain: 'dev-fffl5f080xabhazz.us.auth0.com',
  clientId: 'LBZ64XuaiCQWOksIehjOSF7S8xWoq498',
  audience: 'https://api.jtalk.app',
};

function get(name) {
  const value = process.env[name] ?? dotenv[name] ?? '';
  // Treat copied placeholder values as missing so they can never ship.
  return /^YOUR_[A-Z0-9_]+$/.test(value.trim()) ? '' : value;
}

function serviceOrigin(name, fallback) {
  try {
    const url = new URL(get(name) || fallback);
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.origin;
  } catch {
    // Use the Render origin when a local service URL is malformed.
  }
  return fallback;
}

const userServiceOrigin = serviceOrigin(
  'USER_SERVICE_URL',
  'https://sadafm-user-service-c940e44af56e.herokuapp.com',
);
const voiceServiceOrigin = serviceOrigin(
  'VOICE_SERVICE_URL',
  'https://sadafm-live-service-32476a473f89.herokuapp.com',
);

const values = {
  auth0Domain: get('NG_APP_AUTH0_DOMAIN') || PUBLIC_AUTH0.domain,
  auth0ClientId: get('NG_APP_AUTH0_CLIENT_ID') || PUBLIC_AUTH0.clientId,
  auth0Audience: get('NG_APP_AUTH0_AUDIENCE') || PUBLIC_AUTH0.audience,
  apiBaseUrl: get('NG_APP_API_BASE_URL') || '/api',
  messagingEnabled: get('NG_APP_MESSAGING_ENABLED') === 'true',
  notificationsStreamUrl: get('NG_APP_NOTIFICATIONS_STREAM_URL'),
  firebaseApiKey: get('NG_APP_FIREBASE_API_KEY'),
  firebaseAuthDomain: get('NG_APP_FIREBASE_AUTH_DOMAIN'),
  firebaseProjectId: get('NG_APP_FIREBASE_PROJECT_ID'),
  firebaseStorageBucket: get('NG_APP_FIREBASE_STORAGE_BUCKET'),
  firebaseMessagingSenderId: get('NG_APP_FIREBASE_MESSAGING_SENDER_ID'),
  firebaseAppId: get('NG_APP_FIREBASE_APP_ID'),
  firebaseVapidKey: get('NG_APP_FIREBASE_VAPID_KEY'),
  cloudflareWebAnalyticsToken: cloudflareBuild && !cloudflarePreview ? get('NG_APP_CLOUDFLARE_WEB_ANALYTICS_TOKEN') : '',
  gaMeasurementId: cloudflarePreview ? '' : get('NG_APP_GA_MEASUREMENT_ID'),
  grafanaFaroCollectorUrl: cloudflarePreview ? '' : get('NG_APP_GRAFANA_FARO_COLLECTOR_URL'),
  grafanaFaroAppKey: cloudflarePreview ? '' : get('NG_APP_GRAFANA_FARO_APP_KEY'),
  klipyApiKey: get('NG_APP_KLIPY_API_KEY'),
};

const required = [
  ['NG_APP_KLIPY_API_KEY', 'klipyApiKey'],
  // Firebase Cloud Messaging (project "SadaFM Push"): the web app config is
  // client-side by design, but push breaks silently without it, so fail loudly.
  ['NG_APP_FIREBASE_API_KEY', 'firebaseApiKey'],
  ['NG_APP_FIREBASE_AUTH_DOMAIN', 'firebaseAuthDomain'],
  ['NG_APP_FIREBASE_PROJECT_ID', 'firebaseProjectId'],
  ['NG_APP_FIREBASE_STORAGE_BUCKET', 'firebaseStorageBucket'],
  ['NG_APP_FIREBASE_MESSAGING_SENDER_ID', 'firebaseMessagingSenderId'],
  ['NG_APP_FIREBASE_APP_ID', 'firebaseAppId'],
  ['NG_APP_FIREBASE_VAPID_KEY', 'firebaseVapidKey'],
  // Google Analytics 4 (property "SadaFM"): the tag must not silently stay
  // off in production, so fail loudly like the Firebase vars.
  ...(cloudflarePreview ? [] : [['NG_APP_GA_MEASUREMENT_ID', 'gaMeasurementId']]),
];
const missing = required.filter(([name]) => !get(name)).map(([name]) => name);

if (missing.length > 0) {
  const message =
    `generate-environment: missing required environment variables: ${missing.join(', ')}. ` +
    'Set hosting build variables or use a local .env file — see .env.example.';
  if (process.env.VERCEL || cloudflareBuild) {
    throw new Error(message);
  }
  // Generic hosted preview / local: degrade gracefully with empty optional
  // config (GIF search, push, GA off) and the public Auth0 defaults above.
  // Never emit placeholder values.
  console.warn(
    `[generate-environment] WARNING: ${message} ${hostedBuild ? 'Hosted build' : 'Local build'} continuing with public Auth0 defaults; GIF search, push notifications and Google Analytics stay disabled until their vars are set.`,
  );
  // No placeholders for the Firebase vars: an empty config makes the app
  // report push as unsupported instead of showing a soft-ask that can never
  // subscribe.
}

const header =
  '// Generated at build time by scripts/generate-environment.mjs — do not edit by hand\n' +
  '// and do not put real values here. Values come from Vercel env vars (production)\n' +
  '// or a local .env file (see .env.example).\n';

function render(production) {
  const streamUrl = production
    ? values.notificationsStreamUrl ||
      (cloudflareBuild ? '/api/v1/notifications/stream' : 'https://sadafm-user-service-c940e44af56e.herokuapp.com/api/v1/notifications/stream')
    : '/api/v1/notifications/stream';
  return (
    `${header}import type { AppEnvironment } from './app-environment';\n` +
    `\n` +
    `export const environment: AppEnvironment = {\n` +
    `  production: ${production},\n` +
    `  messagingEnabled: ${values.messagingEnabled},\n` +
    `  cloudflareWebAnalyticsToken: ${JSON.stringify(production ? values.cloudflareWebAnalyticsToken : '')},\n` +
    `  apiBaseUrl: '${values.apiBaseUrl}',\n` +
    `  userServiceOrigin: '${userServiceOrigin}',\n` +
    `  voiceServiceOrigin: '${voiceServiceOrigin}',\n` +
    `  notificationsStreamUrl: '${streamUrl}',\n` +
    `  firebase: {\n` +
    `    apiKey: '${values.firebaseApiKey}',\n` +
    `    authDomain: '${values.firebaseAuthDomain}',\n` +
    `    projectId: '${values.firebaseProjectId}',\n` +
    `    storageBucket: '${values.firebaseStorageBucket}',\n` +
    `    messagingSenderId: '${values.firebaseMessagingSenderId}',\n` +
    `    appId: '${values.firebaseAppId}',\n` +
    `    vapidKey: '${values.firebaseVapidKey}',\n` +
    `  },\n` +
    `  gaMeasurementId: '${values.gaMeasurementId}',\n` +
    `  grafanaFaro: {\n` +
    `    collectorUrl: ${JSON.stringify(production ? '' : values.grafanaFaroCollectorUrl)},\n` +
    `    appKey: ${JSON.stringify(production ? '' : values.grafanaFaroAppKey)},\n` +
    `  },\n` +
    `  klipyApiKey: '${values.klipyApiKey}',\n` +
    `  auth0: {\n` +
    `    domain: '${values.auth0Domain}',\n` +
    `    clientId: '${values.auth0ClientId}',\n` +
    `    audience: '${values.auth0Audience}',\n` +
    `  },\n` +
    `};\n`
  );
}

writeFileSync(join(root, 'src/environments/environment.ts'), render(true));
writeFileSync(join(root, 'src/environments/environment.development.ts'), render(false));
console.log(
  '[generate-environment] Wrote src/environments/environment.ts and src/environments/environment.development.ts',
);

// Firebase Cloud Messaging background-message worker. Generated at build time
// (gitignored, like environment.ts) from the same NG_APP_FIREBASE_* vars.
// Registered by the app under the /firebase-cloud-messaging-push-scope scope
// so it never takes over page control and never conflicts with the app's own
// service worker (public/sw.js / ngsw). Clicks and messages are forwarded to
// open app tabs with the same SADA_PUSH_* shapes the app already listens for.
const firebaseConfig = {
  apiKey: values.firebaseApiKey,
  authDomain: values.firebaseAuthDomain,
  projectId: values.firebaseProjectId,
  storageBucket: values.firebaseStorageBucket,
  messagingSenderId: values.firebaseMessagingSenderId,
  appId: values.firebaseAppId,
};

const firebaseSw = `// Generated at build time by scripts/generate-environment.mjs — do not edit by hand.
// Firebase Cloud Messaging background-message worker (project "SadaFM Push").
// Registered under the /firebase-cloud-messaging-push-scope scope so it never
// takes over page control and never conflicts with the app's own service
// worker (public/sw.js / ngsw).

// Register before Firebase's listener: the SDK normally forwards to a visible
// client without displaying a notification. WebKit requires a visible OS
// notification for each handled Web Push event, even with an open client.
self.addEventListener('push', (event) => {
  const ua = self.navigator?.userAgent || '';
  const ios = /iPhone|iPad|iPod|Macintosh.*Mobile/i.test(ua);
  const safari = /Version[/][0-9.]+.*Safari[/]/i.test(ua);
  if (!/AppleWebKit/i.test(ua) || (!ios && !safari)) return;
  let payload;
  try { payload = event.data?.json(); } catch { return; }
  const data = payload?.data;
  if (readNonEmptyString(data, 'type') !== MESSAGING_PUSH_TYPE) return;
  event.stopImmediatePropagation();
  event.waitUntil(queueMessagingPush(data, true));
});

importScripts('https://www.gstatic.com/firebasejs/12.19.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/12.19.0/firebase-messaging-compat.js');

firebase.initializeApp(${JSON.stringify(firebaseConfig)});

const messaging = firebase.messaging();
const MESSAGING_PUSH_TYPE = 'MESSAGING_NOTICE';
const MESSAGING_PUSH_CACHE = 'sadafm-messaging-push-v1';
const MESSAGING_PUSH_ACCOUNT_PATH = '/__sadafm_messaging_push_account__';
const MESSAGING_PUSH_HANDOFF_PATH = '/__sadafm_messaging_push_handoff__';
const MESSAGING_PUSH_HANDOFF_LOCK = 'sadafm-messaging-push-handoff';
const MESSAGING_PUSH_HANDOFF_TTL_MS = 60_000;
let messagingPushQueue = Promise.resolve();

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
      return parsed.pathname + parsed.search + parsed.hash;
    }
  } catch {
    // Ignore malformed URLs.
  }
  return null;
}

// Same deep-link rules as the app (resolveNotificationTargetUrl): room URL for
// room events, /people for new followers, /notifications otherwise. The server
// already sends data.url, so this is only a fallback.
function resolvePushTargetUrl(data) {
  const direct =
    normalizeSameOriginPath(readNonEmptyString(data, 'url')) ||
    normalizeSameOriginPath(readNonEmptyString(data, 'clickUrl'));
  if (direct) return direct;
  const type = readNonEmptyString(data, 'type');
  const referenceId = readNonEmptyString(data, 'referenceId');
  const actorName = readNonEmptyString(data, 'actorName');
  if (type === 'NEW_FOLLOWER') {
    return actorName && actorName.length >= 2
      ? '/people?q=' + encodeURIComponent(actorName)
      : '/people';
  }
  if (referenceId) {
    return '/room/' + encodeURIComponent(referenceId);
  }
  return '/notifications';
}

function readMessagingPush(data) {
  const accountId = readNonEmptyString(data, 'accountId');
  const eventId = readNonEmptyString(data, 'eventId');
  const conversationId = readNonEmptyString(data, 'conversationId');
  if (!accountId || !eventId || !conversationId ||
      [accountId, eventId, conversationId].some((value) => value.length > 128)) return null;
  const rawKind = readNonEmptyString(data, 'kind');
  const kind = rawKind === 'ROOM_INVITE' ? 'MESSAGE' : rawKind;
  return {
    type: MESSAGING_PUSH_TYPE, accountId, eventId, conversationId,
    ...(kind === 'REQUEST' || kind === 'MESSAGE' ? { kind } : {}),
  };
}

async function messagingPushAccount(cache) {
  const key = new URL(MESSAGING_PUSH_ACCOUNT_PATH, self.location.origin);
  return (await (await cache.match(key))?.text()) || null;
}

function showGenericPush() {
  // No data, tag or text derived from an unbound account.
  return self.registration.showNotification('SadaFM', {
    body: 'Open SadaFM to continue.',
    icon: '/icons/icon-192x192.png',
    tag: 'sadafm-general',
    silent: true,
  });
}

async function showMessagingPush(data, mustShow) {
  const notice = readMessagingPush(data);
  const cache = notice ? await caches.open(MESSAGING_PUSH_CACHE).catch(() => null) : null;
  if (!cache) {
    if (mustShow) await showGenericPush();
    return;
  }
  const tag = 'dm-' + notice.conversationId;
  const eventIdentity = notice.accountId + ':' + notice.eventId;
  const dedupPrefix = new URL('/__sadafm_messaging_push_seen__/', self.location.origin);
  const eventKey = new URL(encodeURIComponent(eventIdentity), dedupPrefix);
  if (!mustShow && await cache.match(eventKey).catch(() => undefined)) return;
  if (notice.accountId !== await messagingPushAccount(cache).catch(() => null)) {
    if (mustShow) await showGenericPush();
    return;
  }
  // Only the account-bound, explicit preview fields are eligible for display.
  // Requests are always generic; no preview is copied into notification click data.
  const request = notice.kind === 'REQUEST';
  const preview = request ? null : readNonEmptyString(data, 'preview')?.slice(0, 120);
  const sender = preview ? readNonEmptyString(data, 'senderName')?.slice(0, 80) : null;
  await self.registration.showNotification(request ? 'New message request' : sender || 'SadaFM', {
    body: request ? 'Open Requests to review' : preview || 'New chat activity',
    icon: '/icons/icon-192x192.png',
    tag,
    silent: true,
    data: notice,
  });
  // On WebKit a repeated push must still call showNotification. Its unchanged
  // notification tag replaces the first visible entry rather than stacking it.
  await cache.put(eventKey, new Response('1'));
  const keys = (await cache.keys()).filter((key) => key.url.startsWith(dedupPrefix.href));
  await Promise.all(keys.slice(0, Math.max(0, keys.length - 128)).map((key) => cache.delete(key)));
}

function queueMessagingPush(data, mustShow = false) {
  // Serialize the check/show/mark cycle for duplicate Firebase deliveries.
  messagingPushQueue = messagingPushQueue
    .then(() => showMessagingPush(data, mustShow))
    .catch(() => undefined);
  return messagingPushQueue;
}

messaging.onBackgroundMessage((payload) => {
  const data = (payload && payload.data) || {};
  if (readNonEmptyString(data, 'type') === MESSAGING_PUSH_TYPE) {
    return queueMessagingPush(data);
  }
  const notification = (payload && payload.notification) || {};
  const url = resolvePushTargetUrl(data);
  const show = self.registration.showNotification(notification.title || 'SadaFM', {
    body: notification.body || '',
    icon: '/icons/icon-192x192.png',
    data: { ...data, url },
  });
  // Let any open app tab update its inbox/badge while backgrounded.
  const forward = self.clients
    .matchAll({ type: 'window', includeUncontrolled: true })
    .then((clientList) => {
      for (const client of clientList) {
        client.postMessage({ type: 'SADA_PUSH_MESSAGE', payload });
      }
    })
    .catch(() => undefined);
  return Promise.all([show, forward]);
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  if (event.notification.tag === 'sadafm-general') {
    event.waitUntil((async () => {
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const existing = clients.find((client) => 'focus' in client);
      await (existing ? existing.focus() : self.clients.openWindow('/'));
    })().catch(() => undefined));
    return;
  }
  if (readNonEmptyString(data, 'type') === MESSAGING_PUSH_TYPE) {
    event.waitUntil((async () => {
      const notice = readMessagingPush(data);
      const cache = await caches.open(MESSAGING_PUSH_CACHE);
      if (!notice || notice.accountId !== await messagingPushAccount(cache)) return;
      const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const existing = clientList.find((client) => 'focus' in client);
      if (existing) {
        await existing.focus();
        existing.postMessage({ type: 'SADA_PUSH_CLICK', data: notice });
      } else {
        // Open a generic URL. Only the authenticated app can consume the one-time handoff.
        const locks = self.navigator?.locks;
        if (notice.kind && locks?.request) {
          await locks.request(MESSAGING_PUSH_HANDOFF_LOCK, async () => {
            if (notice.accountId !== await messagingPushAccount(cache)) return;
            const key = new URL(MESSAGING_PUSH_HANDOFF_PATH, self.location.origin);
            await cache.put(key, new Response(JSON.stringify({
              accountId: notice.accountId,
              conversationId: notice.conversationId,
              kind: notice.kind,
              expiresAt: Date.now() + MESSAGING_PUSH_HANDOFF_TTL_MS,
            })));
          }).catch(() => undefined);
        }
        await self.clients.openWindow('/chats');
      }
    })().catch(() => undefined));
    return;
  }
  const url = resolvePushTargetUrl(data);
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        const existing = clientList.find((c) => 'focus' in c);
        const target = existing ? existing.focus() : self.clients.openWindow(url);
        return Promise.resolve(target).then((client) => {
          if (client) {
            client.postMessage({
              type: 'SADA_PUSH_CLICK',
              data,
              url,
              notificationId: readNonEmptyString(data, 'notificationId'),
            });
          }
          return undefined;
        });
      }),
  );
});
`;

writeFileSync(join(root, 'public/firebase-messaging-sw.js'), firebaseSw);
console.log('[generate-environment] Wrote public/firebase-messaging-sw.js');
