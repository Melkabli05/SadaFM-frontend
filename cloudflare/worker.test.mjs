import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from './worker.mjs';

const APP = 'https://sadafm-web-preview.example';
const USER = 'https://sadafm-user-service.onrender.com';
const LIVE = 'https://live-communication-service.onrender.com';

test('routes user, notification and live requests without altering query strings', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ ok: true }));
  for (const [path, origin] of [
    ['/api/v1/users', USER],
    ['/api/v1/users/me/preferences', USER],
    ['/api/v1/notifications?cursor=a%2Fb', USER],
    ['/api/v1/notifications/stream', USER],
    ['/api/v1/conversations', USER],
    ['/api/v1/conversations/id/messages?before=30', USER],
    ['/api/v1/message-requests/page', USER],
    ['/api/v1/message-requests/id/accept', USER],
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
  const request = new Request(APP + '/room/example');
  const asset = new Response('asset');
  const env = { ASSETS: { fetch(value) { assert.equal(value, request); return asset; } } };
  assert.equal(await worker.fetch(request, env), asset);
});

test('messages never inherit cacheable upstream headers', async (t) => {
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    assert.equal(options.cache, 'no-store');
    return Response.json([], { headers: { 'Cache-Control': 'public, max-age=60' } });
  });
  const result = await worker.fetch(new Request(APP + '/api/v1/conversations'), {});
  assert.equal(result.headers.get('Cache-Control'), 'private, no-store');
});

test('forwards only the exact chat upgrade, preserving the 101 response and protocol', async (t) => {
  const upgrade = { status: 101, webSocket: {} };
  const fetch = t.mock.method(globalThis, 'fetch', async (request) => {
    assert.equal(request.url, USER + '/ws/chat');
    assert.equal(request.headers.get('Upgrade'), 'websocket');
    assert.equal(request.headers.get('Sec-WebSocket-Protocol'), 'sadafm-chat-v1, ticket.synthetic');
    return upgrade;
  });
  const request = new Request(APP + '/api/ws/chat', {
    headers: { Upgrade: 'websocket', 'Sec-WebSocket-Protocol': 'sadafm-chat-v1, ticket.synthetic' },
  });
  assert.equal(await worker.fetch(request, {}), upgrade);
  assert.equal((await worker.fetch(new Request(APP + '/api/ws/chat'), {})).status, 400);
  assert.equal((await worker.fetch(new Request(APP + '/api/ws/chat?token=not-allowed', request), {})).status, 400);
  assert.equal(fetch.mock.callCount(), 1);
});
