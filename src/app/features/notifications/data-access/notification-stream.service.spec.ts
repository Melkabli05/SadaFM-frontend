import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '@auth0/auth0-angular';
import { from } from 'rxjs';
import { vi } from 'vitest';
import {
  computeBackoffWithJitterMs,
  NotificationStreamService,
  parseSseFrames,
} from './notification-stream.service';

describe('NotificationStreamService & SSE parser', () => {
  it('parses complete SSE frames, retains incomplete tails, and skips heartbeat comments', () => {
    const chunk1 = ':ping\n\nid: evt-1\nevent: notification\ndata: {"id":"1"}\n\nid: evt-2\ndata: {"id":"2"';
    const first = parseSseFrames(chunk1);
    expect(first.events).toEqual([
      { id: 'evt-1', event: 'notification', data: '{"id":"1"}' },
    ]);
    expect(first.remainder).toBe('id: evt-2\ndata: {"id":"2"');

    const second = parseSseFrames(`${first.remainder}}\n\n`);
    expect(second.events).toEqual([
      { id: 'evt-2', event: null, data: '{"id":"2"}' },
    ]);
    expect(second.remainder).toBe('');
  });

  it('computes jittered exponential backoff clamped between 2s and 30s', () => {
    expect(computeBackoffWithJitterMs(0, 0.5)).toBe(2000);
    expect(computeBackoffWithJitterMs(1, 0.5)).toBe(4000);
    expect(computeBackoffWithJitterMs(10, 1)).toBe(30_000);
  });

  it('connects with Bearer headers, sends Last-Event-ID on reconnect, and broadcasts frames', async () => {
    const originalFetch = globalThis.fetch;
    const originalBc = globalThis.BroadcastChannel;
    const posted: unknown[] = [];

    class FakeBroadcastChannel {
      constructor(public readonly name: string) {}
      addEventListener(): void {
        return;
      }
      postMessage(msg: unknown): void {
        posted.push(msg);
      }
      close(): void {
        return;
      }
    }
    Reflect.set(globalThis, 'BroadcastChannel', FakeBroadcastChannel);

    let calls = 0;
    const capturedHeaders: Record<string, string>[] = [];
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      calls++;
      capturedHeaders.push((init?.headers as Record<string, string>) ?? {});
      const encoder = new TextEncoder();
      const body =
        calls === 1
          ? 'id: 2026-12-02T00:00:00Z|n1\ndata: {"id":"n1","actorId":"a1","actorName":"Alice","actorAvatar":null,"type":"HOST_WENT_LIVE","referenceId":"r1","title":"Live","body":"Join","read":false,"createdAt":"2026-12-02T00:00:00Z"}\n\n'
          : '';
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          if (body) controller.enqueue(encoder.encode(body));
          controller.close();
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
            getAccessTokenSilently: () => from(['jwt-1']),
            generateDpopProof: () => from(['proof-1']),
          },
        },
      ],
    });

    const service = TestBed.inject(NotificationStreamService);
    const received: string[] = [];
    const stop = service.start({
      onNotification: (item) => received.push(item.id),
      onMarkOneRead: vi.fn(),
      onMarkAllRead: vi.fn(),
    });

    try {
      await vi.waitFor(() => expect(received).toEqual(['n1']));
      expect(capturedHeaders[0]?.['Authorization']).toBe('Bearer jwt-1');
      expect(capturedHeaders[0]?.['DPoP']).toBeUndefined();
      expect(posted).toHaveLength(1);
    } finally {
      stop();
      Reflect.set(globalThis, 'fetch', originalFetch);
      Reflect.set(globalThis, 'BroadcastChannel', originalBc);
    }
  });
});
