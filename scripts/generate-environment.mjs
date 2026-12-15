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
// (empty collector URL = Faro disabled, never a build failure).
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

function get(name) {
  return process.env[name] ?? dotenv[name] ?? '';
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
  'https://SadaFM-user-service.onrender.com',
);
const voiceServiceOrigin = serviceOrigin(
  'VOICE_SERVICE_URL',
  'https://live-communication-service.onrender.com',
);

const values = {
  auth0Domain: get('NG_APP_AUTH0_DOMAIN'),
  auth0ClientId: get('NG_APP_AUTH0_CLIENT_ID'),
  auth0Audience: get('NG_APP_AUTH0_AUDIENCE'),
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
  ['NG_APP_AUTH0_DOMAIN', 'auth0Domain'],
  ['NG_APP_AUTH0_CLIENT_ID', 'auth0ClientId'],
  ['NG_APP_AUTH0_AUDIENCE', 'auth0Audience'],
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
  console.warn(
    `[generate-environment] WARNING: ${message} Using placeholder values — Auth0 login and GIF search will not work until they are set. Push notifications stay disabled until the Firebase vars are set. Google Analytics stays disabled until NG_APP_GA_MEASUREMENT_ID is set.`,
  );
  values.auth0Domain ||= 'YOUR_AUTH0_DOMAIN';
  values.auth0ClientId ||= 'YOUR_AUTH0_CLIENT_ID';
  values.auth0Audience ||= 'YOUR_AUTH0_AUDIENCE';
  values.klipyApiKey ||= 'YOUR_KLIPY_API_KEY';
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
      (cloudflareBuild ? '/api/v1/notifications/stream' : 'https://SadaFM-user-service.onrender.com/api/v1/notifications/stream')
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
    `    collectorUrl: '${values.grafanaFaroCollectorUrl}',\n` +
    `    appKey: '${values.grafanaFaroAppKey}',\n` +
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

importScripts('https://www.gstatic.com/firebasejs/12.19.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/12.19.0/firebase-messaging-compat.js');

firebase.initializeApp(${JSON.stringify(firebaseConfig)});

const messaging = firebase.messaging();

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

messaging.onBackgroundMessage((payload) => {
  const data = (payload && payload.data) || {};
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
