import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

execFileSync(process.execPath, [new URL('./generate-environment.mjs', import.meta.url).pathname]);
const script = readFileSync(new URL('../public/firebase-messaging-sw.js', import.meta.url), 'utf8');

function worker(userAgent = '') {
  const values = new Map([['https://sadafm.test/__sadafm_messaging_push_account__', 'account-a']]);
  const notifications = [];
  const windows = [];
  const listeners = {};
  let onBackgroundMessage;
  const self = {
    location: { origin: 'https://sadafm.test' },
    navigator: { userAgent, locks: { request: async (_name, callback) => callback() } },
    registration: {
      showNotification: async (title, settings) => notifications.push({ title, settings }),
    },
    clients: {
      matchAll: async () => [],
      openWindow: async (path) => windows.push(path),
    },
    addEventListener: (name, listener) => {
      listeners[name] = listener;
    },
  };
  runInNewContext(script, {
    self,
    URL,
    Response,
    importScripts: () => undefined,
    firebase: {
      initializeApp: () => undefined,
      messaging: () => ({
        onBackgroundMessage: (handler) => {
          onBackgroundMessage = handler;
        },
      }),
    },
    caches: {
      open: async () => ({
        match: async (key) =>
          values.has(String(key)) ? new Response(values.get(String(key))) : undefined,
        put: async (key, response) => values.set(String(key), await response.text()),
        keys: async () => [...values.keys()].map((url) => ({ url })),
        delete: async (key) => values.delete(key.url),
      }),
    },
  });
  return { values, self, notifications, windows, listeners, onBackgroundMessage };
}

test('private push is account-bound, generic, data-only, deduplicated and routes to Chats', async () => {
  const w = worker();
  const data = {
    type: 'MESSAGING_NOTICE',
    eventId: 'event-1',
    accountId: 'account-a',
    conversationId: 'thread-1',
    kind: 'REQUEST',
    actorName: 'Private Alice',
    senderName: 'Private Alice',
    preview: 'Do not show a request preview',
    url: '/notifications',
  };
  await w.onBackgroundMessage({ data: { ...data, accountId: 'wrong-account' } });
  assert.equal(w.notifications.length, 0);
  await Promise.all([
    w.onBackgroundMessage({ data, notification: { title: 'Private Alice', body: 'Private body' } }),
    w.onBackgroundMessage({ data }),
  ]);
  assert.equal(w.notifications.length, 1);
  assert.equal(w.notifications[0].title, 'New message request');
  assert.equal(w.notifications[0].settings.body, 'Open Requests to review');
  assert.equal(w.notifications[0].settings.tag, 'dm-thread-1');
  assert.equal(w.notifications[0].settings.data.actorName, undefined);
  assert.equal(w.notifications[0].settings.data.url, undefined);

  async function click() {
    let pending;
    w.listeners.notificationclick({
      notification: { close: () => undefined, data: w.notifications[0].settings.data },
      waitUntil: (promise) => (pending = promise),
    });
    await pending;
  }
  await click();
  assert.deepEqual(w.windows, ['/chats']);
  const handoffKey = 'https://sadafm.test/__sadafm_messaging_push_handoff__';
  const handoff = JSON.parse(w.values.get(handoffKey));
  assert.deepEqual(Object.keys(handoff).sort(), [
    'accountId',
    'conversationId',
    'expiresAt',
    'kind',
  ]);
  assert.equal(handoff.accountId, 'account-a');
  assert.equal(handoff.conversationId, 'thread-1');
  assert.equal(handoff.kind, 'REQUEST');
  assert.ok(handoff.expiresAt > Date.now() && handoff.expiresAt <= Date.now() + 60_000);
  w.values.delete(handoffKey);

  const posted = [];
  w.self.clients.matchAll = async () => [
    {
      focus: async () => undefined,
      postMessage: (message) => posted.push(message),
    },
  ];
  await click();
  assert.equal(posted[0].type, 'SADA_PUSH_CLICK');
  assert.equal(posted[0].data.conversationId, 'thread-1');
  assert.equal(w.values.has(handoffKey), false);

  w.values.clear();
  await click();
  assert.equal(posted.length, 1);
  assert.deepEqual(w.windows, ['/chats']);
});

