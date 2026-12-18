import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ApplicationRef } from '@angular/core';
import { ChatSocketService } from './chat-socket.service';
import { ChatCommandTestTransport } from './chat-command.testing';
import { API_BASE_URL } from '../../../core/http/api-base-url.token';
import type { ChatMessage, DraftPayload, InboxItem } from './chats.api';
import type { GifItem } from '../../../shared/models/gif.model';
import { ChatsStore, mergeChatMessages } from './chats.store';

const conversation = '/api/v1/conversations';
const requests = '/api/v1/message-requests/page';
const url = `${conversation}/room/messages`;
const row: InboxItem = {
  conversationId: 'room',
  status: 'ACTIVE',
  participant: {
    id: 'peer',
    username: null,
    displayName: 'Peer',
    avatarUrl: null,
    countryCode: null,
    nativeLanguage: null,
  },
  lastMessagePreview: null,
  lastActivityAt: '2026-12-15T20:01:00Z',
  unreadCount: 1,
};
const gifDraft: GifItem = {
  id: 'wave', providerId: 'wave', title: 'Wave',
  previewUrl: 'https://static.klipy.com/wave.gif',
  url: 'https://static.klipy.com/wave.gif',
};
function message(sequence: number, clientMessageId: string, senderId = 'me'): ChatMessage {
  return {
    id: `msg-${sequence}`,
    conversationId: 'room',
    sequence,
    senderId,
    clientMessageId,
    text: 'Hello',
    createdAt: '2026-12-15T20:01:00Z',
    editedAt: null,
    deletedAt: null,
  };
}

async function settleResources(): Promise<void> {
  await Promise.resolve();
  TestBed.tick();
  await Promise.resolve();
  TestBed.tick();
}

