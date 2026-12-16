// Keep browser API calls same-origin while forwarding to the Render services.
// The DPoP interceptor signs the upstream service URL, and this proxy rewrites
// the Origin header so the backend validates the Render origin rather than localhost.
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
const userService = get('USER_SERVICE_URL', 'https://SadaFM-user-service.onrender.com');

const proxyTo = (target) => ({
  target,
  changeOrigin: true,
  headers: { origin: new URL(target).origin },
  // Local backends are plain http; only verify TLS for https targets.
  secure: target.startsWith('https://'),
});

module.exports = {
  '^/api/ws/chat
  '^/api/v1/notifications/internal(?:/|\\?|$)': proxyTo(liveCommunicationService),
  '^/api/v1/(conversations|message-requests)(?:/|\\?|$)': proxyTo(userService),
  '^/api/v1/users(?:/|\\?|$)': proxyTo(userService),
  '^/api/v1/notifications(?:/|\\?|$)': proxyTo(userService),
  '^/api(?:/|\\?|$)': proxyTo(liveCommunicationService),
};
: {
    ...proxyTo(userService),
    headers: {},
    ws: true,
    pathRewrite: { '^/api/ws/chat
  '^/api/v1/notifications/internal(?:/|\\?|$)': proxyTo(liveCommunicationService),
  '^/api/v1/(conversations|message-requests)(?:/|\\?|$)': proxyTo(userService),
  '^/api/v1/users(?:/|\\?|$)': proxyTo(userService),
  '^/api/v1/notifications(?:/|\\?|$)': proxyTo(userService),
  '^/api(?:/|\\?|$)': proxyTo(liveCommunicationService),
};
: '/ws/chat' },
  },
  '^/api/v1/conversations/socket-ticket
  '^/api/v1/notifications/internal(?:/|\\?|$)': proxyTo(liveCommunicationService),
  '^/api/v1/(conversations|message-requests)(?:/|\\?|$)': proxyTo(userService),
  '^/api/v1/users(?:/|\\?|$)': proxyTo(userService),
  '^/api/v1/notifications(?:/|\\?|$)': proxyTo(userService),
  '^/api(?:/|\\?|$)': proxyTo(liveCommunicationService),
};
: { ...proxyTo(userService), headers: {} },
  '^/api/v1/notifications/internal(?:/|\\?|$)': proxyTo(liveCommunicationService),
  '^/api/v1/(conversations|message-requests)(?:/|\\?|$)': proxyTo(userService),
  '^/api/v1/users(?:/|\\?|$)': proxyTo(userService),
  '^/api/v1/notifications(?:/|\\?|$)': proxyTo(userService),
  '^/api(?:/|\\?|$)': proxyTo(liveCommunicationService),
};