test('distinct pushes in one conversation replace the same OS notification', async () => {
  const w = worker();
  const data = { type: 'MESSAGING_NOTICE', accountId: 'account-a', conversationId: 'thread-1', kind: 'MESSAGE' };
  await w.onBackgroundMessage({ data: { ...data, eventId: 'one' } });
  await w.onBackgroundMessage({ data: { ...data, eventId: 'two' } });
  await w.onBackgroundMessage({ data: { ...data, eventId: 'three', conversationId: 'thread-2' } });
  assert.deepEqual(w.notifications.map((row) => row.settings.tag), ['dm-thread-1', 'dm-thread-1', 'dm-thread-2']);
});

test('an accepted preview is rendered only for the matching account', async () => {
  const w = worker();
  const data = {
    type: 'MESSAGING_NOTICE',
    accountId: 'account-a',
    eventId: 'opt-in',
    conversationId: 'thread-1',
    kind: 'MESSAGE',
    senderName: 'Sam',
    preview: 'x'.repeat(160),
  };
  await w.onBackgroundMessage({ data: { ...data, accountId: 'other-account' } });
  assert.equal(w.notifications.length, 0);
  await w.onBackgroundMessage({ data });
  assert.equal(w.notifications[0].title, 'Sam');
  assert.equal(w.notifications[0].settings.body.length, 120);
  assert.equal(w.notifications[0].settings.data.preview, undefined);
  assert.equal(w.notifications[0].settings.data.senderName, undefined);
});

test('existing Alerts fallback routing is unchanged', async () => {
  const w = worker();
  await w.onBackgroundMessage({
    data: { type: 'NEW_FOLLOWER', actorName: 'Sample User' },
    notification: { title: 'Sample User followed you', body: '' },
  });
  assert.equal(w.notifications[0].settings.data.url, '/people?q=Sample%20User');
  assert.equal(w.notifications[0].title, 'Sample User followed you');
});

test('WebKit processes DM pushes visibly without routing stale or malformed data', async () => {
  const w = worker('Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148');
  const matching = {
    type: 'MESSAGING_NOTICE',
    accountId: 'account-a',
    eventId: 'event-b',
    conversationId: 'thread-b',
    kind: 'ROOM_INVITE',
    actorName: 'Private Alice',
  };
  async function push(data) {
    let stopped = false;
    let pending;
    w.listeners.push({
      data: { json: () => ({ data }) },
      stopImmediatePropagation: () => (stopped = true),
      waitUntil: (promise) => (pending = promise),
    });
    await pending;
    return stopped;
  }
  assert.equal(await push({ type: 'NEW_FOLLOWER' }), false);
  assert.equal(await push(matching), true);
  assert.equal(await push(matching), true);
  assert.equal(w.notifications.length, 2);
  assert.equal(w.notifications[0].settings.tag, 'dm-thread-b');
  assert.equal(w.notifications[0].settings.tag, w.notifications[1].settings.tag);
  assert.equal(w.notifications[0].settings.data.kind, 'MESSAGE');
  assert.equal(w.notifications[0].settings.data.actorName, undefined);
  await push({ ...matching, accountId: 'old-account', eventId: 'stale' });
  w.values.clear();
  await push(matching);
  await push({ type: 'MESSAGING_NOTICE' });
  for (const generic of w.notifications.slice(2)) {
    assert.equal(generic.settings.tag, 'sadafm-general');
    assert.equal(generic.settings.body, 'Open SadaFM to continue.');
    assert.equal(generic.settings.data, undefined);
  }
  assert.equal(w.notifications.length, 5);
  let pending;
  w.listeners.notificationclick({
    notification: { close: () => undefined, tag: w.notifications[4].settings.tag },
    waitUntil: (promise) => (pending = promise),
  });
  await pending;
  assert.deepEqual(w.windows, ['/']);
  assert.equal(w.values.size, 0);
});
