import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_BASE_URL } from '../../../core/http/api-base-url.token';
import { httpErrorInterceptor } from '../../../core/http/http-error.interceptor';
import { SessionExpiryHandler } from '../../../core/http/session-expiry';
import { GoogleAnalyticsService } from '../../../core/services/google-analytics';
import type { DmMessage } from '../models/dm.models';
import { DmStore } from './dm.store';

const root = '/api/v1/dm';
const history = root + '/conversations/thread/messages';
const change = root + '/conversations/thread/changes';
const me = 'me';
const peer = 'peer';

function message(
  id: string,
  senderId = peer,
  createdAt = '2099-01-01T00:00:00.123456Z',
): DmMessage {
  return {
    id,
    conversationId: 'thread',
    clientMsgId: id,
    senderId,
    kind: 'TEXT',
    body: id,
    hasVoiceNote: false,
    reactions: [],
    deleted: false,
    createdAt,
  };
}
const conversation = {
  id: 'thread',
  peerId: peer,
  state: 'ACTIVE',
  incomingRequest: false,
  lastMessageAt: '2099-01-01T00:00:00Z',
  archived: false,
  muted: false,
  unreadCount: 1,
};

describe('F-09 DM store', () => {
  let store: DmStore;
  let http: HttpTestingController;
  const request = (url: string) => http.expectOne((req) => req.url === url);
  const accounts = () => {
    const inbox = http.match((req) => req.url === root + '/conversations');
    for (const req of inbox) req.flush({ items: [conversation], hasMore: false });
    for (const req of http.match(root + '/unread-count')) req.flush({ unreadConversations: 1 });
  };
  const settle = async () => {
    await Promise.resolve();
    TestBed.tick();
  };
  async function setup(rows: readonly DmMessage[] = [message('m1')], sequence?: number) {
    store.setCurrentUser(me);
    store.openThread('thread');
    TestBed.tick();
    accounts();
    request(history).flush({ items: rows, hasMore: true, nextCursor: 'older', sequence });
    await settle();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([httpErrorInterceptor])),
        { provide: SessionExpiryHandler, useValue: { handle: () => undefined } },
        { provide: GoogleAnalyticsService, useValue: { sendEvent: () => undefined } },
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: '/api' },
      ],
    });
    store = TestBed.inject(DmStore);
    store.showInbox(true);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    store.reset();
    http.verify({ ignoreCancelled: true });
  });

  it('preserves a same-folder inbox and unread count through 503s, but not across folders', async () => {
    store.setCurrentUser(me);
    TestBed.tick();
    request(root + '/conversations').flush({
      items: [conversation],
      hasMore: true,
      nextCursor: 'more',
    });
    request(root + '/unread-count').flush({ unreadConversations: 4 });
    await settle();
    const pagination = store.loadMoreInbox();
    const next = request(root + '/conversations');
    expect(next.request.params.get('cursor')).toBe('more');
    next.flush({
      items: [{ ...conversation, id: 'appended' }],
      hasMore: true,
      nextCursor: 'after-appended',
    });
    await pagination;
    expect(store.conversations().map((row) => row.id)).toEqual(['thread', 'appended']);

    await store.onSseReconnected();
    TestBed.tick();
    request(root + '/conversations').flush(null, { status: 503, statusText: 'Unavailable' });
    request(root + '/unread-count').flush(null, { status: 503, statusText: 'Unavailable' });
    await settle();
    expect(store.inboxError()).toMatchObject({ status: 503 });
    expect(store.unreadError()).toMatchObject({ status: 503 });
    expect(store.conversations().map((row) => row.id)).toEqual(['thread', 'appended']);
    expect(store.unreadConversations()).toBe(4);
    expect(store.inboxHasMore()).toBe(true);

    store.setTab('REQUESTS');
    TestBed.tick();
    const requests = request(root + '/conversations');
    expect(requests.request.params.get('tab')).toBe('REQUESTS');
    requests.flush(null, { status: 503, statusText: 'Unavailable' });
    await settle();
    expect(store.conversations()).toEqual([]);
    expect(store.inboxHasMore()).toBe(false);
    expect(store.unreadConversations()).toBe(4);

    store.setCurrentUser('new-account');
    TestBed.tick();
    request(root + '/conversations').flush(null, { status: 503, statusText: 'Unavailable' });
    request(root + '/unread-count').flush(null, { status: 503, statusText: 'Unavailable' });
    await settle();
    expect(store.conversations()).toEqual([]);
    expect(store.unreadConversations()).toBe(0);
  });

  it('reports an initial history read error without throwing from message projections', async () => {
    store.setCurrentUser(me);
    store.openThread('thread');
    TestBed.tick();
    accounts();
    request(history).flush(null, { status: 503, statusText: 'Unavailable' });
    await settle();
    expect(store.messagesError()).toMatchObject({ status: 503 });
    expect(store.messages()).toEqual([]);
  });

  it('uses only the committed sequence and advances after a returned page', async () => {
    await setup();
    const first = store.onSseReconnected();
    const page = request(change);
    expect(page.request.params.get('afterSequence')).toBe('0');
    page.flush({
      items: [{ kind: 'DM_MESSAGE_CREATED', sequence: 17, messageId: 'm2' }],
      updates: [message('m2', peer, '2099-01-01T00:00:00.123457Z')],
      nextSequence: 17,
      hasMore: true,
      resetRequired: false,
    });
    await settle();
    const second = request(change);
    expect(second.request.params.get('afterSequence')).toBe('17');
    second.flush({
      items: [],
      updates: [],
      nextSequence: 19,
      hasMore: false,
      resetRequired: false,
    });
    await first;
    accounts();
    expect(store.messages().map((row) => row.id)).toEqual(['m1', 'm2']);
  });

  it('keeps historical windows contiguous and masks quotes on a private hide', async () => {
    await setup();
    const target = message('old'),
      quote = {
        ...message('quote'),
        reply: { messageId: 'old', deleted: false, snippet: 'private text' },
      };
    const jump = store.jumpToMessage('old');
    request(history + '/old/context').flush({
      anchorMessageId: 'old',
      items: [target, quote],
      hasOlder: true,
      olderCursor: 'before',
      hasNewer: true,
      newerCursor: 'after',
    });
    await jump;
    const sync = store.onSseReconnected();
    request(change).flush({
      items: [
        { sequence: 3, kind: 'DM_MESSAGE_HIDDEN', messageId: 'old' },
        { sequence: 4, kind: 'DM_MESSAGE_CREATED', messageId: 'new' },
      ],
      updates: [message('new', peer, '2099-01-02T00:00:00Z')],
      nextSequence: 4,
      hasMore: false,
      resetRequired: false,
    });
    await sync;
    accounts();
    expect(store.isDetachedWindow()).toBe(true);
    expect(store.detachedUnreadCount()).toBe(1);
    expect(store.messages()).toEqual([
      { ...quote, reply: { messageId: 'old', senderId: undefined, deleted: true } },
    ]);
    const newer = store.loadNewerMessages();
    const next = request(history);
    expect(next.request.params.get('direction')).toBe('NEWER');
    next.flush({ items: [message('next')], hasMore: false });
    await newer;
    expect(store.messages().some((m) => m.id === 'new')).toBe(false);
  });

  it('removes the selected emoji immediately and keeps the other person’s reaction', async () => {
    const other = { emoji: '❤️', userId: peer } as const;
    await setup([{ ...message('m1'), reactions: [{ emoji: '👍', userId: me }, other] }]);

    const pending = store.toggleReaction('m1', '👍');
    expect(store.messages()[0]?.reactions).toEqual([other]);
    const reaction = request(history + '/m1/reaction');
    expect(reaction.request.method).toBe('DELETE');
    reaction.flush([other]);
    expect((await pending).ok).toBe(true);
    expect(store.messages()[0]?.reactions).toEqual([other]);
  });

  it('rolls back only the failed reaction while an unrelated message arrives', async () => {
    await setup();
    const pending = store.toggleReaction('m1', '👍');
    expect(store.mutationPending()).toBe(true);
    expect(store.mutationError()).toBeNull();
    expect(store.messages()[0]?.reactions).toEqual([{ emoji: '👍', userId: me }]);
    expect((await store.toggleReaction('m1', '🔥')).ok).toBe(false);
    const reaction = request(history + '/m1/reaction');
    const sync = store.onSseReconnected();
    request(change).flush({
      items: [{ kind: 'DM_MESSAGE_CREATED', sequence: 1, messageId: 'm2' }],
      updates: [message('m2')],
      nextSequence: 1,
      hasMore: false,
      resetRequired: false,
    });
    await sync;
    reaction.flush(null, { status: 409, statusText: 'Conflict' });
    expect((await pending).ok).toBe(false);
    expect(store.mutationPending()).toBe(false);
    expect(store.mutationError()).toEqual({
      key: 'message:m1',
      message: 'Couldn’t save the reaction.',
      problem: { type: 'about:blank', status: 409 },
    });
    accounts();
    expect(store.messages().map((row) => row.id)).toEqual(['m1', 'm2']);
    expect(store.messages()[0]?.reactions).toEqual([]);
  });

  it('keeps the page cursor on failure and tracks an explicit retry as a pending read', async () => {
    await setup();
    const load = store.loadOlderMessages();
    expect(store.pendingReadKeys().has('older')).toBe(true);
    expect(store.operationStatus()).toBe('pending');
    await store.loadOlderMessages();
    const interrupted = request(history);
    expect(interrupted.request.params.get('cursor')).toBe('older');
    interrupted.flush(null, { status: 503, statusText: 'Unavailable' });
    await load;
    expect(store.operationStatus()).toBe('error');
    expect(store.operationError()).toMatchObject({ key: 'older', problem: { status: 503 } });
    expect(store.messages().map((row) => row.id)).toEqual(['m1']);
    const retry = store.loadOlderMessages();
    const next = request(history);
    expect(next.request.params.get('cursor')).toBe('older');
    next.flush({ items: [message('m0')], hasMore: false });
    await retry;
    expect(store.operationStatus()).toBe('success');
    expect(store.operationError()).toBeNull();
    expect(store.messages().map((row) => row.id)).toEqual(['m0', 'm1']);
  });

  it('can retry an errored initial history read without touching the selected thread', async () => {
    store.setCurrentUser(me);
    store.openThread('thread');
    TestBed.tick();
    accounts();
    request(history).flush(null, { status: 503, statusText: 'Unavailable' });
    await settle();
    expect(store.messagesError()).toMatchObject({ status: 503 });
    store.retryMessages();
    TestBed.tick();
    request(history).flush({ items: [message('restored')], hasMore: false });
    await settle();
    expect(store.messagesError()).toBeUndefined();
    expect(store.messages().map((row) => row.id)).toEqual(['restored']);
  });

  it('uses the explicit correction target for the optimistic quote without losing a different reply', async () => {
    const target = message('correction-target');
    const reply = message('unrelated-reply');
    await setup([target, reply]);
    store.startReply(reply);
    const result = store.sendMessage(
      {
        kind: 'CORRECTION',
        body: target.body!,
        correctedBody: 'Better wording',
        replyToMessageId: target.id,
      },
      undefined,
      false,
    );
    const req = request(history);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toMatchObject({ kind: 'CORRECTION', replyToMessageId: target.id });
    expect(store.messages().find((row) => row.deliveryStatus === 'SENDING')?.reply?.messageId).toBe(
      target.id,
    );
    expect(store.replyingTo()?.id).toBe(reply.id);
    req.flush({ ...message('sent', me), ...req.request.body });
    expect((await result).ok).toBe(true);
    expect(store.replyingTo()?.id).toBe(reply.id);
  });

  it('sends and applies contiguous live frames without fetching changes, inbox, or unread count', async () => {
    await setup([message('m1')], 12);
    const sending = store.sendMessage({ kind: 'TEXT', body: 'one write only' });
    const post = request(history);
    expect(post.request.method).toBe('POST');
    const sent = { ...message('sent', me, '2099-01-01T00:00:01Z'), ...post.request.body };
    post.flush(sent);
    expect((await sending).ok).toBe(true);
    store.handleSseEvent({
      type: 'DM_MESSAGE_CREATED',
      sequence: 13,
      conversationId: 'thread',
      actorId: me,
      message: sent,
      targetMessageId: sent.id,
    });
    const inbound = {
      ...message('peer-echo', peer, '2099-01-01T00:00:02Z'),
      reply: { messageId: sent.id, snippet: 'one write only', deleted: false },
    };
    const event = {
      type: 'DM_MESSAGE_CREATED' as const,
      sequence: 14,
      conversationId: 'thread',
      actorId: peer,
      message: inbound,
      targetMessageId: inbound.id,
    };
    store.handleSseEvent(event);
    store.handleSseEvent(event);
    expect(store.messages().filter((row) => row.id === sent.id)).toHaveLength(1);
    expect(store.messages().at(-1)?.reply?.messageId).toBe(sent.id);
    expect(store.conversations()[0]).toMatchObject({
      unreadCount: 2,
      lastMessagePreview: inbound.body,
    });

    await new Promise((resolve) => setTimeout(resolve, 240));
    http.expectNone((req) => req.method === 'GET' && req.url.startsWith(root));
  });

  it('refreshes the archive only when a live message actually resurfaces its thread', async () => {
    store.setTab('ARCHIVED');
    store.setCurrentUser(me);
    TestBed.tick();
    request(root + '/conversations').flush({
      items: [{ ...conversation, archived: true, muted: true }],
      hasMore: false,
    });
    request(root + '/unread-count').flush({ unreadConversations: 0 });
    await settle();

    const receive = (id: string, archived: boolean, seq: number) => {
      const inbound = message(id, peer, `2099-01-01T00:00:0${seq}Z`);
      store.handleSseEvent({
        type: 'DM_MESSAGE_CREATED',
        sequence: seq,
        conversationId: 'thread',
        actorId: peer,
        targetMessageId: id,
        message: inbound,
        archived,
      });
    };

    vi.useFakeTimers();
    try {
      receive('muted', true, 1);
      await vi.advanceTimersByTimeAsync(240);
      http.expectNone((req) => req.url.startsWith(root));
      expect(store.unreadConversations()).toBe(0);
      expect(store.conversations()[0]?.lastMessagePreview).toBe('muted');

      receive('resurfaced', false, 2);
      await vi.advanceTimersByTimeAsync(240);
      TestBed.tick();
      request(root + '/conversations').flush({ items: [], hasMore: false });
      request(root + '/unread-count').flush({ unreadConversations: 1 });
      await settle();
      expect(store.conversations()).toEqual([]);
      expect(store.unreadConversations()).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('ignores the sender’s redacted echo from a sibling tab during its POST', async () => {
    await setup([message('m1')], 3);
    const sending = store.sendMessage({ kind: 'TEXT', body: 'sent from this tab' });
    const post = request(history);
    const distributed = {
      conversationId: 'thread',
      actorId: me,
      messageId: 'same-tab',
      sequence: 4,
      created: true,
    };
    store.handleSiblingChange(distributed);
    post.flush({ ...message('same-tab', me, '2099-01-01T00:00:02Z'), ...post.request.body });
    await sending;
    await new Promise((resolve) => setTimeout(resolve, 240));
    http.expectNone((req) => req.method === 'GET' && req.url.startsWith(root));
  });

  it('sends just one read POST and only includes the explicitly visible receipt target', async () => {
    await setup([message('m1')], 8);
    const first = store.markLatestRead('some-other-message');
    const read = request(root + '/conversations/thread/read');
    expect(read.request.body).toEqual({ lastReadMessageId: 'm1' });
    read.flush(null);
    await first;
    expect(store.unreadConversations()).toBe(0);
    await store.markLatestRead('m1');
    http.expectNone(root + '/conversations/thread/read');

    const next = message('m2', peer, '2099-01-01T00:00:01Z');
    store.handleSseEvent({
      type: 'DM_MESSAGE_CREATED',
      sequence: 9,
      conversationId: 'thread',
      actorId: peer,
      targetMessageId: next.id,
      message: next,
    });
    expect(store.unreadConversations()).toBe(1);
    const second = store.markLatestRead(next.id);
    const shared = request(root + '/conversations/thread/read');
    expect(shared.request.body).toEqual({ lastReadMessageId: 'm2', shareReceipt: true });
    shared.flush(null);
    await second;
    expect(store.unreadConversations()).toBe(0);
    http.expectNone((req) => req.method === 'GET' && req.url.startsWith(root));
  });

  it('uses changes only when the live sequence skips a committed event', async () => {
    await setup([message('m1')], 8);
    const next = message('m3', peer, '2099-01-01T00:00:02Z');
    store.handleSseEvent({
      type: 'DM_MESSAGE_CREATED',
      sequence: 10,
      conversationId: 'thread',
      actorId: peer,
      targetMessageId: next.id,
      message: next,
    });
    expect(store.messages().at(-1)?.id).toBe('m3');
    await new Promise((resolve) => setTimeout(resolve, 180));
    const catchup = request(change);
    expect(catchup.request.params.get('afterSequence')).toBe('8');
    catchup.flush({
      nextSequence: 10,
      hasMore: false,
      resetRequired: false,
      items: [{ sequence: 9, kind: 'DM_MESSAGE_CREATED', messageId: 'm2' }],
      updates: [message('m2', peer, '2099-01-01T00:00:01Z')],
    });
    await settle();
    expect(store.messages().map((row) => row.id)).toEqual(['m1', 'm2', 'm3']);
    http.expectNone(root + '/conversations');
    http.expectNone(root + '/unread-count');
  });

  it('does not send a typing POST for a quick type-and-send', async () => {
    await setup();
    vi.useFakeTimers();
    try {
      store.notifyTyping(true);
      const sent = store.sendMessage({ kind: 'TEXT', body: 'quick' });
      const post = request(history);
      post.flush({ ...message('quick', me), ...post.request.body });
      await sent;
      await vi.advanceTimersByTimeAsync(400);
      http.expectNone(root + '/conversations/thread/typing');
    } finally {
      vi.useRealTimers();
    }
  });

  it('cancels private history and clears optimistic rows on a direct account switch', async () => {
    await setup();
    const page = store.loadOlderMessages();
    const staleHistory = request(history);
    const send = store.sendMessage({ kind: 'TEXT', body: 'account A only' });
    const staleSend = request(history);
    expect(store.messages().some((row) => row.body === 'account A only')).toBe(true);
    store.setCurrentUser('account-b');
    expect(staleHistory.cancelled).toBe(true);
    expect(staleSend.cancelled).toBe(true);
    await page;
    await send;
    TestBed.tick();
    accounts();
    expect(store.messages()).toEqual([]);
    expect(store.activeConversationId()).toBeNull();
  });
});
