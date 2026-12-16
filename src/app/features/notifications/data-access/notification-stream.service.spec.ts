import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '@auth0/auth0-angular';
import { from } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { vi } from 'vitest';
import {
  computeBackoffWithJitterMs,
  NotificationStreamService,
  parseRetryAfterMs,
  parseSseFrames,
} from './notification-stream.service';

describe('NotificationStreamService & SSE parser', () => {
  it('parses complete SSE frames, retains incomplete tails, and skips heartbeat comments', () => {
    const chunk1 =
      ':ping\n\nid: evt-1\nevent: notification\ndata: {"id":"1"}\n\nid: evt-2\ndata: {"id":"2"';
    const first = parseSseFrames(chunk1);
    expect(first.events).toEqual([{ id: 'evt-1', event: 'notification', data: '{"id":"1"}' }]);
    expect(first.remainder).toBe('id: evt-2\ndata: {"id":"2"');

    const second = parseSseFrames(`${first.remainder}}\n\n`);
    expect(second.events).toEqual([{ id: 'evt-2', event: null, data: '{"id":"2"}' }]);
    expect(second.remainder).toBe('');
  });

  it('preserves split CRLF framing and identifies only complete heartbeat markers', () => {
    const first = parseSseFrames(':connected\r');
    expect(first.heartbeat).toBe(false);
    const second = parseSseFrames(first.remainder + '\n\r');
    expect(second.heartbeat).toBe(false);
    expect(parseSseFrames(second.remainder + '\n').heartbeat).toBe(true);
    const data = parseSseFrames('event: notification\r\ndata: {"id"\r');
    const end = parseSseFrames(data.remainder + '\ndata: :"sample"}\r\n\r\n');
    expect(end.events).toEqual([{ id: null, event: 'notification', data: '{"id"\n:"sample"}' }]);
    expect(parseSseFrames(':non-protocol-comment\n\n').heartbeat).toBe(false);
    expect(parseSseFrames(':ping\r\r', true).heartbeat).toBe(true);
  });

  it('parses only an unambiguous canonical conversation scope', () => {
    const conversationId = '9a1cf65b-7916-4619-a3db-c8c011f01cf3';
    const frame = 'event: messaging.refresh\ndata: 4\n\n';
    expect(parseSseFrames(`:live chat ${conversationId}\n${frame}`).events).toEqual([
      { id: null, event: 'messaging.refresh', data: '4', live: true, conversationId },
    ]);
    expect(parseSseFrames(`:live chat wrong\n${frame}`).events).toEqual([
      { id: null, event: 'messaging.refresh', data: '4' },
    ]);
    expect(parseSseFrames(`:live chat ${conversationId}\n:live chat ${conversationId}\n${frame}`).events).toEqual([
      { id: null, event: 'messaging.refresh', data: '4' },
    ]);
  });

  it('keeps reconciliation quiet and recognizes only live messaging refresh hints', () => {
    const { events } = parseSseFrames(
      'event: messaging.refresh\ndata: 3\n\n:live\nevent: messaging.refresh\ndata: 4\n\n:live history\nevent: messaging.refresh\ndata: 5\n\n',
    );
    expect(events).toEqual([
      { id: null, event: 'messaging.refresh', data: '3' },
      { id: null, event: 'messaging.refresh', data: '4', live: true },
      { id: null, event: 'messaging.refresh', data: '5', live: true, history: true },
    ]);
  });

  it('computes jittered exponential backoff clamped between 2s and 30s and parses Retry-After', () => {
    expect(computeBackoffWithJitterMs(0, 0.5)).toBe(2000);
    expect(computeBackoffWithJitterMs(1, 0.5)).toBe(4000);
    expect(computeBackoffWithJitterMs(10, 1)).toBe(30_000);

    expect(parseRetryAfterMs('5')).toBe(5000);
    expect(parseRetryAfterMs('120')).toBe(60_000);
    expect(parseRetryAfterMs('1')).toBe(2000);
    expect(parseRetryAfterMs(null)).toBeNull();
  });

  it('connects with account-scoped DPoP headers, broadcasts eventId, and adopts sibling cursor on leader handoff', async () => {
    const originalFetch = globalThis.fetch;
    const originalBc = globalThis.BroadcastChannel;
    const posted: unknown[] = [];
    const channels: string[] = [];
    const listeners = new Map<string, (ev: MessageEvent) => void>();

    class FakeBroadcastChannel {
      constructor(public readonly name: string) {
        channels.push(name);
      }
      addEventListener(type: string, cb: (ev: MessageEvent) => void): void {
        listeners.set(type, cb);
      }
      postMessage(msg: unknown): void {
        posted.push(msg);
      }
      close(): void {
        return;
      }
    }
    Reflect.set(globalThis, 'BroadcastChannel', FakeBroadcastChannel);

    const notice = {
      id: 'notice-1',
      messageId: 'message-1',
      conversationId: 'thread-1',
      kind: 'MESSAGE',
      mediaType: 'VOICE',
      previewAllowed: false,
      soundAllowed: false,
    };
    const noticeData = JSON.stringify({ ...notice, body: 'must not escape transport' });
    const framedNotice = `event: messaging.notice\ndata: ${noticeData}\n\n`;

    let calls = 0;
    const capturedHeaders: Record<string, string>[] = [];
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      calls++;
      capturedHeaders.push((init?.headers as Record<string, string>) ?? {});
      const encoder = new TextEncoder();
      const body =
        calls === 1
          ? 'id: 2026-12-02T00:00:00Z|n1\ndata: {"id":"n1","actorId":"a1","actorName":"Alice","actorAvatar":null,"type":"HOST_WENT_LIVE","referenceId":"r1","title":"Live","body":"Join","read":false,"createdAt":"2026-12-02T00:00:00Z"}\n\nevent: messaging.refresh\ndata: 9007199254740993\n\nevent: messaging.refresh\ndata: 9007199254740993\n\n' +
            framedNotice +
            framedNotice +
            `id: stale-cursor\nevent: messaging.notice\ndata: ${JSON.stringify({ ...notice, id: 'replay' })}\n\n`
          : '';
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          if (body) controller.enqueue(encoder.encode(body));
          if (!body) controller.close();
          else init?.signal?.addEventListener('abort', () => controller.close(), { once: true });
        },
      });
      return new Response(stream, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      });
    });
    Reflect.set(globalThis, 'fetch', fetchMock);

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: AuthService,
          useValue: {
            getAccessTokenSilently: () => from([{ access_token: 'jwt-1', token_type: 'DPoP' }]),
            generateDpopProof: () => from(['proof-1']),
          },
        },
      ],
    });

    const service = TestBed.inject(NotificationStreamService);
    const received: string[] = [];
    const messagingReceived = vi.fn();
    const messagingSubscription = service.messagingNotices.subscribe(messagingReceived);
    const openSpy = vi.fn();
    const reconnectSpy = vi.fn();
    let current = true;
    const stop = service.start(
      {
        onNotification: (item) => received.push(item.id),
        onMarkOneRead: vi.fn(),
        onMarkAllRead: vi.fn(),
        onOpen: openSpy,
        onReconnect: reconnectSpy,
      },
      'account-1',
      () => current,
    );

    try {
      await vi.waitFor(() => expect(received).toEqual(['n1']));
      expect(channels).toEqual(['sadafm-notifications:account-1']);
      expect(service.messagingRefresh()).toBe(1);
      expect(messagingReceived.mock.calls).toEqual([[notice]]);
      expect(
        posted.filter((event) => (event as { type: string }).type === 'MESSAGING_NOTICE'),
      ).toEqual([{ type: 'MESSAGING_NOTICE', item: notice }]);
      expect(
        posted.filter((event) => (event as { type: string }).type === 'MESSAGING_REFRESH'),
      ).toEqual([{ type: 'MESSAGING_REFRESH', revision: '9007199254740993' }]);
      expect(openSpy).toHaveBeenCalledTimes(1);
      expect(service.streamHealthy()).toBe(true);
      expect(capturedHeaders[0]?.['Authorization']).toBe('DPoP jwt-1');
      expect(capturedHeaders[0]?.['DPoP']).toBe('proof-1');
      expect(posted).toEqual(
        expect.arrayContaining([
          { type: 'LEADER_HEARTBEAT' },
          expect.objectContaining({
            type: 'NEW_NOTIFICATION',
            eventId: '2026-12-02T00:00:00Z|n1',
          }),
        ]),
      );

      // Simulate receiving a sibling cursor broadcast and rollback message
      listeners.get('message')?.({
        data: {
          type: 'NEW_NOTIFICATION',
          eventId: 'cursor-sibling',
          item: {
            id: 'n2',
            actorId: 'a2',
            actorName: 'Bob',
            actorAvatar: null,
            type: 'NEW_FOLLOWER',
            referenceId: null,
            title: 'Bob followed you',
            body: null,
            read: false,
            createdAt: '2026-12-02T00:01:00Z',
          },
        },
      } as MessageEvent);
      expect(received).toEqual(['n1', 'n2']);
      const siblingNotice = { ...notice, id: 'sibling' };
      listeners.get('message')?.({
        data: { type: 'MESSAGING_NOTICE', item: siblingNotice },
      } as MessageEvent);
      expect(messagingReceived.mock.calls).toEqual([[notice], [siblingNotice]]);
      const beforeGap = service.messagingHistoryRevision();
      const conversationId = '9a1cf65b-7916-4619-a3db-c8c011f01cf3';
      // A follower can miss a cross-tab broadcast even when its leader's stream was contiguous.
      listeners.get('message')?.({
        data: { type: 'MESSAGING_REFRESH', revision: '9007199254740996', live: true, conversationId },
      } as MessageEvent);
      expect(service.messagingRefresh()).toBe(2);
      expect(service.messagingConversation()).toBeNull();
      expect(service.messagingHistoryRevision()).toBe(beforeGap + 1);
      expect(service.messagingRefreshLive()).toBe(false);
      listeners.get('message')?.({
        data: { type: 'MESSAGING_REFRESH', revision: '9007199254740997', live: true, conversationId },
      } as MessageEvent);
      expect(service.messagingRefresh()).toBe(3);
      expect(service.messagingRefreshLive()).toBe(true);
      expect(service.messagingConversation()).toBe(conversationId);
      current = false;
      listeners.get('message')?.({
        data: { type: 'MESSAGING_NOTICE', item: { ...notice, id: 'stale-account' } },
      } as MessageEvent);
      expect(messagingReceived).toHaveBeenCalledTimes(2);
      listeners.get('message')?.({
        data: { type: 'MESSAGING_REFRESH', revision: '9007199254740998' },
      } as MessageEvent);
      expect(service.messagingRefresh()).toBe(3);
    } finally {
      messagingSubscription.unsubscribe();
      stop();
      expect(service.streamHealthy()).toBe(false);
      Reflect.set(globalThis, 'fetch', originalFetch);
      Reflect.set(globalThis, 'BroadcastChannel', originalBc);
    }
  });

  it('exits cleanly without fetching when AuthService is absent', () => {
    const fetchSpy = vi.fn();
    const originalFetch = globalThis.fetch;
    Reflect.set(globalThis, 'fetch', fetchSpy);

    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    const service = TestBed.inject(NotificationStreamService);
    const stop = service.start({
      onNotification: vi.fn(),
      onMarkOneRead: vi.fn(),
      onMarkAllRead: vi.fn(),
    });
    try {
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      stop();
      Reflect.set(globalThis, 'fetch', originalFetch);
    }
  });
});

