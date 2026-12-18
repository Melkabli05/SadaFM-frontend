const USER_ORIGIN = 'https://sadafm-user-service.onrender.com';
const LIVE_ORIGIN = 'https://live-communication-service.onrender.com';

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "frame-ancestors 'none'; object-src 'none'; base-uri 'self';",
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'microphone=(self), camera=()',
};

const PRIVATE_HEADERS = { ...SECURITY_HEADERS, 'Cache-Control': 'private, no-store' };
const USER_ROUTE = /^\/api\/v1\/(users|notifications|conversations|message-requests)(?:\/|$)/;
const INTERNAL_ROUTE = /^\/api\/v1\/notifications\/internal(?:\/|$)/i;
const LEGACY_CRON = /^\/api\/keep-alive\/?$/i;
const ORIGIN_CACHE_ROUTE = /^\/api\/v1\/users\/(?:[^/]+\/avatar\/|me\/preferences(?:\/|$))/;
const WWW_HOST = 'www.sadafm.com';
const APEX_HOST = 'sadafm.com';
// Short/lowercase aliases for the canonical brand assets. Static asset
// matching is case-sensitive, so these paths otherwise fall through to the
// SPA not-found page instead of serving the existing images.
const ASSET_ALIASES = new Map([
  ['/icons/icon-192.png', '/icons/icon-192x192.png'],
  ['/icons/icon-512.png', '/icons/icon-512x512.png'],
  ['/brand/sadafm-mark.svg', '/brand/SadaFM-mark.svg'],
]);

function unavailable(status, error) {
  return Response.json({ error }, { status, headers: PRIVATE_HEADERS });
}

export default {
  async fetch(request, env) {
    const incoming = new URL(request.url);
    if (incoming.hostname === WWW_HOST) {
      const apex = new URL(incoming);
      apex.protocol = 'https:';
      apex.hostname = APEX_HOST;
      apex.port = '';
      return Response.redirect(apex, 308);
    }
    const alias = ASSET_ALIASES.get(incoming.pathname);
    if (alias && ['GET', 'HEAD'].includes(request.method)) {
      const canonical = new URL(incoming);
      canonical.pathname = alias;
      canonical.search = '';
      return env.ASSETS.fetch(new Request(canonical, request));
    }
    if (incoming.pathname !== '/api' && !incoming.pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }

    let path;
    try {
      path = decodeURIComponent(incoming.pathname);
    } catch {
      return unavailable(400, 'Invalid API path');
    }

    // Do not forward ambiguous separators, dot-segments or double-encoded paths.
    if (/%[0-9a-f]{2}/i.test(path) || /%2f|%5c/i.test(incoming.pathname) ||
        path.includes('//') || path.includes(';') || path.includes('\\') || /(?:^|\/)\.{1,2}(?:\/|$)/.test(path)) {
      return unavailable(400, 'Invalid API path');
    }
    if (INTERNAL_ROUTE.test(path) || LEGACY_CRON.test(path)) {
      return unavailable(404, 'Not found');
    }

    const chatSocket = path === '/api/ws/chat';
    if (chatSocket && (request.method !== 'GET' ||
        request.headers.get('Upgrade')?.toLowerCase() !== 'websocket' || incoming.search)) {
      return unavailable(400, 'Invalid chat WebSocket upgrade');
    }
    const upstream = new URL(chatSocket || USER_ROUTE.test(path) ? USER_ORIGIN : LIVE_ORIGIN);
    upstream.pathname = chatSocket ? '/ws/chat' : incoming.pathname;
    upstream.search = incoming.search;
    const forwarded = new Request(upstream, request);
    forwarded.headers.delete('host');

    let response;
    try {
      response = await fetch(forwarded, { redirect: 'manual', cache: 'no-store' });
    } catch {
      return unavailable(502, 'Upstream unavailable');
    }

    // Preserve the platform's WebSocket upgrade object. Rewrapping a 101 Response drops it.
    if (chatSocket && response.status === 101) return response;

    // Never follow a redirect with the caller's Authorization header.
    if (response.status >= 300 && response.status < 400 && response.headers.has('Location')) {
      return unavailable(502, 'Unexpected upstream redirect');
    }

    const headers = new Headers(response.headers);
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      headers.set(name, value);
    }
    // Do not broaden the browser caching exception beyond the existing Vercel routes;
    // preserve whatever cache policy the origin actually sends there.
    if (!['GET', 'HEAD'].includes(request.method) || !ORIGIN_CACHE_ROUTE.test(path)) {
      headers.set('Cache-Control', 'private, no-store');
    }
    headers.set('X-Accel-Buffering', 'no');

    // Pass the body stream through untouched, including event-stream responses.
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  },
};
