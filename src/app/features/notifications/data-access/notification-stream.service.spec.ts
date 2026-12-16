import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '@auth0/auth0-angular';
import { from } from 'rxjs';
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
      return new Response(stream, { status: 200 });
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
      current = false;
      listeners.get('message')?.({
        data: { type: 'MESSAGING_NOTICE', item: { ...notice, id: 'stale-account' } },
      } as MessageEvent);
      expect(messagingReceived).toHaveBeenCalledTimes(2);
      listeners.get('message')?.({
        data: { type: 'MESSAGING_REFRESH', revision: '9007199254740994' },
      } as MessageEvent);
      expect(service.messagingRefresh()).toBe(1);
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