describe('SSE wire health and recovery', () => {
  const handlers = () => ({
    onNotification: vi.fn(),
    onMarkOneRead: vi.fn(),
    onMarkAllRead: vi.fn(),
    onOpen: vi.fn(),
    onReconnect: vi.fn(),
  });
  const originalUrl = environment.notificationsStreamUrl;

  function wire(contentType = 'text/event-stream', signal?: AbortSignal) {
    let queue: ReadableStreamDefaultController<Uint8Array>;
    let closed = false;
    const finish = () => {
      if (!closed) {
        closed = true;
        queue.close();
      }
    };
    const cancel = vi.fn(() => {
      closed = true;
    });
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        queue = controller;
      },
      cancel,
    });
    signal?.addEventListener('abort', finish, { once: true });
    const encoder = new TextEncoder();
    return {
      response: new Response(body, { status: 200, headers: { 'Content-Type': contentType } }),
      write: (frame: string) => queue.enqueue(encoder.encode(frame)),
      finish,
      cancel,
      signal,
    };
  }

  function setup() {
    const getToken = vi.fn((options?: { cacheMode?: string }) =>
      from([
        {
          access_token: options?.cacheMode === 'off' ? 'fresh-token' : 'cached-token',
          token_type: 'DPoP',
        },
      ]),
    );
    const generated = vi.fn(() => from(['signed-dpop']));
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: AuthService,
          useValue: { getAccessTokenSilently: getToken, generateDpopProof: generated },
        },
      ],
    });
    return { client: TestBed.inject(NotificationStreamService), getToken, generated };
  }

  beforeEach(() => {
    vi.useFakeTimers();
    Object.assign(environment, { notificationsStreamUrl: '/api/v1/notifications/stream' });
    vi.stubGlobal('BroadcastChannel', undefined);
  });

  afterEach(() => {
    Object.assign(environment, { notificationsStreamUrl: originalUrl });
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('falls back from a readable HTTP 200 with a wrong MIME type and waits for a verified handshake', async () => {
    Object.assign(environment, { notificationsStreamUrl: 'https://proxy.invalid/stream?region=eu' });
    const proxyHtml = wire('text/html');
    proxyHtml.write('<html>Proxy login</html>');
    const sse = wire('TEXT/EVENT-STREAM; charset=utf-8');
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(proxyHtml.response)
      .mockResolvedValueOnce(sse.response);
    vi.stubGlobal('fetch', fetch);
    const { client } = setup();
    const events = handlers();
    const stop = client.start(events);
    try {
      await vi.advanceTimersByTimeAsync(1);
      expect(client.streamEstablished()).toBe(false);
      expect(client.streamHealthy()).toBe(false);
      expect(proxyHtml.cancel).toHaveBeenCalledOnce();
      expect(events.onOpen).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(2_600);
      expect(fetch.mock.calls.map(([url]) => url)).toEqual([
        'https://proxy.invalid/stream?region=eu&messagingScope=true',
        '/api/v1/notifications/stream?messagingScope=true',
      ]);
      expect(client.streamEstablished()).toBe(true);
      expect(client.streamHealthy()).toBe(false);
      sse.write(':connected\r\n\r');
      await vi.advanceTimersByTimeAsync(1);
      expect(events.onOpen).not.toHaveBeenCalled();
      sse.write('\n');
      await vi.advanceTimersByTimeAsync(1);
      expect(client.streamHealthy()).toBe(true);
      expect(events.onOpen).toHaveBeenCalledOnce();
      expect(events.onReconnect).not.toHaveBeenCalled();
    } finally {
      stop();
      sse.finish();
    }
  });

  it('does not let an incomplete chunk or invalid revision extend the handshake deadline', async () => {
    let sse: ReturnType<typeof wire> | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        sse = wire(undefined, init.signal ?? undefined);
        return sse.response;
      }),
    );
    const { client } = setup();
    const events = handlers();
    const stop = client.start(events);
    try {
      await vi.advanceTimersByTimeAsync(1);
      expect(client.streamEstablished()).toBe(true);
      await vi.advanceTimersByTimeAsync(6_000);
      sse?.write('event: messaging.refresh\ndata: badly formed\n\n');
      await vi.advanceTimersByTimeAsync(5_997);
      sse?.write(':p');
      expect(client.streamHealthy()).toBe(false);
      await vi.advanceTimersByTimeAsync(4);
      expect(sse?.signal?.aborted).toBe(true);
      expect(client.streamEstablished()).toBe(false);
      expect(events.onOpen).not.toHaveBeenCalled();
      expect(client.messagingRefresh()).toBe(0);
    } finally {
      stop();
    }
  });

  it('becomes unhealthy after its own connection drops and reconciles only after the new handshake', async () => {
    const attempts: ReturnType<typeof wire>[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        const current = wire(undefined, init.signal ?? undefined);
        attempts.push(current);
        return current.response;
      }),
    );
    const { client } = setup();
    const events = handlers();
    const stop = client.start(events);
    try {
      await vi.advanceTimersByTimeAsync(1);
      attempts[0]?.write(':connected\n\n');
      await vi.advanceTimersByTimeAsync(1);
      expect(client.streamHealthy()).toBe(true);
      attempts[0]?.finish();
      await vi.advanceTimersByTimeAsync(1);
      expect(client.streamHealthy()).toBe(false);
      expect(client.streamEstablished()).toBe(false);
      await vi.advanceTimersByTimeAsync(2_600);
      expect(client.streamEstablished()).toBe(true);
      expect(client.streamHealthy()).toBe(false);
      expect(events.onReconnect).not.toHaveBeenCalled();
      attempts[1]?.write(':connected\n\n');
      await vi.advanceTimersByTimeAsync(1);
      expect(client.streamHealthy()).toBe(true);
      expect(events.onOpen).toHaveBeenCalledOnce();
      expect(events.onReconnect).toHaveBeenCalledOnce();
      expect(client.messagingRefresh()).toBe(1);
      expect(client.messagingRefreshLive()).toBe(false);
    } finally {
      stop();
    }
  });

  it('extends an established stream only for heartbeat or semantic frames', async () => {
    let sse: ReturnType<typeof wire> | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        sse = wire(undefined, init.signal ?? undefined);
        return sse.response;
      }),
    );
    const { client } = setup();
    const stop = client.start(handlers());
    try {
      await vi.advanceTimersByTimeAsync(1);
      sse?.write(':connected\n\n');
      await vi.advanceTimersByTimeAsync(25_000);
      sse?.write(':ping\n\n');
      await vi.advanceTimersByTimeAsync(44_000);
      expect(client.streamHealthy()).toBe(true);
      sse?.write('garbage\n\n');
      await vi.advanceTimersByTimeAsync(1_002);
      expect(sse?.signal?.aborted).toBe(true);
      expect(client.streamHealthy()).toBe(false);
    } finally {
      stop();
    }
  });

  it('refreshes DPoP credentials after 401 and uses them only for the retried connection', async () => {
    const sse = wire();
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(sse.response);
    vi.stubGlobal('fetch', fetch);
    const { client, getToken, generated } = setup();
    const events = handlers();
    const stop = client.start(events);
    try {
      await vi.advanceTimersByTimeAsync(1);
      expect(getToken.mock.calls[0]?.[0]?.cacheMode).toBeUndefined();
      expect(client.streamHealthy()).toBe(false);
      await vi.advanceTimersByTimeAsync(2_600);
      expect(getToken.mock.calls[1]?.[0]?.cacheMode).toBe('off');
      expect(generated).toHaveBeenCalledTimes(2);
      expect(fetch.mock.calls[0]?.[1].headers.Authorization).toBe('DPoP cached-token');
      expect(fetch.mock.calls[1]?.[1].headers.Authorization).toBe('DPoP fresh-token');
      sse.write(':connected\n\n');
      await vi.advanceTimersByTimeAsync(1);
      expect(events.onOpen).toHaveBeenCalledOnce();
    } finally {
      stop();
      sse.finish();
    }
  });

  it('does not start a parallel socket while a sibling heartbeat is fresh', async () => {
    let listener: ((event: MessageEvent) => void) | undefined;
    class FakeBroadcastChannel {
      addEventListener(_type: string, onMessage: (event: MessageEvent) => void): void {
        listener = onMessage;
      }
      postMessage(): void {
        /* no sibling fixture recipient */
      }
      close(): void {
        /* no external resources */
      }
    }
    vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel);
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    const previousLocks = Object.getOwnPropertyDescriptor(navigator, 'locks');
    const lockRequest = vi.fn(() => new Promise<void>(() => undefined));
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: { request: lockRequest },
    });
    const sse = wire();
    const fetch = vi.fn().mockResolvedValue(sse.response);
    vi.stubGlobal('fetch', fetch);
    const { client } = setup();
    const events = handlers();
    const stop = client.start(events, 'sample-account');
    try {
      listener?.(new MessageEvent('message', { data: { type: 'LEADER_HEARTBEAT' } }));
      expect(client.streamHealthy()).toBe(true);
      expect(client.streamEstablished()).toBe(false);
      await vi.advanceTimersByTimeAsync(44_000);
      expect(fetch).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(4_001);
      expect(fetch).toHaveBeenCalledOnce();
      expect(client.streamEstablished()).toBe(true);
      expect(client.streamHealthy()).toBe(false);
      sse.write(':ping\n\n');
      await vi.advanceTimersByTimeAsync(1);
      expect(client.streamHealthy()).toBe(true);
      expect(events.onReconnect).toHaveBeenCalledOnce();
    } finally {
      stop();
      sse.finish();
      if (previousLocks) Object.defineProperty(navigator, 'locks', previousLocks);
      else Reflect.deleteProperty(navigator, 'locks');
    }
  });
});
