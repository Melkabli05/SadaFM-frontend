import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import worker from './worker.mjs';

const APP = 'https://sadafm-web-preview.example';
const USER = 'https://sadafm-user-service-c940e44af56e.herokuapp.com';
const LIVE = 'https://sadafm-live-service-32476a473f89.herokuapp.com';

test('routes user, notification and live requests without altering query strings', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ ok: true }));
  for (const [path, origin] of [
    ['/api/v1/users', USER],
    ['/api/v1/users/me/preferences', USER],
    ['/api/v1/notifications?cursor=a%2Fb', USER],
    ['/api/v1/notifications/stream', USER],
    ['/api/v1/dm/conversations/thread/changes?afterSequence=7', USER],
    ['/api/v1/dm-extra', LIVE],
    ['/api/v1/conversations-other', LIVE],
    ['/api/v1/rooms?limit=20', LIVE],
    ['/api/v1/users-other', LIVE],
  ]) {
    const response = await worker.fetch(new Request(APP + path), {});
    assert.equal(response.status, 200);
    assert.equal(fetch.mock.calls.at(-1).arguments[0].url, origin + path);
  }
});

test('preserves an authorized upload and the upstream HTTP status', async (t) => {
  t.mock.method(globalThis, 'fetch', async (request, options) => {
    assert.equal(request.method, 'PUT');
    assert.equal(request.headers.get('Authorization'), 'Bearer synthetic-test');
    assert.equal(request.headers.get('Content-Type'), 'image/png');
    assert.deepEqual(new Uint8Array(await request.arrayBuffer()), new Uint8Array([128, 19]));
    assert.deepEqual(options, { redirect: 'manual', cache: 'no-store' });
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'public' } });
  });
  const response = await worker.fetch(new Request(APP + '/api/v1/users/me/avatar', {
    method: 'PUT',
    headers: { Authorization: 'Bearer synthetic-test', 'Content-Type': 'image/png' },
    body: new Uint8Array([128, 19]),
  }), {});
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(response.body, null);
});

test('forwards SSE chunks before the connection closes', async (t) => {
  let controller;
  const body = new ReadableStream({ start(value) { controller = value; } });
  t.mock.method(globalThis, 'fetch', async () => new Response(body, {
    headers: { 'Content-Type': 'text/event-stream' },
  }));
  const response = await worker.fetch(new Request(APP + '/api/v1/notifications/stream'), {});
  assert.equal(response.headers.get('Content-Type'), 'text/event-stream');
  assert.equal(response.headers.get('X-Accel-Buffering'), 'no');
  const reader = response.body.getReader();
  controller.enqueue(new TextEncoder().encode('data: ready\n\n'));
  assert.equal(new TextDecoder().decode((await reader.read()).value), 'data: ready\n\n');
  controller.close();
  assert.equal((await reader.read()).done, true);
});

test('blocks internal notifications, ambiguous paths and the old cron endpoint', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({}));
  for (const [path, status] of [
    ['/api/v1/notifications/internal', 404],
    ['/api/v1/notifications/%69nternal/publish', 404],
    ['/api/v1/notifications%2Finternal', 400],
    ['/api/v1/notifications/%2569nternal/publish', 400],
    ['/api/v1/notifications/internal;param=1/publish', 400],
    ['/api/keep-alive', 404],
  ]) assert.equal((await worker.fetch(new Request(APP + path), {})).status, status);
  assert.equal(fetch.mock.callCount(), 0);
});

test('does not follow redirects or replace errors with the Angular shell', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.redirect('https://example.invalid/', 302));
  const request = new Request(APP + '/api/v1/users/me');
  assert.equal((await worker.fetch(request, {})).status, 502);
  assert.equal(fetch.mock.callCount(), 1);
  fetch.mock.mockImplementation(async () => Response.json({ error: 'unauthorized' }, { status: 401 }));
  assert.equal((await worker.fetch(request, {})).status, 401);
  fetch.mock.mockImplementation(async () => { throw new Error('connection failed'); });
  assert.equal((await worker.fetch(request, {})).status, 502);
});

test('preserves origin cache headers only on existing avatar/preference reads', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, {
    status: 304,
    headers: { 'Cache-Control': 'private, max-age=60', ETag: '"example"' },
  }));
  for (const [path, cacheControl] of [
    ['/api/v1/users/alex/avatar/123', 'private, max-age=60'],
    ['/api/v1/users/me/preferences', 'private, max-age=60'],
    ['/api/v1/users/me', 'private, no-store'],
  ]) {
    const response = await worker.fetch(new Request(APP + path), {});
    assert.equal(response.status, 304);
    assert.equal(response.headers.get('ETag'), '"example"');
    assert.equal(response.headers.get('Cache-Control'), cacheControl);
  }
});

test('defers other paths to the static asset binding', async () => {
  const request = new Request(APP + '/about');
  const asset = new Response('asset');
  const env = { ASSETS: { fetch(value) { assert.equal(value, request); return asset; } } };
  assert.equal(await worker.fetch(request, env), asset);
});