describe('ChatsStore', () => {
  let store: ChatsStore;
  let http: HttpTestingController;
  let commands: ChatCommandTestTransport;

  function inbox(items = [row]) {
    TestBed.tick();
    http.expectOne(conversation).flush({
      items,
      nextBeforeActivityAt: null,
      nextBeforeConversationId: null,
    });
  }

  function lists(items = [row]) {
    inbox(items);
    TestBed.tick();
    http.expectOne(requests).flush({ items: [], nextExpiresAt: null, nextConversationId: null });
  }

  async function connected(items = [row]) {
    store.setAccount('me');
    lists(items);
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    store.open('room');
    TestBed.tick();
    const request = http.expectOne(url);
    expect(request.request.transferCache).toBe(false);
    request.flush({
      messages: [message(2, 'existing', 'peer')],
      nextBeforeSequence: 2,
    });
    await settleResources();
  }

  beforeEach(() => {
    commands = new ChatCommandTestTransport();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ChatSocketService, useValue: commands },
        { provide: API_BASE_URL, useValue: '/api' },
      ],
    });
    store = TestBed.inject(ChatsStore);
    store.setRequestsVisible(true);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    commands.verify();
    http.verify({ ignoreCancelled: true });
  });

  it('updates loaded inbox rows in server order without a REST read', async () => {
    store.setRequestsVisible(false);
    store.setAccount('me');
    const other = { ...row, conversationId: 'other', lastActivityAt: '2026-12-15T20:02:00Z' };
    inbox([other, row]);
    await settleResources();

    const update = { ...row, lastMessagePreview: 'New message', lastActivityAt: '2026-12-15T20:03:00Z', unreadCount: 2 };
    expect(store.applyLiveInbox('other-account', 'room', update)).toBe(false);
    expect(store.applyLiveInbox('me', 'room', update)).toBe(true);
    expect(store.inbox()).toEqual([update, other]);
    expect(store.recentInbox()).toEqual([update, other]);
    expect(store.applyLiveInbox('me', 'room', row)).toBe(true);
    expect(store.inbox()).toEqual([update, other]);
    await settleResources();
    http.expectNone(conversation);
    http.expectNone(requests);
    http.expectNone(url);
  });

  it('removes only the confirmed deleted conversation and leaves it in place on failure', async () => {
    const other = { ...row, conversationId: 'other' };
    await connected([row, other]);

    let result: boolean | undefined;
    const complete = (deleted: boolean) => { result = deleted; };
    store.deleteConversation('room', complete);
    expect(store.inbox()).toEqual([row, other]);
    const failure = http.expectOne({ url: conversation + '/room', method: 'DELETE' });
    failure.flush({}, { status: 500, statusText: 'Server error' });
    await Promise.resolve();
    expect(result).toBe(false);
    expect(store.inbox()).toEqual([row, other]);

    store.deleteConversation('room', complete);
    const deletion = http.expectOne({ url: conversation + '/room', method: 'DELETE' });
    deletion.flush(null, { status: 204, statusText: 'No Content' });
    await Promise.resolve();
    expect(result).toBe(true);
    expect(store.inbox()).toEqual([other]);
    expect(store.messages()).toEqual([]);
    inbox([other]);
    await settleResources();
  });

  it('loads a bootstrap snapshot instead of a separate first inbox page', async () => {
    store.setRequestsVisible(false);
    store.setAccount('me', true);
    TestBed.tick();
    const summary = { unreadMessages: 1, unreadConversations: 1, pendingRequests: 0, unseenRequests: 0 };
    http.expectOne(`${conversation}/bootstrap`).flush({
      revision: 7, unreadSummary: summary,
      conversations: { items: [row], nextBeforeActivityAt: null, nextBeforeConversationId: null },
    });
    await settleResources();
    expect(store.inbox()).toEqual([row]);
    expect(store.inboxBootstrap()?.unreadSummary).toEqual(summary);
    http.expectNone(conversation);
    http.expectNone(requests);
  });

  it('applies visible edits, reactions and personal hides without reloading history', async () => {
    await connected();
    const edited = { ...message(2, 'existing', 'peer'), kind: 'TEXT' as const, text: 'Edited',
      editedAt: '2026-12-16T18:00:00Z' };
    const mutation = { conversationId: 'room', messageId: edited.id, message: edited };
    expect(store.applyLiveMutation('another', mutation)).toBe(false);
    expect(store.applyLiveMutation('me', mutation)).toBe(true);
    expect(store.messages()[0]?.text).toBe('Edited');
    expect(store.applyLiveMutation('me', { ...mutation, message: { ...edited,
      reactions: [{ emoji: '👍', count: 1, reactedByMe: false }] } })).toBe(true);
    expect(store.messages()[0]?.reactions).toEqual([{ emoji: '👍', count: 1, reactedByMe: false }]);
    expect(store.applyLiveMutation('me', { ...mutation, message: null })).toBe(true);
    expect(store.messages()).toEqual([]);
    await settleResources();
    http.expectNone(url);
    http.expectNone(conversation);
    http.expectNone(requests);
  });

  it('applies a complete scoped mutation revision without any messaging GET', async () => {
    await connected();
    const edited = { ...message(2, 'existing', 'peer'), kind: 'TEXT' as const, text: 'Changed',
      editedAt: '2026-12-16T18:00:00Z' };
    const item = { ...row, lastMessagePreview: 'Changed' };
    expect(store.applyRevision({
      account: 'me', live: true, invalidateHistory: false, conversationId: 'room',
      mutation: { conversationId: 'room', messageId: edited.id, message: edited },
      inboxState: { item, unreadSummary: { unreadMessages: 1, unreadConversations: 1,
        pendingRequests: 0, unseenRequests: 0 } },
    }, 8)).toBe(false);
    await settleResources();
    expect(store.messages()[0]?.text).toBe('Changed');
    expect(store.inbox()[0]?.lastMessagePreview).toBe('Changed');
    http.expectNone(req => req.url.startsWith(conversation) || req.url === requests);
  });

  it('opens a snapshot-capable thread with one read and adopts its permissions', async () => {
    store.setRequestsVisible(false);
    store.setAccount('me');
    inbox();
    await settleResources();

    store.open('room', true);
    TestBed.tick();
    const snapshot = http.expectOne(`${conversation}/room/thread`);
    expect(snapshot.request.transferCache).toBe(false);
    snapshot.flush({
      details: { conversationId: 'room', participant: row.participant, status: 'ACTIVE', canSend: true, lastReadSequence: 1 },
      history: { messages: [message(2, 'existing', 'peer')], nextBeforeSequence: null },
    });
    await settleResources();
    expect(store.messages().map(item => item.id)).toEqual(['msg-2']);
    expect(store.activeDetails()?.canSend).toBe(true);
    http.expectNone(url);
    http.expectNone(`${conversation}/room`);
    http.expectNone(requests);
  });

  it('loads pending requests only while the requests view is active', async () => {
    store.setRequestsVisible(false);
    store.setAccount('me');
    inbox();
    await settleResources();
    http.expectNone(requests);

    store.refresh({ includeRequests: true, includeHistory: false });
    inbox();
    await settleResources();
    http.expectNone(requests);

    store.setRequestsVisible(true);
    TestBed.tick();
    http.expectOne(requests).flush({ items: [], nextExpiresAt: null, nextConversationId: null });
    await settleResources();

    store.setRequestsVisible(false);
    await settleResources();
    http.expectNone(requests);
  });

  it('undoes reply selection without affecting the draft and preserves target through text retry', async () => {
    await connected();
    store.setDraft('Draft reply');
    const original = store.messages()[0]!;
    expect(store.selectReply(original)).toBe(true);
    store.clearReply();
    expect(store.draft()).toBe('Draft reply');
    expect(store.selectReply(original)).toBe(true);
    store.send();
    const req = commands.expectOne('SEND');
    expect(req.command.send).toMatchObject({ text: 'Draft reply', replyToMessageId: 'msg-2' });
    expect(store.replyDraft()).toBeNull();
    expect(store.messages().at(-1)?.reply?.messageId).toBe('msg-2');
    const payload = req.command.send as DraftPayload;
    req.flush(null, { status: 400, statusText: 'Bad Request' });
    await settleResources();
    store.retry(payload.clientMessageId);
    const repeated = commands.expectOne('SEND');
    expect(repeated.command.send).toEqual(payload);
    repeated.flush(null, { status: 400, statusText: 'Bad Request' });
    await settleResources();
  });

  it('queues a correction as an ordinary text reply without consuming an existing draft or reply', async () => {
    await connected();
    const source = store.messages()[0]!;
    store.setDraft('An unrelated draft');
    expect(store.selectReply(source)).toBe(true);
    expect(store.enqueueTextReply({ ...source, conversationId: 'other' }, 'Suggested correction')).toBe(false);
    expect(store.enqueueTextReply({ ...source, locallyDeleted: true }, 'Suggested correction')).toBe(false);
    expect(store.enqueueTextReply(source, 'Suggested correction:\nHello there')).toBe(true);
    const command = commands.expectOne('SEND');
    expect(command.command.send).toMatchObject({
      text: 'Suggested correction:\nHello there',
      replyToMessageId: source.id,
    });
    expect(store.draft()).toBe('An unrelated draft');
    expect(store.replyDraft()?.messageId).toBe(source.id);
    command.flush(null, { status: 429, statusText: 'Too Many Requests' });
    expect(store.messages().at(-1)?.delivery).toBe('failed');
    expect(store.draft()).toBe('An unrelated draft');
    expect(store.replyDraft()?.messageId).toBe(source.id);
  });

  it('retries a typed correction with the identical metadata and client message id', async () => {
    await connected();
    const source = store.messages()[0]!;
    const correction = { wording: 'Hello there', explanation: 'A friendly greeting.' };
    const text = 'Suggested correction:\nHello there\n\nA friendly greeting.';
    expect(store.enqueueTextReply({ ...source, senderId: 'me' }, text, correction)).toBe(false);
    expect(store.enqueueTextReply(source, text, correction)).toBe(true);
    const command = commands.expectOne('SEND');
    const payload = command.command.send as DraftPayload;
    expect(payload).toMatchObject({ text, replyToMessageId: source.id, correction });
    expect(store.messages().at(-1)?.correction).toEqual(correction);
    command.flush(null, { status: 429, statusText: 'Too Many Requests' });
    store.retry(payload.clientMessageId);
    const repeated = commands.expectOne('SEND');
    expect(repeated.command.send).toEqual(payload);
    repeated.flush(null, { status: 400, statusText: 'Bad Request' });
  });

  it('carries the reply target with GIF and voice without touching the text draft', async () => {
    await connected();
    const original = store.messages()[0]!;
    store.setDraft('Keep this');
    store.selectReply(original);
    expect(store.enqueueGif('gif-example-slug')).toBe(true);
    TestBed.tick();
    const gifPost = http.expectOne({ method: 'POST', url: `${url}/gif` });
    expect(gifPost.request.body.replyToMessageId).toBe('msg-2');
    gifPost.flush(null, { status: 400, statusText: 'Bad Request' });
    await settleResources();
    store.selectReply(original);
    expect(
      store.enqueueVoice(
        { recording: new Blob(['voice'], { type: 'audio/webm' }), durationMs: 1200, waveform: [] },
        false,
      ),
    ).toBe(true);
    TestBed.tick();
    const voicePost = http.expectOne({ method: 'POST', url: `${url}/voice` });
    expect((voicePost.request.body as FormData).get('replyToMessageId')).toBe('msg-2');
    expect(store.draft()).toBe('Keep this');
    voicePost.flush(null, { status: 400, statusText: 'Bad Request' });
    await settleResources();
  });

  it('returns an exact authorized old window without mixing it into live history', async () => {
    await connected();
    store.selectReplyContext('msg-1');
    TestBed.tick();
    const context = http.expectOne({ method: 'GET', url: `${url}/msg-1/context` });
    context.flush({ messages: [message(1, 'target', 'peer')], anchorMessageId: 'msg-1' });
    await settleResources();
    TestBed.tick();
    expect(store.replyContextMessages()?.map((item) => item.id)).toEqual(['msg-1']);
    expect(store.messages().map((item) => item.id)).toEqual(['msg-2']);
    store.selectReplyContext(null);
    TestBed.tick();
    store.selectReplyContext('msg-1');
    TestBed.tick();
    http.expectOne(`${url}/msg-1/context`).flush({
      messages: [{ ...message(1, 'target', 'peer'), conversationId: 'different' }],
      anchorMessageId: 'msg-1',
    });
    await settleResources();
    TestBed.tick();
    expect(store.replyContextMessages()).toEqual([]);
  });

  it('does not reload a settled reply window for an unrelated live edit', async () => {
    await connected();
    store.selectReplyContext('msg-1');
    TestBed.tick();
    const context = `${url}/msg-1/context`;
    http.expectOne(context).flush({messages: [message(1, 'target', 'peer')], anchorMessageId: 'msg-1'});
    await settleResources();
    const window = store.replyContextMessages();
    const timeline = store.messages();
    const unrelated = { ...message(99, 'outside both windows', 'peer'), kind: 'TEXT' as const };
    expect(store.applyLiveMutation('me', {
      conversationId: 'room', messageId: unrelated.id, message: unrelated,
    })).toBe(true);
    await settleResources();
    http.expectNone(context);
    expect(store.replyContextMessages()).toBe(window);
    expect(store.messages()).toBe(timeline);

    const target = { ...message(1, 'target', 'peer'), text: 'updated target', kind: 'TEXT' as const };
    expect(store.applyLiveMutation('me', {
      conversationId: 'room', messageId: target.id, message: target,
    })).toBe(true);
    TestBed.tick();
    http.expectOne(context).flush({messages: [target], anchorMessageId: 'msg-1'});
    await settleResources();
    expect(store.replyContextMessages()?.[0]?.text).toBe('updated target');
  });

  it('aborts an older reply lookup when the caller leaves the context', async () => {
    await connected();
    store.selectReplyContext('msg-1');
    TestBed.tick();
    const pending = http.expectOne({ method: 'GET', url: `${url}/msg-1/context` });
    store.selectReplyContext(null);
    TestBed.tick();
    expect(pending.cancelled).toBe(true);
    expect(store.replyContextMessages()).toBeUndefined();
    expect(store.messages().map((item) => item.id)).toEqual(['msg-2']);
  });

  it('applies one optimistic reaction and serializes the latest rapid intent without changing inbox', async () => {
    await connected();
    const before = store.inbox();

    store.toggleReaction('msg-2', '👍');
    const pending = commands.expectOne('REACT');
    expect(pending.command.reaction).toEqual({ emoji: '👍' });
    expect(store.messages()[0]?.reactions).toEqual([{ emoji: '👍', count: 1, reactedByMe: true }]);

    store.toggleReaction('msg-2', '🔥');
    store.toggleReaction('msg-2', '👏');
    commands.expectNone('REACT', 'UNREACT');
    expect(store.messages()[0]?.reactions).toEqual([{ emoji: '👏', count: 1, reactedByMe: true }]);
    pending.flush({ reactions: [{ emoji: '👍', count: 2, reactedByMe: true }] });
    await settleResources();
    const latest = commands.expectOne('REACT');
    expect(latest.command.reaction).toEqual({ emoji: '👏' });
    expect(store.messages()[0]?.reactions).toEqual([
      { emoji: '👍', count: 1, reactedByMe: false },
      { emoji: '👏', count: 1, reactedByMe: true },
    ]);
    latest.flush({ reactions: [{ emoji: '👏', count: 3, reactedByMe: true }] });
    await settleResources();

    store.toggleReaction('msg-2', '👏');
    expect(store.messages()[0]?.reactions).toEqual([{ emoji: '👏', count: 2, reactedByMe: false }]);
    commands.expectOne('UNREACT').flush({});
    await settleResources();
    expect(store.messages()[0]).toMatchObject({ id: 'msg-2', sequence: 2, reactions: [] });
    expect(store.inbox()).toBe(before);
  });

  it('rolls back only the failed reaction and keeps newer peer totals', async () => {
    await connected();
    store.toggleReaction('msg-2', '❤️');
    const mutation = commands.expectOne('REACT');
    store.refresh();
    TestBed.tick();
    lists();
    TestBed.tick();
    http.expectOne(url).flush({
      messages: [
        {
          ...message(2, 'existing', 'peer'),
          reactions: [{ emoji: '❤️', count: 4, reactedByMe: false }],
        },
      ],
      nextBeforeSequence: 2,
    });
    await settleResources();
    expect(store.messages()[0]?.reactions).toEqual([{ emoji: '❤️', count: 5, reactedByMe: true }]);
    mutation.flush({}, { status: 503, statusText: 'Unavailable' });
    await settleResources();
    expect(store.messages()[0]?.reactions).toEqual([{ emoji: '❤️', count: 4, reactedByMe: false }]);
    expect(store.actionError()).toBe('Couldn’t update your reaction. Try again.');
  });

  it('does not replay a queued reaction after leaving the conversation', async () => {
    await connected();
    store.toggleReaction('msg-2', '👍');
    const mutation = commands.expectOne('REACT');
    store.toggleReaction('msg-2', '🔥');
    store.open(null);
    await settleResources();
    mutation.flush({ reactions: [{ emoji: '👍', count: 1, reactedByMe: true }] });
    await settleResources();
    commands.expectNone('REACT', 'UNREACT');
    expect(store.reactingTo().size).toBe(0);
    expect(store.messages()).toEqual([]);
  });

  it('does not replace a confirmed reaction with history requested before it was saved', async () => {
    await connected();
    store.refresh();
    TestBed.tick();
    lists();
    TestBed.tick();
    const staleHistory = http.expectOne(url);
    store.toggleReaction('msg-2', '👏');
    commands.expectOne('REACT').flush({
      reactions: [{ emoji: '👏', count: 1, reactedByMe: true }],
    });
    await settleResources();
    staleHistory.flush({ messages: [message(2, 'existing', 'peer')], nextBeforeSequence: 2 });
    await settleResources();

    expect(store.messages()[0]?.reactions).toEqual([{ emoji: '👏', count: 1, reactedByMe: true }]);
  });

  it('treats omitted empty collections and cursors as empty chats, requests and history', async () => {
    store.setAccount('me');
    TestBed.tick();
    http.expectOne(conversation).flush({});
    TestBed.tick();
    http.expectOne(requests).flush({});
    await settleResources();
    expect(store.inbox()).toEqual([]);
    expect(store.requests()).toEqual([]);
    expect(store.inboxError()).toBeNull();
    expect(store.requestsError()).toBeNull();
    expect(store.hasMoreInbox()).toBe(false);
    expect(store.hasMoreRequests()).toBe(false);

    store.open('room');
    TestBed.tick();
    http.expectOne(url).flush({});
    await settleResources();
    expect(store.messages()).toEqual([]);
    expect(store.historyError()).toBeNull();
    expect(store.hasOlder()).toBe(false);
  });

  it('keeps chats usable when the pending requests response has a malformed list', async () => {
    store.setAccount('me');
    TestBed.tick();
    http.expectOne(conversation).flush({ items: [row] });
    TestBed.tick();
    http.expectOne(requests).flush({ items: 'unexpected' });
    await settleResources();
    expect(store.inbox()).toEqual([row]);
    expect(store.requests()).toEqual([]);
    expect(store.requestsError()).toBeTruthy();
  });

  it('sorts authoritative sequence, reconciles duplicates and scopes client IDs to the sender', () => {
    const all = mergeChatMessages([], [message(3, 'a'), message(1, 'a', 'peer'), message(3, 'a')]);
    expect(all.map((m) => m.sequence)).toEqual([1, 3]);
    expect(new Set(all.map((m) => m.key)).size).toBe(2);
  });

  it('merges ordered appends, overlapping older pages and authoritative replacements', () => {
    const initial = mergeChatMessages([], [message(3, 'third'), message(4, 'fourth')]);
    const appended = mergeChatMessages(initial, [message(5, 'fifth')]);
    expect(appended.map((item) => item.sequence)).toEqual([3, 4, 5]);
    expect(appended[0]).toBe(initial[0]);

    const revised = { ...message(4, 'fourth'), text: 'Edited' };
    const reconciled = mergeChatMessages(appended, [
      message(2, 'second'), revised, message(1, 'first'), revised,
    ]);
    expect(reconciled.map((item) => item.sequence)).toEqual([1, 2, 3, 4, 5]);
    expect(reconciled[3]?.text).toBe('Edited');
    expect(reconciled[2]).toBe(initial[0]);
  });

  it('prioritizes failed over draft over sending over the server preview without changing rows', async () => {
    await connected();
    const server = { ...row, lastMessagePreview: 'From the server' };
    store.refresh();
    TestBed.tick();
    lists([server]);
    TestBed.tick();
    http.expectOne(url).flush({ messages: [], nextBeforeSequence: null });
    await settleResources();
    const preview = () => store.inboxPreviews().get('room');
    expect(preview()).toEqual({ kind: 'latest', text: 'From the server' });

    store.setDraft('  First draft  ');
    expect(preview()).toEqual({ kind: 'draft', text: 'First draft' });
    store.send();
    const post = commands.expectOne('SEND');
    expect(preview()).toEqual({ kind: 'pending', source: 'send' });

    store.setDraft('New draft');
    expect(preview()).toEqual({ kind: 'draft', text: 'New draft' });
    post.flush(null, { status: 429, statusText: 'Too Many Requests' });
    await settleResources();
    expect(preview()).toEqual({ kind: 'failed' });
    expect(store.inbox()).toEqual([server]);

    store.dismissFailed((post.command.send as DraftPayload).clientMessageId);
    expect(preview()).toEqual({ kind: 'draft', text: 'New draft' });
  });

  it('retries the same GIF provider ID without clearing a text draft', async () => {
    await connected();
    store.setDraft('Keep this');
    store.setGifDraft(gifDraft);
    expect(store.enqueueGif('gif-example-slug')).toBe(true);
    expect(store.gifDraft()).toBeNull();
    TestBed.tick();
    const post = http.expectOne({ method: 'POST', url: url + '/gif' });
    expect(post.request.body.providerId).toBe('gif-example-slug');
    expect(post.request.body.url).toBeUndefined();
    post.flush(null, { status: 429, statusText: 'Too Many Requests' });
    await settleResources();
    expect(store.messages().at(-1)?.delivery).toBe('failed');
    const retry = vi.fn();
    store.retry(post.request.body.clientMessageId, retry);
    TestBed.tick();
    const second = http.expectOne({ method: 'POST', url: url + '/gif' });
    expect(second.request.body).toEqual(post.request.body);
    expect(store.draft()).toBe('Keep this');
    second.flush(null, { status: 429, statusText: 'Too Many Requests' });
    await Promise.resolve();
    expect(retry).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('rejects a GIF at the outbox limit without discarding a draft or reply', async () => {
    await connected();
    for (let n = 0; n < 30; n++) expect(store.enqueueGif('gif-example-slug')).toBe(true);
    const accepted = http.match({ method: 'POST', url: `${url}/gif` });
    expect(accepted).toHaveLength(30);
    store.setDraft('Keep this text');
    const source = store.messages()[0];
    if (!source) throw new Error('Missing reply fixture');
    expect(store.selectReply(source)).toBe(true);
    store.setGifDraft(gifDraft);
    expect(store.enqueueGif('another-gif')).toBe(false);
    expect(store.gifDraft()).toBe(gifDraft);
    expect(store.draft()).toBe('Keep this text');
    expect(store.replyDraft()?.messageId).toBe(source.id);
    TestBed.tick();
    http.expectNone({ method: 'POST', url: `${url}/gif` });
    for (const request of accepted) request.flush(null, { status: 400, statusText: 'Bad Request' });
  });

  it('moves voice into the shared outbox immediately and retries identical bytes and metadata', async () => {
    await connected();
    const recording = new Blob(['fixture audio'], { type: 'audio/webm' });
    const draft = { recording, durationMs: 1500, waveform: [0.2, 1, 0.5] };
    store.setDraft('Text remains');
    store.setVoiceDraft(draft);
    expect(store.enqueueVoice(draft, true)).toBe(true);
    expect(store.voiceDraft()).toBeNull();
    expect(store.draft()).toBe('Text remains');
    const item = store.messages().at(-1)!;
    expect(item).toMatchObject({
      kind: 'VOICE',
      delivery: 'uploading',
      voice: { durationMs: 1500 },
    });
    expect(item.recording).toBe(recording);

    TestBed.tick();
    const post = http.expectOne({ method: 'POST', url: url + '/voice' });
    const body = post.request.body as FormData;
    expect(post.request.transferCache).toBe(false);
    expect(body.get('clientMessageId')).toBe(item.clientMessageId);
    expect(body.get('durationMs')).toBe('1500');
    expect(body.get('waveform')).toBe('[0.2,1,0.5]');
    expect((body.get('file') as File).type).toBe('audio/webm');
    post.flush(null, { status: 429, statusText: 'Too Many Requests' });
    await settleResources();
    expect(store.messages().at(-1)?.delivery).toBe('failed');

    store.open(null);
    await settleResources();
    store.open('room');
    TestBed.tick();
    http.expectOne(url).flush({ messages: [], nextBeforeSequence: null });
    await settleResources();
    expect(store.messages().at(-1)?.recording).toBe(recording);
    const retry = vi.fn();
    store.retry(item.clientMessageId, retry);
    TestBed.tick();
    const second = http.expectOne({ method: 'POST', url: url + '/voice' });
    const retriedForm = second.request.body as FormData;
    for (const field of ['clientMessageId', 'durationMs', 'waveform']) {
      expect(retriedForm.get(field)).toBe(body.get(field));
    }
    const readBytes = (file: Blob) =>
      new Promise<Uint8Array>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
        reader.onerror = reject;
        reader.readAsArrayBuffer(file);
      });
    expect(await readBytes(retriedForm.get('file') as File)).toEqual(
      await readBytes(body.get('file') as File),
    );
    second.flush({
      conversationId: 'room',
      status: 'ACTIVE',
      message: {
        ...message(3, item.clientMessageId),
        kind: 'VOICE',
        text: null,
        voice: item.voice,
      },
    });
    await Promise.resolve();
    expect(retry).toHaveBeenCalledExactlyOnceWith(true);
    expect(store.messages().filter((msg) => msg.key === item.key)).toHaveLength(1);
    expect(store.messages().at(-1)?.delivery).toBe('sent');
    expect(store.messages().at(-1)?.recording).toBeUndefined();
    inbox();
    TestBed.tick();
    http.expectNone(requests);
    TestBed.tick();
    http.expectOne(url).flush({ messages: [] });
  });

  it('recovers a committed voice note after a lost response and keeps old servers waveform-compatible', async () => {
    await connected();
    const recording = new Blob(['fixture audio'], { type: 'audio/ogg' });
    expect(store.enqueueVoice({ recording, durationMs: 1400, waveform: [0.2] }, false)).toBe(true);
    const item = store.messages().at(-1)!;
    TestBed.tick();
    const post = http.expectOne({ method: 'POST', url: url + '/voice' });
    expect(post.request.body.has('waveform')).toBe(false);
    post.error(new ProgressEvent('error'));
    await settleResources();
    expect(store.messages().at(-1)?.delivery).toBe('unknown');
    await settleResources();
    lists();
    TestBed.tick();
    http.expectOne(url).flush({
      messages: [
        {
          ...message(3, item.clientMessageId),
          kind: 'VOICE',
          text: null,
          voice: { durationMs: 1400, mediaType: 'audio/ogg' },
        },
      ],
    });
    await settleResources();
    expect(store.messages().filter((msg) => msg.key === item.key)).toHaveLength(1);
    expect(store.messages().at(-1)?.delivery).toBe('sent');
    expect(store.messages().at(-1)?.recording).toBeUndefined();
  });

  it('preserves a selected GIF across chat navigation and clears it on account switch', async () => {
    await connected();
    store.setGifDraft(gifDraft);
    expect(store.inboxPreviews().get('room')).toEqual({ kind: 'draft', text: 'GIF' });
    store.open(null);
    await settleResources();
    expect(store.gifDraft()).toBeNull();
    store.open('room');
    TestBed.tick();
    http.expectOne(url).flush({ messages: [] });
    await settleResources();
    expect(store.gifDraft()).toBe(gifDraft);
    store.setAccount(null);
    expect(store.gifDraft()).toBeNull();
    store.setAccount('another');
    lists();
    await settleResources();
    store.open('room');
    TestBed.tick();
    http.expectOne(url).flush({ messages: [] });
    await settleResources();
    expect(store.gifDraft()).toBeNull();
  });

  it('keeps completed recording previews per chat and releases them and uploads on account switch', async () => {
    await connected();
    const preview = {
      recording: new Blob(['audio'], { type: 'audio/webm' }),
      durationMs: 1000,
      waveform: [],
    };
    store.setVoiceDraft(preview);
    store.open(null);
    await settleResources();
    expect(store.voiceDraft()).toBeNull();
    store.open('room');
    TestBed.tick();
    http.expectOne(url).flush({ messages: [] });
    await settleResources();
    expect(store.voiceDraft()).toBe(preview);
    expect(store.enqueueVoice(preview, false)).toBe(true);
    TestBed.tick();
    const post = http.expectOne(url + '/voice');
    store.setVoiceDraft(preview);
    store.setAccount('another');
    expect(post.cancelled).toBe(true);
    expect(store.voiceDraft()).toBeNull();
    expect(store.messages()).toEqual([]);
    lists();
    await settleResources();
  });

  it('scopes a first-message failure to its recipient and preserves both drafts', async () => {
    await connected();
    store.setRecipientDraft('alice', 'Hello Alice');
    store.setRecipientDraft('bob', 'Hello Bob');
    const complete = vi.fn();
    store.start('alice', 'Hello Alice', complete);
    expect(store.startingRecipient()).toBe('alice');
    expect(store.starting()).toBe(true);
    const other = vi.fn();
    store.start('bob', 'Hello Bob', other);
    expect(other).toHaveBeenCalledExactlyOnceWith(null);
    commands.expectOne('START').flush(null, { status: 400, statusText: 'Bad Request' });
    expect(store.startingRecipient()).toBeNull();
    expect(store.starting()).toBe(false);
    expect(store.startError()).toEqual({ recipientId: 'alice', message: expect.any(String) });
    expect(store.getRecipientDraft('alice')).toBe('Hello Alice');
    expect(store.getRecipientDraft('bob')).toBe('Hello Bob');
    expect(complete).toHaveBeenCalledExactlyOnceWith(null);
  });

  it('reuses the first-message idempotency key after a different recipient is contacted', async () => {
    await connected();
    const complete = vi.fn();
    store.start('alice', 'Hello Alice', complete);
    const alice = commands.expectOne('START');
    alice.flush(null, { status: 503, statusText: 'Service Unavailable' });
    store.start('bob', 'Hello Bob', complete);
    const bob = commands.expectOne('START');
    bob.flush(null, { status: 503, statusText: 'Service Unavailable' });
    store.start('alice', 'Hello Alice', complete);
    const retry = commands.expectOne('START');
    expect(retry.command.start).toEqual(alice.command.start);
    expect(retry.command.start.clientMessageId).not.toBe(bob.command.start.clientMessageId);
    retry.flush(null, { status: 503, statusText: 'Service Unavailable' });
    store.start('alice', 'Different wording', complete);
    const changed = commands.expectOne('START');
    expect(changed.command.start.clientMessageId).not.toBe(alice.command.start.clientMessageId);
    changed.flush(null, { status: 400, statusText: 'Bad Request' });
  });

  it('keeps new-message drafts per recipient and clears them on account switch', async () => {
    await connected();
    store.setRecipientDraft('alice', 'Draft for Alice');
    store.setRecipientDraft('bob', 'Draft for Bob');
    expect(store.getRecipientDraft('alice')).toBe('Draft for Alice');
    expect(store.getRecipientDraft('bob')).toBe('Draft for Bob');
    store.setAccount(null);
    expect(store.getRecipientDraft('alice')).toBe('');
    expect(store.getRecipientDraft('bob')).toBe('');
  });

  it('does not add duplicate conversation rows from an overlapping inbox page', async () => {
    store.setAccount('me');
    TestBed.tick();
    http.expectOne(conversation).flush({
      items: [row],
      nextBeforeActivityAt: row.lastActivityAt,
      nextBeforeConversationId: row.conversationId,
    });
    TestBed.tick();
    http.expectOne(requests).flush({ items: [] });
    await settleResources();
    store.loadMoreInbox();
    const second = { ...row, conversationId: 'next' };
    TestBed.tick();
    http
      .expectOne((req) => req.url === conversation)
      .flush({
        items: [row, second, second],
      });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(store.inbox()).toEqual([row, second]);
  });

  it('keeps the accumulated inbox when a later page fails and retries the same cursor', async () => {
    store.setAccount('me');
    TestBed.tick();
    http.expectOne(conversation).flush({
      items: [row], nextBeforeActivityAt: row.lastActivityAt, nextBeforeConversationId: row.conversationId,
    });
    TestBed.tick();
    http.expectOne(requests).flush({ items: [] });
    await TestBed.inject(ApplicationRef).whenStable();
    store.loadMoreInbox();
    TestBed.tick();
    http.expectOne((req) => req.url === conversation && req.params.get('beforeConversationId') === row.conversationId)
      .flush(null, { status: 503, statusText: 'Unavailable' });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(store.inbox()).toEqual([row]);
    expect(store.inboxError()).not.toBeNull();
    expect(store.hasMoreInbox()).toBe(true);
    store.loadMoreInbox();
    TestBed.tick();
    const next = { ...row, conversationId: 'next' };
    TestBed.tick();
    http.expectOne((req) => req.url === conversation && req.params.get('beforeConversationId') === row.conversationId)
      .flush({ items: [next] });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(store.inbox()).toEqual([row, next]);
    expect(store.inboxError()).toBeNull();
  });

  it('keeps inbox search and scroll scoped to the signed-in account and view', async () => {
    await connected();
    store.inboxSearchText.set('Amine');
    store.rememberInboxPosition('all:Amine', 220);
    store.rememberInboxPosition('unread:Amine', 140);
    expect(store.inboxPosition('all:Amine')).toBe(220);
    expect(store.inboxPosition('unread:Amine')).toBe(140);
    expect(store.inboxPosition('requests')).toBe(0);
    store.setAccount(null);
    expect(store.inboxSearchText()).toBe('');
    expect(store.inboxPosition('all:Amine')).toBe(0);
  });

  it('cancels old inbox filters and keeps recent chats from the unfiltered page', async () => {
    await connected();
    expect(store.recentInbox()).toEqual([row]);
    store.setInboxFilter({ query: 'First' });
    TestBed.tick();
    const first = http.expectOne(
      (req) => req.url === conversation && req.params.get('query') === 'First',
    );
    store.setInboxFilter({ query: 'Peer', unreadOnly: true });
    TestBed.tick();
    const second = http.expectOne(
      (req) => req.url === conversation && req.params.get('query') === 'Peer',
    );
    expect(first.cancelled).toBe(true);
    expect(second.request.params.get('unreadOnly')).toBe('true');
    second.flush({
      items: [],
      nextBeforeActivityAt: null,
      nextBeforeConversationId: null,
    });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(store.inbox()).toEqual([]);
    expect(store.recentInbox()).toEqual([row]);
  });

  it('immediately hides a blocked request and disables the open conversation', async () => {
    await connected();
    store.refresh();
    TestBed.tick();
    http.expectOne(conversation).flush({ items: [row] });
    TestBed.tick();
    http.expectOne(requests).flush({
      items: [
        {
          conversationId: 'room',
          requesterId: 'peer',
          expiresAt: '2026-12-22T20:01:00Z',
          initialMessage: message(2, 'existing', 'peer'),
        },
      ],
    });
    TestBed.tick();
    http.expectOne(url).flush({ messages: [message(2, 'existing', 'peer')] });
    await settleResources();
    expect(store.requests()).toHaveLength(1);
    expect(store.messages()).toHaveLength(1);

    store.applyBlock('room');
    expect(store.requests()).toEqual([]);
    expect(store.messages()).toEqual([]);
    expect(store.activeStatus()).toBe('RESTRICTED');
    expect(store.inboxPreviews().get('room')).toEqual({ kind: 'restricted' });
    const rejected = vi.fn();
    store.send('Not sent', rejected);
    expect(rejected).toHaveBeenCalledExactlyOnceWith(false);

    await settleResources();
    TestBed.tick();
    http.expectOne(conversation).flush({ items: [] });
    TestBed.tick();
    http.expectOne(requests).flush({ items: [] });
    TestBed.tick();
    http.expectOne(url).flush(null, { status: 403, statusText: 'Forbidden' });
  });

  it('retains readable history, voice bytes and the remaining draft after a send refusal', async () => {
    await connected();
    const participant = row.participant;
    if (!participant) throw new Error('Missing fixture participant');
    store.adoptDetails('me', {
      conversationId: 'room',
      participant,
      status: 'ACTIVE',
      canSend: true,
      lastReadSequence: 0,
    });
    const recording = new Blob(['recording'], { type: 'audio/webm' });
    const preview = { recording, durationMs: 1200, waveform: [1, 2] };
    store.setDraft('Another unsent draft');
    expect(store.enqueueVoice(preview, false)).toBe(true);
    TestBed.tick();
    const post = http.expectOne(url + '/voice');
    store.setVoiceDraft(preview);
    post.flush(null, { status: 403, statusText: 'Forbidden' });
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    lists();
    TestBed.tick();
    http.expectOne({ method: 'GET', url }).flush({
      messages: [message(2, 'existing', 'peer')],
    });
    await settleResources();
    expect(store.messages().map((item) => item.delivery)).toEqual(['sent', 'failed']);
    expect(store.messages()[1]?.recording).toBe(recording);
    expect(store.voiceDraft()).toBe(preview);
    expect(store.draft()).toBe('Another unsent draft');
    expect(store.activeStatus()).toBe('ACTIVE');
    expect(store.activeDetails()?.canSend).toBe(false);
    expect(store.sendPermissionsChanged()).toBe(1);

    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    store.refresh();
    TestBed.tick();
    lists();
    TestBed.tick();
    http.expectOne({ method: 'GET', url }).flush(null, { status: 403, statusText: 'Forbidden' });
    await settleResources();
    expect(store.messages()).toEqual([]);
    expect(store.draft()).toBe('');
    expect(store.voiceDraft()).toBeNull();
    expect(store.activeStatus()).toBe('RESTRICTED');
  });

  it('announces new arrivals only on a live revision, not on reconciliation', async () => {
    await connected();
    store.refresh();
    TestBed.tick();
    lists();
    TestBed.tick();
    http.expectOne(url).flush({ messages: [message(3, 'recovered', 'peer')] });
    await settleResources();
    expect(store.incomingAnnouncement()).toEqual({ count: 0, revision: 0 });

    store.onSync({ announceIncoming: true });
    await settleResources();
    lists();
    TestBed.tick();
    http.expectOne(url).flush({
      messages: [
        message(4, 'sent-by-me'),
        message(5, 'live-one', 'peer'),
        message(6, 'live-two', 'peer'),
      ],
    });
    await settleResources();
    expect(store.incomingAnnouncement()).toEqual({ count: 2, revision: 1 });
  });

  it('skips hidden request data during ordinary live sync, but preserves an overlapping full refresh', async () => {
    await connected();
    store.onSync({ announceIncoming: true, includeRequests: false });
    await settleResources();
    TestBed.tick();
    const inbox = http.expectOne(conversation);
    TestBed.tick();
    const history = http.expectOne(url);
    TestBed.tick();
    http.expectNone(requests);
    store.onSync();
    await settleResources();
    inbox.flush({ items: [row] });
    history.flush({ messages: [message(2, 'existing', 'peer'), message(3, 'live', 'peer')] });
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    lists();
    TestBed.tick();
    http.expectOne(url).flush({ messages: [message(3, 'live', 'peer')] });
    await settleResources();
    expect(store.incomingAnnouncement()).toEqual({ count: 1, revision: 1 });
  });

  it('refreshes only the inbox for another chat without dropping a queued active refresh', async () => {
    await connected();
    store.onSync({ announceIncoming: true, includeRequests: false, includeHistory: false });
    await settleResources();
    TestBed.tick();
    const inbox = http.expectOne(conversation);
    TestBed.tick();
    http.expectNone(url);
    TestBed.tick();
    http.expectNone(requests);

    store.onSync({ announceIncoming: true, includeRequests: false });
    store.onSync({ announceIncoming: true, includeRequests: false, includeHistory: false });
    await settleResources();
    inbox.flush({ items: [row] });
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    TestBed.tick();
    http.expectOne(conversation).flush({ items: [row] });
    TestBed.tick();
    http.expectNone(requests);
    TestBed.tick();
    http.expectOne(url).flush({ messages: [message(3, 'live', 'peer')] });
    await settleResources();
    expect(store.incomingAnnouncement()).toEqual({ count: 1, revision: 1 });
  });

  it('batches ordinary live inbox hints without reading history or requests', async () => {
    await connected();
    store.scheduleLiveInboxSync();
    store.scheduleLiveInboxSync();
    await settleResources();
    http.expectNone(conversation);
    await new Promise<void>((resolve) => setTimeout(resolve, 270));
    await settleResources();
    http.expectOne(conversation).flush({ items: [row] });
    http.expectNone(url);
    http.expectNone(requests);
  });

  it('refreshes the inbox once on return when the thread is newer than its preview', async () => {
    await connected([{ ...row, lastMessagePreview: 'Earlier' }]);
    const latest = { ...message(3, 'latest', 'peer'), text: 'New message',
      createdAt: '2026-12-15T20:03:00Z' };
    expect(store.applyLiveUpdates('me', 'room', { messages: [latest], hasMore: false })).toBe(true);
    store.open(null);
    await new Promise<void>((resolve) => setTimeout(resolve, 270));
    await settleResources();
    inbox([{ ...row, lastMessagePreview: 'New message', lastActivityAt: latest.createdAt, unreadCount: 0 }]);
    await settleResources();
    expect(store.inbox()[0]).toMatchObject({ lastMessagePreview: 'New message', unreadCount: 0 });
    http.expectNone(url);
    http.expectNone(requests);
  });

  it('does not refresh the inbox on return when its projection is already current', async () => {
    await connected();
    store.open(null);
    await new Promise<void>((resolve) => setTimeout(resolve, 270));
    await settleResources();
    http.expectNone(conversation);
  });

  it('applies a complete watched append without an HTTP history read, deduplicating overlap', async () => {
    await connected();
    const peer = message(3, 'live-peer', 'peer');
    expect(store.applyLiveUpdates('me', 'room', { messages: [peer], hasMore: false })).toBe(true);
    expect(store.messages().map((entry) => entry.sequence)).toEqual([2, 3]);
    expect(store.incomingAnnouncement().count).toBe(1);
    expect(store.applyLiveUpdates('me', 'room', { messages: [peer], hasMore: false })).toBe(true);
    expect(store.messages()).toHaveLength(2);
    expect(store.incomingAnnouncement().revision).toBe(1);
    TestBed.tick();
    http.expectNone(url);
    TestBed.tick();
    http.expectNone(url + '/after?afterSequence=2');
  });

  it('rejects stale account, wrong conversation, malformed order and incomplete live windows', async () => {
    await connected();
    const peer = message(3, 'peer', 'peer');
    expect(store.applyLiveUpdates('other', 'room', { messages: [peer], hasMore: false })).toBe(false);
    expect(store.applyLiveUpdates('me', 'other', { messages: [peer], hasMore: false })).toBe(false);
    expect(store.applyLiveUpdates('me', 'room', { messages: [peer], hasMore: true })).toBe(false);
    expect(store.applyLiveUpdates('me', 'room', {
      messages: [message(4, 'later'), peer], hasMore: false,
    })).toBe(false);
    expect(store.messages().map((entry) => entry.sequence)).toEqual([2]);
  });

  it('does not overwrite a newer acknowledgement with an overlapping watched window', async () => {
    await connected();
    store.setWatchReady('me', 'room', true);
    store.setDraft('Text');
    store.send();
    const post = commands.expectOne('SEND');
    const saved = message(4, (post.command.send as DraftPayload).clientMessageId);
    post.flush({ conversationId: 'room', status: 'ACTIVE', message: saved,
      inboxUpdate: { lastActivityAt: saved.createdAt, unreadCount: 0 } });
    await settleResources();
    await settleResources();
    TestBed.tick();
    http.expectNone(conversation);
    TestBed.tick();
    http.expectNone(url);
    const peer = message(3, 'peer', 'peer');
    expect(store.applyLiveUpdates('me', 'room', {
      messages: [peer, { ...saved, text: 'Stale snapshot' }], hasMore: false,
    })).toBe(true);
    expect(store.messages().map((entry) => entry.sequence)).toEqual([2, 3, 4]);
    expect(store.messages().at(-1)?.text).toBe(saved.text);
  });

  it('cancels an in-flight history page immediately when switching conversations', async () => {
    await connected();
    store.loadOlder();
    TestBed.tick();
    const old = http.expectOne(url + '?beforeSequence=2');
    store.open('another');
    TestBed.tick();
    expect(old.cancelled).toBe(true);
    TestBed.tick();
    http.expectOne(conversation + '/another/messages').flush({ messages: [] });
    await settleResources();
    expect(store.messages()).toEqual([]);
  });

  it('coalesces repeated hints for the same chat into a single incremental history request', async () => {
    await connected();
    store.onSync({ announceIncoming: true, includeRequests: false, deltaConversationId: 'room' });
    store.onSync({ announceIncoming: true, includeRequests: false, deltaConversationId: 'room' });
    await settleResources();
    TestBed.tick();
    http.expectOne(conversation).flush({ items: [row] });
    TestBed.tick();
    http.expectNone(requests);
    TestBed.tick();
    http.expectNone(url);
    TestBed.tick();
    http.expectOne(url + '/after?afterSequence=2').flush({
      messages: [message(3, 'scoped', 'peer')], hasMore: false,
    });
    await settleResources();
    expect(store.messages().some((entry) => entry.sequence === 3)).toBe(true);
  });

  it('uses a fresh send acknowledgement to request only history after the server cursor', async () => {
    await connected();
    store.setDraft('Text');
    store.send();
    const post = commands.expectOne('SEND');
    const saved = message(4, (post.command.send as DraftPayload).clientMessageId);
    post.flush({ conversationId: 'room', status: 'ACTIVE', message: saved,
      inboxUpdate: { lastActivityAt: saved.createdAt, unreadCount: 0 } });
    await settleResources();
    await settleResources();
    TestBed.tick();
    http.expectOne(conversation).flush({ items: [row] });
    TestBed.tick();
    http.expectNone(requests);
    TestBed.tick();
    http.expectNone(url);
    TestBed.tick();
    http.expectOne(url + '/after?afterSequence=2').flush({
      messages: [message(3, 'peer-message', 'peer'), saved], hasMore: false,
    });
    await settleResources();
    expect(store.messages().map((entry) => entry.sequence)).toEqual([2, 3, 4]);
  });

  it('uses the server cursor, not a newer optimistic acknowledgement', async () => {
    await connected();
    const scheduled = vi.spyOn(store, 'onSync').mockImplementation(() => undefined);
    store.setDraft('Text');
    const sending = vi.fn();
    store.send(undefined, sending);
    const post = commands.expectOne('SEND');
    const saved = message(4, (post.command.send as DraftPayload).clientMessageId);
    post.flush({ conversationId: 'room', status: 'ACTIVE', message: saved });
    expect(sending).toHaveBeenCalledExactlyOnceWith(true);
    expect(store.messages().at(-1)?.sequence).toBe(4);
    scheduled.mockRestore();

    store.onSync({ announceIncoming: true, includeRequests: false, deltaConversationId: 'room' });
    await settleResources();
    inbox();
    TestBed.tick();
    http.expectOne(url + '/after?afterSequence=2').flush({
      messages: [message(3, 'older-peer', 'peer'), saved], hasMore: false,
    });
    await settleResources();
    expect(store.messages().map((row) => row.sequence)).toEqual([2, 3, 4]);
    expect(store.incomingAnnouncement().count).toBe(1);
  });

  it('falls back on an overflowing delta without retaining a gap behind a newer acknowledgement', async () => {
    await connected();
    const scheduled = vi.spyOn(store, 'onSync').mockImplementation(() => undefined);
    store.setDraft('Text');
    const sending = vi.fn();
    store.send(undefined, sending);
    const post = commands.expectOne('SEND');
    const saved = message(40, (post.command.send as DraftPayload).clientMessageId);
    post.flush({ conversationId: 'room', status: 'ACTIVE', message: saved });
    expect(sending).toHaveBeenCalledExactlyOnceWith(true);
    scheduled.mockRestore();

    store.onSync({ announceIncoming: true, includeRequests: false, deltaConversationId: 'room' });
    await settleResources();
    inbox();
    TestBed.tick();
    http.expectOne(url + '/after?afterSequence=2').flush({
      messages: [message(99, 'overflow', 'peer')], hasMore: true,
    });
    await settleResources();
    TestBed.tick();
    http.expectOne(url).flush({ messages: [message(39, 'latest', 'peer'), saved], nextBeforeSequence: 39 });
    await settleResources();
    expect(store.messages().map((row) => row.sequence)).toEqual([39, 40]);
    store.onSync({ announceIncoming: true, includeRequests: false, deltaConversationId: 'room' });
    await settleResources();
    inbox();
    TestBed.tick();
    http.expectOne(url + '/after?afterSequence=40').flush({ messages: [], hasMore: false });
  });

  it('refreshes request data alone when the user returns to the inbox', async () => {
    await connected();
    store.reloadRequests();
    TestBed.tick();
    http.expectNone(conversation);
    TestBed.tick();
    http.expectNone(url);
    TestBed.tick();
    http.expectOne(requests).flush({ items: [] });
    await TestBed.inject(ApplicationRef).whenStable();
  });

  it('retries a transient history failure without requiring another event and catches up silently', async () => {
    await connected();
    store.setDraft('Keep composing');
    vi.useFakeTimers();
    try {
      store.onSync({ announceIncoming: true, includeRequests: false });
      await settleResources();
      TestBed.tick();
      http.expectOne(conversation).flush({ items: [row] });
      TestBed.tick();
      http.expectOne(url).flush(null, { status: 503, statusText: 'Unavailable' });
      expect(store.messages().map((entry) => entry.sequence)).toEqual([2]);
      expect(store.historyError()).toBeNull();

      // An independent revision that arrives during retry must still be applied.
      store.onSync({ announceIncoming: true, includeRequests: false });
      await settleResources();
      TestBed.tick();
      http.expectNone(url);
      await vi.advanceTimersByTimeAsync(400);
      TestBed.tick();
      http.expectOne(url).flush({
        messages: [message(2, 'existing', 'peer'), message(3, 'recovered', 'peer')],
      });
      await vi.advanceTimersByTimeAsync(0);
      TestBed.tick();
      http.expectOne(conversation).flush({ items: [row] });
      TestBed.tick();
      http.expectOne(url).flush({
        messages: [
          message(2, 'existing', 'peer'),
          message(3, 'recovered', 'peer'),
          message(4, 'later', 'peer'),
        ],
      });
      await vi.advanceTimersByTimeAsync(0);

      expect(store.messages().map((entry) => entry.sequence)).toEqual([2, 3, 4]);
      expect(store.incomingAnnouncement()).toEqual({ count: 1, revision: 1 });
      expect(store.historyError()).toBeNull();
      expect(store.draft()).toBe('Keep composing');
    } finally {
      vi.useRealTimers();
    }
  });

  it('cancels a delayed history read across a thread switch and does not retry access denials', async () => {
    await connected();
    vi.useFakeTimers();
    try {
      store.onSync({ announceIncoming: true, includeRequests: false });
      await settleResources();
      TestBed.tick();
      http.expectOne(conversation).flush({ items: [row] });
      TestBed.tick();
      http.expectOne(url).flush(null, { status: 503, statusText: 'Unavailable' });
      store.open('another');
    TestBed.tick();
      const otherUrl = conversation + '/another/messages';
      TestBed.tick();
      http.expectOne(otherUrl).flush({ messages: [] });
      await settleResources();
      await vi.advanceTimersByTimeAsync(400);
      TestBed.tick();
      http.expectNone(url);
      store.onSync({ announceIncoming: true, includeRequests: false });
      await settleResources();
      TestBed.tick();
      http.expectOne(conversation).flush({ items: [row] });
      TestBed.tick();
      http.expectOne(otherUrl).flush(null, { status: 403, statusText: 'Forbidden' });
      await vi.advanceTimersByTimeAsync(5000);
      TestBed.tick();
      http.expectNone(otherUrl);
      expect(store.activeStatus()).toBe('RESTRICTED');
    } finally {
      vi.useRealTimers();
    }
  });

  it('coalesces sync while older history loads and preserves the older cursor', async () => {
    await connected();
    store.loadOlder();
    TestBed.tick();
    const olderRequest = http.expectOne(
      (req) => req.url === url && req.params.get('beforeSequence') === '2',
    );
    store.onSync();
    store.onSync();
    await settleResources();
    lists();
    TestBed.tick();
    http.expectNone(url);
    olderRequest.flush({
      messages: [message(1, 'older', 'peer')],
      nextBeforeSequence: 1,
    });
    await settleResources();
    TestBed.tick();
    http.expectOne(url).flush({
      messages: [message(2, 'existing', 'peer'), message(3, 'newest', 'peer')],
      nextBeforeSequence: 2,
    });
    await settleResources();
    expect(store.messages().map((item) => item.sequence)).toEqual([1, 2, 3]);
    store.loadOlder();
    TestBed.tick();
    http
      .expectOne((req) => req.url === url && req.params.get('beforeSequence') === '1')
      .flush({ messages: [] });
    await settleResources();
  });

  it('runs a queued sync after the initial response and drops dirty state on navigation', async () => {
    await connected();
    store.open(null);
    await settleResources();
    store.open('room');
    TestBed.tick();
    const initial = http.expectOne(url);
    store.refresh();
    TestBed.tick();
    lists();
    await settleResources();
    initial.flush({ messages: [message(2, 'existing', 'peer')] });
    await settleResources();
    TestBed.tick();
    const queued = http.expectOne(url);
    store.open(null);
    await settleResources();
    expect(queued.cancelled).toBe(true);
    await settleResources();
    expect(store.messages()).toEqual([]);
    TestBed.tick();
    http.expectNone(url);
  });

  it('does not expose local or server text after history access is denied during an inbox refresh', async () => {
    await connected();
    store.setDraft('Private draft');
    store.refresh();
    TestBed.tick();
    http.expectOne(url).flush(null, { status: 404, statusText: 'Not Found' });
    await settleResources();
    lists([{ ...row, lastMessagePreview: 'Stale server text' }]);
    await settleResources();
    expect(store.inboxPreviews().get('room')).toEqual({ kind: 'restricted' });
    expect(store.activeStatus()).toBe('RESTRICTED');
    expect(store.messages()).toEqual([]);
  });

  it('does not display preview text supplied with a restricted row', async () => {
    store.setAccount('me');
    lists([
      { ...row, status: 'RESTRICTED', lastMessagePreview: 'Private' },
      {
        ...row,
        conversationId: 'pending',
        status: 'PENDING',
        lastMessagePreview: 'Private',
      },
    ]);
    await settleResources();
    expect(store.inboxPreviews().get('room')).toEqual({ kind: 'restricted' });
    expect(store.inboxPreviews().get('pending')).toEqual({
      kind: 'pending',
      source: 'request',
    });
  });

  it('preserves immutable retry payload and accepts server order for concurrent sends', async () => {
    await connected();
    store.setDraft('First');
    const first = vi.fn();
    store.send(undefined, first);
    const firstPost = commands.expectOne('SEND');
    const firstPayload = firstPost.command.send as DraftPayload;
    store.setDraft('Second');
    const second = vi.fn();
    store.send(undefined, second);
    const secondPost = commands.expectOne('SEND');
    const secondPayload = secondPost.command.send as DraftPayload;
    expect(firstPayload.clientMessageId).not.toBe(secondPayload.clientMessageId);
    expect(store.messages().filter((m) => m.delivery === 'pending')).toHaveLength(2);
    firstPost.flush('private error', {
      status: 429,
      statusText: 'Too Many Requests',
    });
    expect(first).toHaveBeenCalledExactlyOnceWith(false);
    store.setDraft('Unsaved words');
    const retry = vi.fn();
    store.retry(firstPayload.clientMessageId, retry);
    const retryPost = commands.expectOne('SEND');
    expect(retryPost.command.send).toEqual(firstPayload);
    expect(store.draft()).toBe('Unsaved words');
    secondPost.flush({
      conversationId: 'room',
      status: 'ACTIVE',
      message: message(4, secondPayload.clientMessageId),
    });
    retryPost.flush({
      conversationId: 'room',
      status: 'ACTIVE',
      message: message(3, firstPayload.clientMessageId),
    });
    expect(second).toHaveBeenCalledExactlyOnceWith(true);
    expect(retry).toHaveBeenCalledExactlyOnceWith(true);
    expect(store.messages().map((m) => m.sequence)).toEqual([2, 3, 4]);
    inbox();
    TestBed.tick();
    http.expectNone(requests);
    TestBed.tick();
    http.expectOne(url).flush({ messages: [], nextBeforeSequence: null });
  });

  it('confirms a recovered text send using the original optimistic message ID', async () => {
    await connected();
    store.setDraft('Text');
    const complete = vi.fn();
    store.send(undefined, complete);
    const command = commands.expectOne('SEND');
    const payload = command.command.send as DraftPayload;
    command.flush(null, { status: 503, statusText: 'Unavailable' });
    const recovery = http.expectOne({ method: 'POST', url });
    expect(recovery.request.body).toEqual(payload);
    expect(store.messages().at(-1)?.delivery).toBe('pending');
    expect(complete).not.toHaveBeenCalled();
    recovery.flush({ conversationId: 'room', status: 'ACTIVE', message: message(3, payload.clientMessageId) });
    await Promise.resolve();
    expect(complete).toHaveBeenCalledExactlyOnceWith(true);
    expect(store.messages().filter(row => row.clientMessageId === payload.clientMessageId)).toHaveLength(1);
    expect(store.messages().at(-1)?.delivery).toBe('sent');
    await settleResources();
    inbox();
    TestBed.tick();
    http.expectOne({ method: 'GET', url }).flush({
      messages: [message(2, 'existing', 'peer'), message(3, payload.clientMessageId)],
      nextBeforeSequence: null,
    });
    await settleResources();
  });

  it('retains an uncertain text send when both transports fail and reconciles committed history', async () => {
    await connected();
    store.setDraft('Text');
    const complete = vi.fn();
    store.send(undefined, complete);
    const command = commands.expectOne('SEND');
    const payload = command.command.send as DraftPayload;
    command.flush(null, { status: 503, statusText: 'Unavailable' });
    http.expectOne({ method: 'POST', url }).flush(null, { status: 503, statusText: 'Unavailable' });
    await Promise.resolve();
    expect(complete).toHaveBeenCalledExactlyOnceWith(false);
    expect(store.messages().at(-1)?.delivery).toBe('unknown');
    expect(store.inboxPreviews().get('room')).toEqual({ kind: 'unknown' });
    await settleResources();
    lists();
    TestBed.tick();
    http.expectOne({ method: 'GET', url }).flush({
      messages: [message(2, 'existing', 'peer'), message(3, payload.clientMessageId)],
      nextBeforeSequence: null,
    });
    await settleResources();
    expect(store.messages().filter(row => row.clientMessageId === payload.clientMessageId)).toHaveLength(1);
    expect(store.messages().at(-1)?.delivery).toBe('sent');
  });

  it('keeps a newer history edit when the original send response arrives late', async () => {
    await connected();
    store.setDraft('Text');
    const sending = vi.fn();
    store.send(undefined, sending);
    const post = commands.expectOne('SEND');
    const body = post.command.send as DraftPayload;
    const saved = message(3, body.clientMessageId);
    store.refresh();
    TestBed.tick();
    lists();
    TestBed.tick();
    http.expectOne({ method: 'GET', url }).flush({
      messages: [saved, message(2, 'existing', 'peer')],
      nextBeforeSequence: null,
    });
    await settleResources();
    expect(
      store.messages().filter((item) => item.clientMessageId === body.clientMessageId),
    ).toHaveLength(1);
    expect(store.messages().at(-1)?.delivery).toBe('sent');
    const edited = { ...saved, text: 'Edited on another device', editedAt: '2026-12-15T20:02:00Z' };
    store.refresh();
    TestBed.tick();
    lists();
    TestBed.tick();
    http.expectOne({ method: 'GET', url }).flush({ messages: [edited] });
    await settleResources();
    post.flush({ conversationId: 'room', status: 'ACTIVE', message: saved });
    expect(sending).toHaveBeenCalledExactlyOnceWith(true);
    expect(
      store.messages().filter((item) => item.clientMessageId === body.clientMessageId),
    ).toHaveLength(1);
    expect(store.messages().at(-1)?.text).toBe(edited.text);
    TestBed.tick();
    http.expectNone(conversation);
    TestBed.tick();
    http.expectNone(requests);
    TestBed.tick();
    http.expectNone(url);
  });

  it('cancels account-specific requests and clears drafts and history during account switch', async () => {
    await connected();
    store.setDraft('Private draft');
    store.loadOlder();
    TestBed.tick();
    const page = http.expectOne(`${url}?beforeSequence=2`);
    store.setAccount('different-account');
    expect(store.messages()).toEqual([]);
    await settleResources();
    expect(page.cancelled).toBe(true);
    expect(store.draft()).toBe('');
    expect(store.messages()).toEqual([]);
    expect(store.inbox()).toEqual([]);
    expect(store.activeId()).toBeNull();
    lists();
  });

  it('only acknowledges a pending request when its own thread is reviewed', async () => {
    store.setAccount('me');
    TestBed.tick();
    http.expectOne(conversation).flush({ items: [] });
    TestBed.tick();
    http.expectOne(requests).flush({
      items: [
        {
          conversationId: 'room',
          requesterId: 'peer',
          expiresAt: '2026-12-17T20:01:00Z',
          initialMessage: message(2, 'request', 'peer'),
          seenAt: null,
        },
      ],
    });
    await settleResources();
    store.markRequestSeen('room');
    TestBed.tick();
    http.expectNone('/api/v1/message-requests/room/seen');
    store.open('room');
    TestBed.tick();
    http.expectOne(url).flush({ messages: [message(2, 'request', 'peer')] });
    await settleResources();
    store.markRequestSeen('room');
    store.markRequestSeen('room');
    TestBed.tick();
    const request = http.expectOne('/api/v1/message-requests/room/seen');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toBeNull();
    request.flush(null, { status: 204, statusText: 'No Content' });
    await settleResources();
    expect(store.requests()).toHaveLength(1);
    expect(store.requests()[0]?.seenAt).toBeTruthy();
    store.markRequestSeen('room');
    TestBed.tick();
    http.expectNone('/api/v1/message-requests/room/seen');
  });

  it('reviews a directly hydrated request without injecting it into the paginated list', async () => {
    await connected();
    store.adoptDetails('me', { ...row, status: 'PENDING', canSend: false });
    const direct = {
      conversationId: 'room',
      requesterId: 'peer',
      expiresAt: '2026-12-17T20:01:00Z',
      initialMessage: message(2, 'request', 'peer'),
    };
    store.adoptPendingRequest('other-account', direct);
    expect(store.activeRequest()).toBeNull();
    store.adoptPendingRequest('me', direct);
    expect(store.activeRequest()).toEqual(direct);
    expect(store.requests()).toEqual([]);
    store.markRequestSeen('room');
    TestBed.tick();
    http.expectOne('/api/v1/message-requests/room/seen').flush(null);
    await settleResources();
    expect(store.activeRequest()?.seenAt).toBeTruthy();
    store.adoptDetails('me', { ...row, status: 'ACTIVE', canSend: true });
    expect(store.activeRequest()).toBeNull();
  });

  it('uses the server mute state without clearing unread counts', async () => {
    await connected();
    store.adoptDetails('me', { ...row, canSend: true, mutedUntil: null, mutedIndefinitely: false });
    const saving = vi.fn();
    store.setMute('EIGHT_HOURS', saving);
    TestBed.tick();
    const req = http.expectOne(`${conversation}/room/mute`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ duration: 'EIGHT_HOURS' });
    const until = '2026-12-16T04:01:00Z';
    req.flush({ mutedUntil: until, mutedIndefinitely: false });
    await Promise.resolve();
    expect(saving).toHaveBeenCalledExactlyOnceWith(true);
    expect(store.activeDetails()?.mutedUntil).toBe(until);
    expect(store.inbox()[0]).toMatchObject({ mutedUntil: until, unreadCount: 1 });
    expect(store.inbox()[0]?.unreadCount).toBe(1);
    commands.expectNone('READ');
  });

  it('never applies an earlier thread’s mute response to the current thread', async () => {
    await connected();
    store.adoptDetails('me', { ...row, canSend: true, mutedUntil: null, mutedIndefinitely: false });
    const saving = vi.fn();
    store.setMute('INDEFINITE', saving);
    TestBed.tick();
    const pending = http.expectOne(`${conversation}/room/mute`);
    store.open('another');
    TestBed.tick();
    http.expectOne(`${conversation}/another/messages`).flush({ messages: [] });
    await settleResources();
    pending.flush({ mutedUntil: null, mutedIndefinitely: true });
    await Promise.resolve();
    expect(saving).toHaveBeenCalledExactlyOnceWith(false);
    expect(store.activeDetails()).toBeNull();
  });

  it('announces new received messages without replaying initial or paged history', async () => {
    await connected();
    expect(store.incomingAnnouncement().revision).toBe(0);
    store.loadOlder();
    TestBed.tick();
    http.expectOne(`${url}?beforeSequence=2`).flush({ messages: [message(1, 'old', 'peer')] });
    await settleResources();
    expect(store.incomingAnnouncement().revision).toBe(0);
    store.onSync({ announceIncoming: true });
    await settleResources();
    lists();
    TestBed.tick();
    http.expectOne(url).flush({
      messages: [message(2, 'existing', 'peer'), message(3, 'mine'), message(4, 'new', 'peer')],
    });
    await settleResources();
    expect(store.incomingAnnouncement()).toEqual({ revision: 1, count: 1 });
  });

  it('revokes an existing send allowance only for the matching account and conversation', async () => {
    await connected();
    store.adoptDetails('me', { ...row, canSend: true });
    store.invalidateSendPermission('different-account', 'room');
    store.invalidateSendPermission('me', 'elsewhere');
    expect(store.activeDetails()?.canSend).toBe(true);
    store.invalidateSendPermission('me', 'room');
    expect(store.activeDetails()?.canSend).toBe(false);
  });

  it('reconciles overlapping reconnect history and marks only loaded peer sequences as read', async () => {
    await connected();
    const peer = message(3, 'live-peer', 'peer');
    expect(store.applyLiveUpdates('me', 'room', { messages: [peer], hasMore: false })).toBe(true);
    store.markRead(99);
    commands.expectNone('READ');

    // A reconnect can overlap committed history and omit a message removed while offline.
    store.onSync({ revalidateHistory: true, includeRequests: false });
    await settleResources();
    inbox([{ ...row, unreadCount: 4 }]);
    TestBed.tick();
    http.expectOne(url).flush({
      messages: [message(6, 'caught-up', 'peer'), message(4, 'own-send'), message(2, 'existing', 'peer')],
    });
    await settleResources();

    expect(store.messages().map((item) => item.sequence)).toEqual([2, 4, 6]);
    expect(store.incomingAnnouncement()).toEqual({ count: 1, revision: 1 });
    expect(store.canReactToMessage(peer.id)).toBe(false);
    store.markRead(3);
    store.markRead(4);
    store.markRead(5);
    commands.expectNone('READ');
    expect(store.inbox()[0]?.unreadCount).toBe(4);

    store.markRead(6);
    const read = commands.expectOne('READ');
    expect(read.command.read).toEqual({ throughSequence: 6 });
    expect(store.inbox()[0]?.unreadCount).toBe(4);
    read.flush({ lastReadSequence: 6, unreadCount: 2 });
    await settleResources();
    expect(store.inbox()[0]?.unreadCount).toBe(2);
    expect(store.recentInbox()[0]?.unreadCount).toBe(2);
    http.expectNone(conversation);
  });

  it('does not resubmit a cursor already confirmed by details', async () => {
    await connected();
    store.adoptDetails('me', { ...row, canSend: true, lastReadSequence: 2 });
    store.markRead(2);
    commands.expectNone('READ');
  });

  it('keeps only the greatest visible cursor while a read acknowledgment is pending', async () => {
    await connected();
    store.refresh();
    TestBed.tick();
    lists();
    TestBed.tick();
    http.expectOne({ method: 'GET', url }).flush({
      messages: [2, 3, 4, 5].map((sequence) => message(sequence, `peer-${sequence}`, 'peer')),
    });
    await settleResources();

    store.markRead(2);
    const request = commands.expectOne('READ');
    expect(request.command.read).toEqual({ throughSequence: 2 });
    store.markRead(5);
    store.markRead(3);
    store.markRead(4);
    commands.expectNone('READ');
    request.flush({ lastReadSequence: 2, unreadCount: 3 });
    await settleResources();

    const latest = commands.expectOne('READ');
    expect(latest.command.read).toEqual({ throughSequence: 5 });
    latest.flush({ lastReadSequence: 5, unreadCount: 0 });
    await settleResources();
    commands.expectNone('READ');
    expect(store.inbox()[0]?.unreadCount).toBe(0);
  });

  it('does not reload when a read revision reaches the inbox before its acknowledgement', async () => {
    await connected();
    store.adoptDetails('me', { ...row, canSend: true, lastReadSequence: 0 });
    store.markRead(2);
    const request = commands.expectOne('READ');
    expect(store.applyLiveInbox('me', 'room', { ...row, unreadCount: 0 }, 2)).toBe(true);
    expect(store.applyLiveRead('me', 'room', 2)).toBe(true);
    request.flush({ lastReadSequence: 2, unreadCount: 0 });
    await settleResources();
    expect(store.activeDetails()?.lastReadSequence).toBe(2);
    expect(store.inbox()[0]?.unreadCount).toBe(0);
    http.expectNone(conversation);
    http.expectNone(url);
  });

  it('uses the authoritative read acknowledgement without a second inbox GET', async () => {
    await connected();
    store.markRead(2);
    commands.expectOne('READ').flush({ lastReadSequence: 2, unreadCount: 0 });
    await settleResources();
    expect(store.inbox()[0]).toMatchObject({ unreadCount: 0 });
    expect(store.recentInbox()[0]).toMatchObject({ unreadCount: 0 });
    TestBed.tick();
    http.expectNone(conversation);
  });

  it('removes a cleared unread-only row without discarding its normal cached preview', async () => {
    await connected();
    store.setInboxFilter({ unreadOnly: true });
    TestBed.tick();
    http
      .expectOne((req) => req.url === conversation && req.params.get('unreadOnly') === 'true')
      .flush({ items: [row] });
    await settleResources();
    store.markRead(2);
    commands.expectOne('READ').flush({ lastReadSequence: 2, unreadCount: 0 });
    await settleResources();
    expect(store.inbox()).toEqual([]);
    expect(store.recentInbox()[0]).toMatchObject({ unreadCount: 0 });
    TestBed.tick();
    http.expectNone((req) => req.url === conversation);
  });

  it('does not overwrite a newer inbox snapshot with an older read acknowledgement', async () => {
    await connected();
    store.markRead(2);
    const read = commands.expectOne('READ');
    store.refresh();
    TestBed.tick();
    const newer = { ...row, unreadCount: 2 };
    lists([newer]);
    TestBed.tick();
    http
      .expectOne(url)
      .flush({ messages: [message(2, 'existing', 'peer'), message(3, 'newest', 'peer')] });
    await settleResources();
    read.flush({ lastReadSequence: 2, unreadCount: 0 });
    await settleResources();
    expect(store.inbox()[0]?.unreadCount).toBe(2);
    TestBed.tick();
    http.expectOne(conversation).flush({ items: [newer] });
    await settleResources();
    expect(store.inbox()[0]?.unreadCount).toBe(2);
  });

  it('revalidates only until the oldest loaded history boundary is reached', async () => {
    store.setAccount('me');
    lists();
    await settleResources();
    store.open('room');
    TestBed.tick();
    const entries = (...sequences: number[]) =>
      sequences.map((sequence) => message(sequence, `peer-${sequence}`, 'peer'));
    TestBed.tick();
    http.expectOne(url).flush({ messages: entries(91, 90), nextBeforeSequence: 90 });
    await settleResources();
    store.loadOlder();
    TestBed.tick();
    http.expectOne(`${url}?beforeSequence=90`).flush({
      messages: entries(70, 60),
      nextBeforeSequence: 60,
    });
    await settleResources();
    store.onSync({ revalidateHistory: true, includeRequests: false });
    await settleResources();
    inbox();
    TestBed.tick();
    http.expectOne(url).flush({ messages: entries(101, 100), nextBeforeSequence: 100 });
    await settleResources();
    TestBed.tick();
    http.expectOne(`${url}?beforeSequence=100`).flush({
      messages: entries(90, 80),
      nextBeforeSequence: 80,
    });
    await settleResources();
    const [seventy, sixty] = entries(70, 60);
    TestBed.tick();
    http.expectOne(`${url}?beforeSequence=80`).flush({
      messages: [seventy, { ...sixty, text: 'Updated' }],
      nextBeforeSequence: 60,
    });
    await settleResources();
    TestBed.tick();
    http.expectNone(`${url}?beforeSequence=60`);
    expect(store.messages().map((item) => item.sequence)).toEqual([60, 70, 80, 90, 100, 101]);
    expect(store.messages()[0]?.text).toBe('Updated');
    expect(store.hasOlder()).toBe(true);
  });

  it('loads older messages using a server cursor and never marks inbox browsing read', async () => {
    await connected();
    commands.expectNone('READ');
    store.loadOlder();
    TestBed.tick();
    http.expectOne(`${url}?beforeSequence=2`).flush({
      messages: [message(1, 'old', 'peer')],
      nextBeforeSequence: null,
    });
    await settleResources();
    expect(store.hasOlder()).toBe(false);
    expect(store.messages().map((m) => m.sequence)).toEqual([1, 2]);
    store.markRead(2);
    const request = commands.expectOne('READ');
    expect(request.command.read).toEqual({ throughSequence: 2 });
    request.flush({ lastReadSequence: 2 });
    await settleResources();
    TestBed.tick();
    http.expectOne(conversation).flush({
      items: [{ ...row, unreadCount: 0 }],
      nextBeforeActivityAt: null,
      nextBeforeConversationId: null,
    });
    await settleResources();
    expect(store.inbox()[0]?.unreadCount).toBe(0);
  });
});
