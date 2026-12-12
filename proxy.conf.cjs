// Dev-server proxy for /api. By default it targets the production backends on
// Render, which is fine for browsing signed out but NOT for local sign-in:
// strict DPoP on production only accepts proofs for production origins, so a
// proof signed for http://localhost:4200/api/... is rejected ("htu is not
// this request's URI") and sign-in fails.
//
// For local sign-in, run both backends locally with the dev profile
// (MICRONAUT_ENVIRONMENTS=dev, see application-dev.yml in each service) and
// point this proxy at them in .env:
//   USER_SERVICE_URL=http://localhost:8081
//   VOICE_SERVICE_URL=http://localhost:8080
const { existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');

function loadDotEnv(path) {
  const values = {};
  if (!existsSync(path)) return values;
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    values[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }
  return values;
}

const dotenv = loadDotEnv(join(__dirname, '.env'));
const get = (name, fallback) => process.env[name] || dotenv[name] || fallback;

const liveCommunicationService = get(
  'VOICE_SERVICE_URL',
  'https://live-communication-service.onrender.com',
);
const userService = get(
  'USER_SERVICE_URL',
  'https://SadaFM-user-service.onrender.com',
);

const proxyTo = (target) => ({
  target,
  changeOrigin: true,
  // Local backends are plain http; only verify TLS for https targets.
  secure: target.startsWith('https://'),
});

module.exports = {
  '^/api/v1/notifications/internal(?:/|\\?|$)': proxyTo(liveCommunicationService),
  '^/api/v1/users(?:/|\\?|$)': proxyTo(userService),
  '^/api/v1/notifications(?:/|\\?|$)': proxyTo(userService),
  '^/api(?:/|\\?|$)': proxyTo(liveCommunicationService),
};