test('serves the CSR shell for private app routes without staged redirects', async () => {
  for (const path of ['/rooms', '/room/example', '/people', '/chats', '/notifications', '/profile']) {
    const env = { ASSETS: { fetch(value) {
      assert.equal(new URL(value.url).pathname, '/index.csr');
      return new Response('<html>shell</html>', { headers: { 'Content-Type': 'text/html' } });
    } } };
    const response = await worker.fetch(new Request(APP + path), env);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
    assert.equal(response.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  }
});

test('messages never inherit cacheable upstream headers', async (t) => {
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    assert.equal(options.cache, 'no-store');
    return Response.json([], { headers: { 'Cache-Control': 'public, max-age=60' } });
  });
  const result = await worker.fetch(new Request(APP + '/api/v1/dm/conversations'), {});
  assert.equal(result.headers.get('Cache-Control'), 'private, no-store');
});

test('retired chat paths return a private 404 without forwarding credentials', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('unexpected proxy'); });
  for (const path of ['/api/ws/chat', '/api/v1/conversations/socket-ticket', '/api/v1/message-requests/page']) {
    const result = await worker.fetch(new Request(APP + path, { headers: { Authorization: 'Bearer synthetic' } }), {});
    assert.equal(result.status, 404);
    assert.equal(result.headers.get('Cache-Control'), 'private, no-store');
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test('redirects www root and deep links to the apex, preserving path and query', async () => {
  for (const [from, to] of [
    ['https://www.sadafm.com/', 'https://sadafm.com/'],
    ['https://www.sadafm.com/?ref=share', 'https://sadafm.com/?ref=share'],
    ['https://www.sadafm.com/rooms?lang=en', 'https://sadafm.com/rooms?lang=en'],
    ['http://www.sadafm.com/room/example', 'https://sadafm.com/room/example'],
  ]) {
    const response = await worker.fetch(new Request(from), {
      ASSETS: { fetch() { throw new Error('www must redirect before assets'); } },
    });
    assert.equal(response.status, 308);
    assert.equal(response.headers.get('Location'), to);
  }
});

test('does not redirect the apex, preview or legacy Vercel origin', async () => {
  for (const origin of ['https://sadafm.com', APP, 'https://jtalk-mocha.vercel.app']) {
    const request = new Request(origin + '/');
    const asset = new Response('asset');
    const env = { ASSETS: { fetch(value) { assert.equal(value, request); return asset; } } };
    assert.equal(await worker.fetch(request, env), asset);
  }
});

test('serves short/lowercase brand asset aliases from the canonical files', async () => {
  const seen = [];
  const env = {
    ASSETS: {
      fetch(request) {
        seen.push(new URL(request.url).pathname);
        return new Response('image', { headers: { 'Content-Type': 'image/png' } });
      },
    },
  };
  for (const [alias, canonical] of [
    ['/icons/icon-192.png', '/icons/icon-192x192.png'],
    ['/icons/icon-512.png', '/icons/icon-512x512.png'],
    ['/brand/sadafm-mark.svg', '/brand/SadaFM-mark.svg'],
  ]) {
    const response = await worker.fetch(new Request('https://sadafm.com' + alias), env);
    assert.equal(response.status, 200);
    assert.equal(seen.at(-1), canonical);
  }
});

test('manifest, service worker and index icon references exist in public assets', () => {
  const root = new URL('../', import.meta.url);
  const manifest = JSON.parse(readFileSync(new URL('public/manifest.webmanifest', root), 'utf8'));
  const referenced = new Set();
  for (const icon of manifest.icons) referenced.add(icon.src);
  for (const shortcut of manifest.shortcuts ?? []) {
    for (const icon of shortcut.icons ?? []) referenced.add(icon.src);
  }
  const sw = readFileSync(new URL('public/sw.js', root), 'utf8');
  for (const match of sw.matchAll(/'(\/(?:brand|icons)\/[^']+)'/g)) referenced.add(match[1]);
  const index = readFileSync(new URL('src/index.html', root), 'utf8');
  for (const match of index.matchAll(/(?:href|src)="(\/(?:brand|icons)\/[^"]+)"/g)) {
    referenced.add(match[1]);
  }
  assert.ok(referenced.size >= 6);
  for (const path of referenced) {
    const file = new URL('public' + path, root);
    assert.ok(existsSync(file), `missing referenced asset ${path}`);
    const bytes = readFileSync(file);
    if (path.endsWith('.png')) {
      assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], path);
    }
    if (path.endsWith('.svg')) assert.match(bytes.toString('utf8'), /<svg[\s>]/, path);
  }
});

test('wrangler runs the Worker first for the root and asset aliases', () => {
  const root = new URL('../', import.meta.url);
  const wrangler = JSON.parse(readFileSync(new URL('wrangler.jsonc', root), 'utf8'));
  for (const route of ['/', '/api', '/api/*', '/icons/icon-192.png', '/icons/icon-512.png', '/brand/sadafm-mark.svg']) {
    assert.ok(wrangler.assets.run_worker_first.includes(route), `missing run_worker_first ${route}`);
  }
});
