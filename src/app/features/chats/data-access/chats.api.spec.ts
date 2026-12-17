import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_BASE_URL } from '../../../core/http/api-base-url.token';
import { ChatSocketService, type CommandResult } from './chat-socket.service';
import { ChatsApi, type MessageResult } from './chats.api';

describe('ChatsApi dependency initialization', () => {
  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
    TestBed.resetTestingModule();
  });

  it('does not resolve the chat socket for HTTP-only callers', async () => {
    const socketFactory = vi.fn(() => {
      throw new Error('Socket must not be initialized during identity bootstrap');
    });

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: '/api' },
        { provide: ChatSocketService, useFactory: socketFactory },
      ],
    });

    const api = TestBed.inject(ChatsApi);
    const http = TestBed.inject(HttpTestingController);

    const details = api.details('conversation-1');
    http.expectOne('/api/v1/conversations/conversation-1').flush({});
    await details;

    const pending = api.pendingRequest('conversation-1');
    http.expectOne('/api/v1/message-requests/conversation-1').flush({});
    await pending;

    expect(socketFactory).not.toHaveBeenCalled();
  });

  it('resolves the socket on the first realtime command and reuses it', () => {
    const command = vi.fn();
    const socketFactory = vi.fn(() => ({ command }));

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: '/api' },
        { provide: ChatSocketService, useFactory: socketFactory },
      ],
    });

    const api = TestBed.inject(ChatsApi);
    expect(socketFactory).not.toHaveBeenCalled();

    const payload = { clientMessageId: 'message-1', text: 'Hello' };
    const complete = vi.fn();
    api.send('conversation-1', payload, complete);
    api.send('conversation-1', payload, complete);

    expect(socketFactory).toHaveBeenCalledTimes(1);
    expect(command).toHaveBeenCalledTimes(2);
    expect(command).toHaveBeenCalledWith(
      { operation: 'SEND', conversationId: 'conversation-1', send: payload },
      expect.any(Function),
      undefined,
    );
  });
  it.each([0, 408, 500, 502, 503, 504])('recovers a transient SEND failure (%i) once with the same payload', async (status) => {
    const command = vi.fn((_command: unknown, finish: (result: CommandResult<MessageResult>) => void) =>
      finish({ ok: false, error: new HttpErrorResponse({ status }) }));
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: '/api' },
        { provide: ChatSocketService, useValue: { command } }],
    });
    const http = TestBed.inject(HttpTestingController);
    const complete = vi.fn();
    const payload = { clientMessageId: 'message-1', text: 'Hello', replyToMessageId: 'reply-1' };
    TestBed.inject(ChatsApi).send('conversation-1', payload, complete);
    const fallback = http.expectOne({ method: 'POST', url: '/api/v1/conversations/conversation-1/messages' });
    expect(fallback.request.body).toEqual(payload);
    expect(fallback.request.transferCache).toBe(false);
    expect(complete).not.toHaveBeenCalled();
    const response = { conversationId: 'conversation-1', status: 'ACTIVE', message: { clientMessageId: payload.clientMessageId } };
    fallback.flush(response);
    await Promise.resolve();
    expect(complete).toHaveBeenCalledExactlyOnceWith({ ok: true, value: response });
    expect(command).toHaveBeenCalledTimes(1);
    http.expectNone('/api/v1/conversations/conversation-1/messages');
  });

  it('settles a cancelled HTTP fallback once without replaying the send', async () => {
    const command = vi.fn((_command: unknown, complete: (result: CommandResult<MessageResult>) => void) =>
      complete({ ok: false, error: new HttpErrorResponse({ status: 503 }) }));
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: '/api' },
        { provide: ChatSocketService, useValue: { command } }],
    });
    const http = TestBed.inject(HttpTestingController);
    const complete = vi.fn();
    const abort = new AbortController();
    const endpoint = '/api/v1/conversations/conversation-1/messages';
    TestBed.inject(ChatsApi).send('conversation-1', { clientMessageId: 'id', text: 'Hello' }, complete, abort.signal);
    const fallback = http.expectOne({ method: 'POST', url: endpoint });
    abort.abort();
    expect(fallback.cancelled).toBe(true);
    await Promise.resolve();
    expect(complete).toHaveBeenCalledExactlyOnceWith({ ok: false, error: expect.objectContaining({ status: 0 }) });
    http.expectNone(endpoint);
  });

  it.each([400, 401, 403, 404, 409, 429])('does not retry a definitive SEND rejection (%i)', (status) => {
    const error = new HttpErrorResponse({ status });
    const command = vi.fn((_command: unknown, finish: (result: CommandResult<MessageResult>) => void) =>
      finish({ ok: false, error }));
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: '/api' },
        { provide: ChatSocketService, useValue: { command } }],
    });
    const complete = vi.fn();
    TestBed.inject(ChatsApi).send('conversation-1', { clientMessageId: 'message-1', text: 'Hello' }, complete);
    expect(complete).toHaveBeenCalledExactlyOnceWith({ ok: false, error });
    TestBed.inject(HttpTestingController).expectNone('/api/v1/conversations/conversation-1/messages');
  });

});
