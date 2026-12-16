import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_BASE_URL } from '../../../core/http/api-base-url.token';
import { ChatSocketService } from './chat-socket.service';
import { ChatsApi } from './chats.api';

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
      complete,
      undefined,
    );
  });
});
