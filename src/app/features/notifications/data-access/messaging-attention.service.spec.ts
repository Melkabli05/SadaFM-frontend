import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_BASE_URL } from '../../../core/http/api-base-url.token';
import { PreferencesStore } from '../../../core/preferences/preferences.store';
import { ChatsAvailability } from '../../../core/services/chats-availability';
import { ChatsApi } from '../../chats/data-access/chats.api';
import { ChatSocketService, type UnreadSummary } from '../../chats/data-access/chat-socket.service';
import {
  acceptsMessagingNotice,
  MessagingAttentionService,
  type MessagingContext,
} from './messaging-attention.service';

describe('foreground chat attention', () => {
  const other: MessagingContext = { surface: 'OTHER', voice: 'NONE' };
  const message = { kind: 'MESSAGE', conversationId: 'target' } as const;

  it('notifies only the visible and focused tab', () => {
    expect(acceptsMessagingNotice(other, false, message)).toBe(false);
    expect(acceptsMessagingNotice(other, true, message)).toBe(true);
  });

  it('does not interrupt the inbox, current thread, or open microphone', () => {
    expect(acceptsMessagingNotice({ ...other, surface: 'INBOX' }, true, message)).toBe(false);
    expect(
      acceptsMessagingNotice(
        { ...other, surface: 'CHAT', conversationId: 'target' },
        true,
        message,
      ),
    ).toBe(false);
    expect(
      acceptsMessagingNotice(
        { ...other, surface: 'CHAT', conversationId: 'another' },
        true,
        message,
      ),
    ).toBe(true);
    expect(acceptsMessagingNotice({ ...other, voice: 'SPEAKING' }, true, message)).toBe(false);
    expect(acceptsMessagingNotice({ ...other, voice: 'LISTENING' }, true, message)).toBe(true);
  });
});

describe('authoritative unread attention', () => {
  const endpoint = '/api/v1/conversations/unread-summary';
  const context: MessagingContext = { surface: 'OTHER', voice: 'NONE' };
  const totals = (unreadConversations: number, unseenRequests = 0) => ({
    unreadMessages: unreadConversations * 2,
    unreadConversations,
    pendingRequests: unseenRequests,
    unseenRequests,
  });
  const unavailable = { status: 503, statusText: 'Service Unavailable' };
  let service: MessagingAttentionService;
  let http: HttpTestingController;
  const account = signal<string | null>('A');
  const revision = signal(0);
  const healthy = signal(false);
  const socketSummary = signal<{ account: string; summary: UnreadSummary } | null>(null);

  beforeEach(() => {
    vi.useFakeTimers();
    account.set('A');
    revision.set(0);
    healthy.set(false);
    socketSummary.set(null);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: API_BASE_URL, useValue: '/api' },
        { provide: ChatsApi, useValue: {} },
        { provide: ChatsAvailability, useValue: { accountId: account } },
        { provide: PreferencesStore, useValue: { preferences: signal(undefined) } },
        {
          provide: ChatSocketService,
          useValue: {
            messagingRefresh: revision,
            streamHealthy: healthy,
            unreadSummary: socketSummary,
            onRevision: () => () => undefined,
            onNotice: () => () => undefined,
          },
        },
      ],
    });
    service = TestBed.inject(MessagingAttentionService);
    http = TestBed.inject(HttpTestingController);
    service.updateContext(context);
    TestBed.tick();
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  function advance(ms: number): void {
    vi.advanceTimersByTime(ms);
    TestBed.tick();
  }

  it('does not refresh authoritative totals when only the chat context changes', () => {
    http.expectOne(endpoint).flush(totals(2, 1));
    service.updateContext({ surface: 'INBOX', voice: 'NONE' });
    TestBed.tick();
    service.updateContext({ surface: 'CHAT', conversationId: 'room', voice: 'NONE' });
    TestBed.tick();
    advance(200);
    http.expectNone(endpoint);
    expect(service.badgeCount()).toBe(3);
  });

  it('uses a matching socket summary without issuing another REST request', () => {
    http.expectOne(endpoint).flush(totals(2));
    healthy.set(true);
    socketSummary.set({ account: 'A', summary: totals(3, 1) });
    revision.set(1);
    TestBed.tick();
    advance(200);
    expect(service.badgeCount()).toBe(4);
    service.invalidateUnread();
    advance(200);
    http.expectNone(endpoint);

    socketSummary.set(null);
    revision.set(2);
    TestBed.tick();
    http.expectOne(endpoint).flush(totals(1));
    advance(200);
    http.expectNone(endpoint);
    expect(service.badgeCount()).toBe(1);
  });

  it('retains the last badge on a failed invalidation and recovers without another event', () => {
    http.expectOne(endpoint).flush(totals(2, 1));
    expect(service.badgeCount()).toBe(3);
    revision.set(1);
    TestBed.tick();
    advance(200);
    http.expectOne(endpoint).flush({}, unavailable);
    expect(service.badgeLabel()).toBe('Chats, 2 unread conversations, 1 new request');
    advance(999);
    http.expectNone(endpoint);
    advance(1);
    http.expectOne(endpoint).flush(totals(0));
    expect(service.badgeLabel()).toBe('Chats');
  });

  it('stops after two retries, then permits a later refresh; does not retry auth errors', () => {
    http.expectOne(endpoint).flush({}, unavailable);
    advance(1000);
    http.expectOne(endpoint).flush({}, unavailable);
    advance(3000);
    http.expectOne(endpoint).flush({}, unavailable);
    advance(30000);
    http.expectNone(endpoint);
    service.invalidateUnread();
    advance(200);
    http.expectOne(endpoint).flush({}, { status: 403, statusText: 'Forbidden' });
    advance(30000);
    http.expectNone(endpoint);
  });

  it('coalesces invalidations during an in-flight summary into one trailing read', () => {
    const first = http.expectOne(endpoint);
    revision.set(1);
    TestBed.tick();
    service.invalidateUnread();
    revision.set(2);
    TestBed.tick();
    advance(200);
    expect(first.cancelled).toBe(false);
    http.expectNone(endpoint);
    first.flush(totals(1));
    TestBed.tick();
    advance(200);
    http.expectOne(endpoint).flush(totals(2));
    advance(200);
    http.expectNone(endpoint);
    expect(service.badgeCount()).toBe(2);
  });

  it('uses the initial socket snapshot and drops pending fallback invalidations', () => {
    const first = http.expectOne(endpoint);
    service.invalidateUnread();
    healthy.set(true);
    socketSummary.set({ account: 'A', summary: totals(4, 1) });
    revision.set(1);
    TestBed.tick();
    advance(200);
    expect(first.cancelled).toBe(true);
    http.expectNone(endpoint);
    expect(service.badgeCount()).toBe(5);
  });

  it('cancels the failed account retry and never reuses a different account badge', () => {
    http.expectOne(endpoint).flush(totals(7));
    service.invalidateUnread();
    advance(200);
    http.expectOne(endpoint).flush({}, unavailable);
    account.set('B');
    TestBed.tick();
    expect(service.badgeCount()).toBe(0);
    http.expectOne(endpoint).flush(totals(1));
    advance(5000);
    http.expectNone(endpoint);
    expect(service.badgeCount()).toBe(1);
    account.set(null);
    TestBed.tick();
    expect(service.badgeCount()).toBe(0);
    http.expectNone(endpoint);
  });
});
