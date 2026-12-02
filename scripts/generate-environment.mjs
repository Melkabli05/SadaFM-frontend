// Generates src/environments/environment.ts (production) and
// src/environments/environment.development.ts from environment variables,
// so the Auth0 tenant config lives in Vercel (or a local .env file),
// not in the repository.
//
// Sources, in order of precedence:
//   1. process.env (Vercel exposes project env vars at build time)
//   2. a local .env file (gitignored; see .env.example)
//
// Required: NG_APP_AUTH0_DOMAIN, NG_APP_AUTH0_CLIENT_ID, NG_APP_AUTH0_AUDIENCE,
// NG_APP_KLIPY_API_KEY (the KLIPY key ships in the frontend bundle: it is a
// client-side key for browser-originated GIF search, not a server secret).
// Optional: NG_APP_API_BASE_URL (defaults to '/api').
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

function get(name) {
  return process.env[name] ?? dotenv[name] ?? '';
}

const values = {
  auth0Domain: get('NG_APP_AUTH0_DOMAIN'),
  auth0ClientId: get('NG_APP_AUTH0_CLIENT_ID'),
  auth0Audience: get('NG_APP_AUTH0_AUDIENCE'),
  apiBaseUrl: get('NG_APP_API_BASE_URL') || '/api',
  notificationsStreamUrl: get('NG_APP_NOTIFICATIONS_STREAM_URL'),
  vapidPublicKey: get('NG_APP_VAPID_PUBLIC_KEY'),
  klipyApiKey: get('NG_APP_KLIPY_API_KEY'),
};

const required = [
  ['NG_APP_AUTH0_DOMAIN', 'auth0Domain'],
  ['NG_APP_AUTH0_CLIENT_ID', 'auth0ClientId'],
  ['NG_APP_AUTH0_AUDIENCE', 'auth0Audience'],
  ['NG_APP_KLIPY_API_KEY', 'klipyApiKey'],
];
const missing = required.filter(([name]) => !get(name)).map(([name]) => name);

if (missing.length > 0) {
  const message =
    `generate-environment: missing required environment variables: ${missing.join(', ')}. ` +
    'Set them in Vercel (Project Settings -> Environment Variables) or in a local .env file — see .env.example.';
  if (process.env.VERCEL) {
    throw new Error(message);
  }
  console.warn(`[generate-environment] WARNING: ${message} Using placeholder values — Auth0 login and GIF search will not work until they are set.`);
  values.auth0Domain ||= 'YOUR_AUTH0_DOMAIN';
  values.auth0ClientId ||= 'YOUR_AUTH0_CLIENT_ID';
  values.auth0Audience ||= 'YOUR_AUTH0_AUDIENCE';
  values.klipyApiKey ||= 'YOUR_KLIPY_API_KEY';
}

const header =
  '// Generated at build time by scripts/generate-environment.mjs — do not edit by hand\n' +
  '// and do not put real values here. Values come from Vercel env vars (production)\n' +
  '// or a local .env file (see .env.example).\n';

function render(production) {
  const streamUrl =
    values.notificationsStreamUrl ||
    (production
      ? 'https://SadaFM-user-service.onrender.com/api/v1/notifications/stream'
      : '/api/v1/notifications/stream');
  return (
    `${header}import type { AppEnvironment } from './app-environment';\n` +
    `\n` +
    `export const environment: AppEnvironment = {\n` +
    `  production: ${production},\n` +
    `  apiBaseUrl: '${values.apiBaseUrl}',\n` +
    `  notificationsStreamUrl: '${streamUrl}',\n` +
    `  vapidPublicKey: '${values.vapidPublicKey}',\n` +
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
writeFileSync(
  join(root, 'src/environments/environment.development.ts'),
  render(false),
);
console.log(
  '[generate-environment] Wrote src/environments/environment.ts and src/environments/environment.development.ts',
);
