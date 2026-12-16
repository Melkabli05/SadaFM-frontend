import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_BASE_URL } from '../../../core/http/api-base-url.token';
import { ChatsAvailability } from '../../../core/services/chats-availability';
import { ChatsApi, ChatSocketService, chatSocketUrl } from './chats.api';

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

  function connect(): FakeSocket {
    accountId.set('user-1');
    TestBed.tick();
    const request = http.expectOne('/api/v1/conversations/socket-ticket');
    expect(request.request.method).toBe('POST');
    request.flush({ ticket });
    const socket = FakeSocket.instances[0]!;
    socket.frame({ type: 'ready', revision: 7 });
    TestBed.tick();
    return socket;
  }

  it('uses a single-use subprotocol credential, not a URL token', () => {
    http.expectNone('/api/v1/conversations/socket-ticket');
    const socket = connect();
    expect(socket.protocols).toEqual(['sadafm-chat-v1', 'ticket.' + ticket]);
    expect(socket.url).not.toContain(ticket);
    expect(service.streamHealthy()).toBe(true);
    expect(chatSocketUrl('/api', 'https://sadafm.com')).toBe('wss://sadafm.com/api/ws/chat');
  });

  it('correlates command acknowledgements and detects revision gaps', async () => {
    const socket = connect();
    const result = firstValueFrom(service.command({ operation: 'READ', conversationId, read: { throughSequence: 4 } }));
    TestBed.tick();
    const sent = JSON.parse(socket.send.mock.calls[0]![0]);
    expect(sent.operation).toBe('READ');
    socket.frame({ type: 'ack', requestId: sent.requestId, status: 200, body: { read: 4 } });
    await expect(result).resolves.toEqual({ read: 4 });
    socket.frame({ type: 'revision', revision: 8, invalidateHistory: false, conversationId });
    expect(service.messagingConversation()).toBe(conversationId);
    const history = service.messagingHistoryRevision();
    socket.frame({ type: 'revision', revision: 10, invalidateHistory: false, conversationId });
    expect(service.messagingHistoryRevision()).toBe(history + 1);
    expect(service.messagingConversation()).toBeNull();
  });

  it('uses the same socket for unfiltered inbox and incremental history', async () => {
    const socket = connect();
    const api = TestBed.inject(ChatsApi);
    const inbox = firstValueFrom(api.inbox());
    const history = firstValueFrom(api.historyAfter(conversationId, 7));
    TestBed.tick();
    const [inboxCommand, historyCommand] = socket.send.mock.calls.map(([data]) => JSON.parse(data));
    expect(inboxCommand.operation).toBe('INBOX');
    expect(historyCommand).toMatchObject({ operation: 'CATCH_UP', conversationId, afterSequence: 7 });
    http.expectNone('/api/v1/conversations');
    http.expectNone(`/api/v1/conversations/${conversationId}/messages/after?afterSequence=7`);
    socket.frame({ type: 'ack', requestId: inboxCommand.requestId, status: 200, body: { items: [] } });
    socket.frame({ type: 'ack', requestId: historyCommand.requestId, status: 200, body: { messages: [], hasMore: false } });
    await expect(inbox).resolves.toEqual({ items: [] });
    await expect(history).resolves.toEqual({ messages: [], hasMore: false });

    const filtered = firstValueFrom(api.inbox(undefined, undefined, { unreadOnly: true }));
    http.expectOne('/api/v1/conversations?unreadOnly=true').flush({ items: [] });
    await expect(filtered).resolves.toEqual({ items: [] });
    expect(socket.send).toHaveBeenCalledTimes(2);
  });

  it('falls back to HTTP on transport loss, not on a permission denial', async () => {
    const socket = connect();
    const api = TestBed.inject(ChatsApi);
    const denied = firstValueFrom(api.historyAfter(conversationId, 7));
    const rejected = expect(denied).rejects.toMatchObject({ status: 403 });
    TestBed.tick();
    const command = JSON.parse(socket.send.mock.calls[0]![0]);
    socket.frame({ type: 'ack', requestId: command.requestId, status: 403 });
    await rejected;
    const url = `/api/v1/conversations/${conversationId}/messages/after?afterSequence=7`;
    http.expectNone(url);

    const recovering = firstValueFrom(api.historyAfter(conversationId, 7));
    TestBed.tick();
    socket.onclose?.();
    http.expectOne(url).flush({ messages: [], hasMore: false });
    await expect(recovering).resolves.toEqual({ messages: [], hasMore: false });
  });

  it('rejects pending writes on logout rather than replaying them', async () => {
    const socket = connect();
    const result = firstValueFrom(service.command({ operation: 'SEND', conversationId, send: { clientMessageId: ticket, text: 'Hello' } }));
    const rejected = expect(result).rejects.toMatchObject({ status: 0 });
    TestBed.tick();
    accountId.set(null);
    TestBed.tick();
    await rejected;
    expect(socket.close).toHaveBeenCalled();
    expect(socket.send).toHaveBeenCalledTimes(1);
    expect(service.streamHealthy()).toBe(false);
  });
});
