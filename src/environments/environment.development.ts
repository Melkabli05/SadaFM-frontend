// Generated at build time by scripts/generate-environment.mjs — do not edit by hand
// and do not put real values here. Values come from Vercel env vars (production)
// or a local .env file (see .env.example).
import type { AppEnvironment } from './app-environment';

export const environment: AppEnvironment = {
  production: false,
  apiBaseUrl: '/api',
  notificationsStreamUrl: '/api/v1/notifications/stream',
  vapidPublicKey: '',
  klipyApiKey: 'YOUR_KLIPY_API_KEY',
  auth0: {
    domain: 'YOUR_AUTH0_DOMAIN',
    clientId: 'YOUR_AUTH0_CLIENT_ID',
    audience: 'YOUR_AUTH0_AUDIENCE',
  },
};
