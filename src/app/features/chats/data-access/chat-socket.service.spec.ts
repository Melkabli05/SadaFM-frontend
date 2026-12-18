import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_BASE_URL } from '../../../core/http/api-base-url.token';
import { ChatsAvailability } from '../../../core/services/chats-availability';
import { ChatSocketService, chatSocketUrl } from './chat-socket.service';

class FakeSocket {
  static readonly OPEN = 1;
  static instances: FakeSocket[] = [];
  readonly protocol = 'sadafm-chat-v1';
  readyState = FakeSocket.OPEN;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  send = vi.fn<(data: string) => void>();
  close = vi.fn();

  constructor(readonly url: string, readonly protocols: string[]) {
    FakeSocket.instances.push(this);
  }

  frame(frame: object): void {
    this.onmessage?.({ data: JSON.stringify(frame) });
  }
}

const ticket = '0265dcec-2633-4f90-b2d0-41729bdea014';
const conversationId = 'e6965f27-3f6c-466f-ad65-2768ff609495';

describe('ChatSocketService', () => {
  const accountId = signal<string | null>(null);
  let service: ChatSocketService;
  let http: HttpTestingController;

  beforeEach(() => {
    FakeSocket.instances = [];
    accountId.set(null);
    vi.stubGlobal('WebSocket', FakeSocket);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: '/api' },
        { provide: ChatsAvailability, useValue: { accountId } },
      ],
    });
    service = TestBed.inject(ChatSocketService);
    http = TestBed.inject(HttpTestingController);
    TestBed.tick();
  });

  afterEach(() => {
    accountId.set(null);
    TestBed.tick();
    http.verify();
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
  });

  async function connect(): Promise<FakeSocket> {
    accountId.set('user-1');
    TestBed.tick();
    const request = http.expectOne('/api/v1/conversations/socket-ticket?ngsw-bypass=true');
    expect(request.request.method).toBe('POST');
    request.flush({ ticket });
    await Promise.resolve();
    const socket = FakeSocket.instances[0]!;
    socket.frame({ type: 'ready', revision: 7 });
    TestBed.tick();
    return socket;
  }

  it('adopts initial unread totals only from the ready frame revision', async () => {
    accountId.set('user-1');
    TestBed.tick();
    http.expectOne('/api/v1/conversations/socket-ticket?ngsw-bypass=true').flush({ ticket });
    await Promise.resolve();
    const socket = FakeSocket.instances[0]!;
    const summary = { unreadMessages: 2, unreadConversations: 1, pendingRequests: 0, unseenRequests: 0 };
    socket.frame({ type: 'ready', revision: 7, inboxState: { revision: 7, unreadSummary: summary } });
    expect(service.streamHealthy()).toBe(true);
    expect(service.unreadSummary()).toEqual({ account: 'user-1', summary });
  });

  it('discards a ticket from an account that changed before the continuation', async () => {
    accountId.set('user-1');
    TestBed.tick();
    const endpoint = '/api/v1/conversations/socket-ticket?ngsw-bypass=true';
    http.expectOne(endpoint).flush({ ticket });
    accountId.set(null);
    TestBed.tick();
    await Promise.resolve();
    expect(FakeSocket.instances).toHaveLength(0);
    expect(service.streamHealthy()).toBe(false);
    http.expectNone(endpoint);
  });

  it('uses a single-use subprotocol credential, not a URL token', async () => {
    http.expectNone('/api/v1/conversations/socket-ticket?ngsw-bypass=true');
    const socket = await connect();
    expect(socket.protocols).toEqual(['sadafm-chat-v1', 'ticket.' + ticket]);
    expect(socket.url).not.toContain(ticket);
    expect(service.streamHealthy()).toBe(true);
  });

  it('routes by the deployed transport, not the frontend hostname', () => {
    const backend = 'https://sadafm-user-service.onrender.com';
    expect(chatSocketUrl('/api', 'https://sadafm.com', backend, false))
      .toBe('wss://sadafm-user-service.onrender.com/ws/chat');
    expect(chatSocketUrl('/api', 'https://sadafm.com', backend, true))
      .toBe('wss://sadafm.com/api/ws/chat');
    expect(chatSocketUrl('/api', 'http://localhost:4200', backend, true))
      .toBe('ws://localhost:4200/api/ws/chat');
    expect(chatSocketUrl('https://custom-api.example/api', 'https://sadafm.com', backend, true))
      .toBe('wss://custom-api.example/ws/chat');
    expect(
      chatSocketUrl(
        '/api',
        'https://jtalk-mocha.vercel.app',
        backend,
        false,
      ),
    ).toBe('wss://sadafm-user-service.onrender.com/ws/chat');
  });

  it('correlates command acknowledgements and detects revision gaps', async () => {
    const socket = await connect();
    const result = vi.fn();
    service.command({ operation: 'READ', conversationId, read: { throughSequence: 4 } }, result);
    TestBed.tick();
    const sent = JSON.parse(socket.send.mock.calls[0]![0]);
    expect(sent.operation).toBe('READ');
    socket.frame({ type: 'ack', requestId: sent.requestId, status: 200, body: { read: 4 } });
    expect(result).toHaveBeenCalledExactlyOnceWith({ ok: true, value: { read: 4 } });
    socket.frame({ type: 'revision', revision: 8, invalidateHistory: false, conversationId });
    expect(service.messagingRefresh()).toBe(2);
    const history = service.messagingHistoryRevision();
    socket.frame({ type: 'revision', revision: 10, invalidateHistory: false, conversationId });
    expect(service.messagingHistoryRevision()).toBe(history + 1);
    expect(service.messagingRefresh()).toBe(3);
  });

  it('ignores malformed acknowledgements and settles only a valid matching response', async () => {
    const socket = await connect();
    const result = vi.fn();
    service.command({ operation: 'PING' }, result);
    const frame = JSON.parse(socket.send.mock.calls[0]![0]);
    socket.frame({ type: 'ack', requestId: frame.requestId, status: '200', body: { revision: 99 } });
    socket.frame({ type: 'ack', requestId: frame.requestId, status: 200, retryAfter: 5 });
    socket.frame({ type: 'ack', requestId: frame.requestId, status: 700 });
    socket.frame({ type: 'ack', requestId: ticket, status: 200, body: { revision: 99 } });
    socket.frame({ type: 'ack', requestId: frame.requestId, status: 200, body: { revision: 8 } });
    expect(result).toHaveBeenCalledExactlyOnceWith({ ok: true, value: { revision: 8 } });
  });

  it('emits complete scoped updates only for consecutive non-invalidating revisions', async () => {
    const socket = await connect();
    const received = vi.fn();
    const remove = service.onRevision(event => { if (event.updates) received(event); });
    const updates = { messages: [], hasMore: false };
    socket.frame({ type: 'revision', revision: 8, invalidateHistory: false, conversationId, updates });
    expect(received).toHaveBeenCalledWith(expect.objectContaining({ conversationId, updates }));
    socket.frame({ type: 'revision', revision: 10, invalidateHistory: false, conversationId, updates });
    socket.frame({ type: 'revision', revision: 11, invalidateHistory: true, conversationId, updates });
    expect(received).toHaveBeenCalledTimes(1);
    remove();
  });

  it('delivers revision-consistent inbox state and rejects a mismatched snapshot', async () => {
    const socket = await connect();
    const receive = vi.fn();
    const remove = service.onRevision(receive);
    const unreadSummary = { unreadMessages: 2, unreadConversations: 1, pendingRequests: 0, unseenRequests: 0 };
    const item = { conversationId, status: 'ACTIVE', participant: { id: ticket },
      lastActivityAt: '2026-12-16T18:00:00Z', unreadCount: 2 };
    socket.frame({ type: 'revision', revision: 8, invalidateHistory: false, conversationId,
      inboxState: { revision: 8, unreadSummary, item } });
    expect(receive).toHaveBeenCalledWith(expect.objectContaining({
      conversationId, inboxState: { item, unreadSummary },
    }));
    expect(service.unreadSummary()).toEqual({ account: 'user-1', summary: unreadSummary });

    socket.frame({ type: 'revision', revision: 9, invalidateHistory: false, conversationId,
      inboxState: { revision: 8, unreadSummary, item } });
    expect(service.unreadSummary()).toBeNull();
    expect(receive.mock.lastCall?.[0].inboxState).toBeUndefined();
    remove();
  });

  it('accepts only revision-matched mutation frames and preserves gap recovery', async () => {
    const socket = await connect();
    const receive = vi.fn();
    const remove = service.onRevision(receive);
    const summary = { unreadMessages: 1, unreadConversations: 1, pendingRequests: 0, unseenRequests: 0 };
    const item = { conversationId, status: 'ACTIVE', participant: { id: ticket },
      lastActivityAt: '2026-12-16T18:00:00Z', unreadCount: 1 };
    const mutation = { conversationId, messageId: ticket, hidden: true };
    socket.frame({ type: 'revision', revision: 8, invalidateHistory: true, mutation,
      inboxState: { revision: 8, unreadSummary: summary, item } });
    expect(receive).toHaveBeenLastCalledWith(expect.objectContaining({ conversationId, invalidateHistory: false,
      mutation: { conversationId, messageId: ticket, message: null } }));
    socket.frame({ type: 'revision', revision: 10, invalidateHistory: true, mutation,
      inboxState: { revision: 10, unreadSummary: summary, item } });
    expect(receive).toHaveBeenLastCalledWith(expect.objectContaining({ conversationId: null, invalidateHistory: true }));
    expect(receive.mock.lastCall?.[0].mutation).toBeUndefined();
    remove();
  });

  it('rejects stale bootstrap unread totals', async () => {
    await connect();
    const summary = { unreadMessages: 2, unreadConversations: 1, pendingRequests: 0, unseenRequests: 0 };
    expect(service.adoptUnreadSnapshot('user-1', 6, summary)).toBe(false);
    expect(service.adoptUnreadSnapshot('other', 7, summary)).toBe(false);
    expect(service.adoptUnreadSnapshot('user-1', 7, summary)).toBe(true);
    expect(service.unreadSummary()).toEqual({ account: 'user-1', summary });
  });

  it('recognizes scoped read events only when their cursor and projection match', async () => {
    const socket = await connect();
    const receive = vi.fn();
    const remove = service.onRevision(receive);
    const unreadSummary = { unreadMessages: 0, unreadConversations: 0, pendingRequests: 0, unseenRequests: 0 };
    const item = { conversationId, status: 'ACTIVE', participant: { id: ticket },
      lastActivityAt: '2026-12-16T18:00:00Z', unreadCount: 0 };
    socket.frame({ type: 'revision', revision: 8, invalidateHistory: false, readConversationId: conversationId,
      inboxState: { revision: 8, unreadSummary, item, lastReadSequence: 4 } });
    expect(receive).toHaveBeenLastCalledWith(expect.objectContaining({ conversationId, readOnly: true }));
    socket.frame({ type: 'revision', revision: 9, invalidateHistory: false, readConversationId: conversationId });
    expect(receive).toHaveBeenLastCalledWith(expect.objectContaining({ conversationId: null, readOnly: false }));
    remove();
  });

  it('emits only valid, unexpired peer typing events', async () => {
    const socket = await connect();
    const expiresAt = Math.floor(Date.now() / 1000) + 5;
    socket.frame({ type: 'typing', conversationId, senderId: ticket, expiresAt });
    const typing = service.typing();
    expect(typing).toEqual({ account: 'user-1', conversationId, senderId: ticket, expiresAt });
    socket.frame({ type: 'typing', conversationId, senderId: ticket, expiresAt: 1 });
    socket.frame({ type: 'typing', conversationId, senderId: 'invalid', expiresAt });
    expect(service.typing()).toBe(typing);
  });

  it('throttles ephemeral typing without creating acknowledgement requests', async () => {
    const socket = await connect();
    const clock = vi.spyOn(performance, 'now').mockReturnValue(1000);
    try {
      service.sendTyping(conversationId);
      service.sendTyping(conversationId);
      expect(socket.send).toHaveBeenCalledTimes(1);
      expect(JSON.parse(socket.send.mock.calls[0]![0])).toMatchObject({ operation: 'TYPING', conversationId });
      clock.mockReturnValue(4000);
      service.sendTyping(conversationId);
      expect(socket.send).toHaveBeenCalledTimes(2);
    } finally {
      clock.mockRestore();
    }
  });

  it('cancels ticket acquisition on logout and never opens a stale socket', async () => {
    accountId.set('user-1');
    TestBed.tick();
    const request = http.expectOne('/api/v1/conversations/socket-ticket?ngsw-bypass=true');
    accountId.set(null);
    TestBed.tick();
    expect(request.cancelled).toBe(true);
    await Promise.resolve();
    expect(FakeSocket.instances).toHaveLength(0);
  });

  it('rejects commands when disconnected and cancels a pending acknowledgement', async () => {
    const offline = vi.fn();
    service.command({ operation: 'PING' }, offline);
    expect(offline).toHaveBeenCalledExactlyOnceWith({ ok: false, error: expect.objectContaining({ status: 0 }) });
    const socket = await connect();
    const abort = new AbortController();
    const result = vi.fn();
    service.command({ operation: 'READ', conversationId, read: { throughSequence: 4 } }, result, abort.signal);
    abort.abort();
    expect(result).toHaveBeenCalledExactlyOnceWith({ ok: false, error: expect.objectContaining({ status: 0 }) });
    expect(socket.send).toHaveBeenCalledTimes(1);
  });

  it('rejects pending writes on logout rather than replaying them', async () => {
    const socket = await connect();
    const result = vi.fn();
    service.command({ operation: 'SEND', conversationId, send: { clientMessageId: ticket, text: 'Hello' } }, result);
    TestBed.tick();
    accountId.set(null);
    TestBed.tick();
    expect(result).toHaveBeenCalledExactlyOnceWith({ ok: false, error: expect.objectContaining({ status: 0 }) });
    expect(socket.close).toHaveBeenCalled();
    expect(socket.send).toHaveBeenCalledTimes(1);
    expect(service.streamHealthy()).toBe(false);
  });
});
