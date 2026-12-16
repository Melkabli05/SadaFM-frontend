import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ChatSocketService } from './chat-socket.service';
import { ChatCommandTestTransport } from './chat-command.testing';
import { API_BASE_URL } from '../../../core/http/api-base-url.token';
import { ChatsApi, type ChatMessage } from './chats.api';
import { ChatsStore } from './chats.store';

const collection = '/api/v1/conversations';
const requests = '/api/v1/message-requests/page';
const url = `${collection}/thread/messages`;
const serverTimestamp = '2026-12-16T00:45:00.123456Z';

function message(sequence: number, patch: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id: 'm' + sequence,
    conversationId: 'thread',
    sequence,
    senderId: 'me',
    clientMessageId: 'client-' + sequence,
    createdAt: '2026-12-16T00:44:00Z',
    editedAt: null,
    deletedAt: null,
    text: 'Original',
    ...patch,
  };
}

async function settleResources(): Promise<void> {
  await Promise.resolve();
  TestBed.tick();
  await Promise.resolve();
  TestBed.tick();
}

describe('private chat mutations', () => {
  let api: ChatsApi;
  let store: ChatsStore;
  let http: HttpTestingController;
  let commands: ChatCommandTestTransport;

  function finishLists() {
    TestBed.tick();
    http.expectOne({ method: 'GET', url: collection }).flush({ items: [] });
    TestBed.tick();
    http.expectOne({ method: 'GET', url: requests }).flush({ items: [] });
  }

  async function ready(messages: ChatMessage[], nextBeforeSequence?: number) {
    store.setAccount('me');
    finishLists();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    store.open('thread');
    TestBed.tick();
    http.expectOne({ method: 'GET', url }).flush({ messages, nextBeforeSequence });
    await settleResources();
  }

  async function finishReconcile(messages: ChatMessage[], nextBeforeSequence?: number) {
    await settleResources();
    finishLists();
    TestBed.tick();
    http.expectOne({ method: 'GET', url }).flush({ messages, nextBeforeSequence });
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
    api = TestBed.inject(ChatsApi);
    store = TestBed.inject(ChatsStore);
    store.setRequestsVisible(true);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    commands.verify();
    http.verify({ ignoreCancelled: true });
  });

  it('uses REST capabilities and socket edit and personal/shared delete commands', async () => {
    const actions = api.messageActions('thread', 'm1');
    TestBed.tick();
    http.expectOne({ method: 'GET', url: `${url}/m1/actions` }).flush({
      canEdit: true,
      canDeleteForMe: true,
      canDeleteForEveryone: true,
      editedAt: serverTimestamp,
    });
    await expect(actions).resolves.toMatchObject({ canEdit: true });
    const edited = vi.fn();
    api.editMessage('thread', 'm1', 'Revised', serverTimestamp, edited);
    const update = commands.expectOne('EDIT');
    expect(update.command).toEqual({ operation: 'EDIT', conversationId: 'thread', messageId: 'm1', edit: { text: 'Revised', expectedEditedAt: serverTimestamp } });
    update.flush({ editedAt: serverTimestamp });
    expect(edited).toHaveBeenCalledExactlyOnceWith({ ok: true, value: { editedAt: serverTimestamp } });
    for (const scope of ['for-me', 'for-everyone'] as const) {
      const deleted = vi.fn();
      api.deleteMessage('thread', 'm1', scope, deleted);
      commands.expectOne(scope === 'for-me' ? 'DELETE_FOR_ME' : 'DELETE_FOR_EVERYONE').flush(undefined);
      expect(deleted).toHaveBeenCalledExactlyOnceWith({ ok: true, value: undefined });
    }
  });

  it('changes the acknowledged bubble and quote in place after commit, keeping the draft', async () => {
    const initial = message(1);
    const quote = {
      messageId: initial.id,
      available: true,
      senderId: 'me',
      kind: 'TEXT',
      text: 'Original',
    } as const;
    await ready([initial, message(2, { reply: quote })]);
    store.setDraft('Separate draft');
    store.acceptMessageEdit('me', 'thread', initial.id, 'Revised', null, serverTimestamp);
    expect(store.messages().map((entry) => entry.id)).toEqual(['m1', 'm2']);
    expect(store.messages()[0]).toMatchObject({
      text: 'Revised',
      editedAt: serverTimestamp,
      delivery: 'sent',
    });
    expect(store.messages()[1]?.reply?.text).toBe('Revised');
    expect(store.draft()).toBe('Separate draft');
    await finishReconcile([
      { ...initial, text: 'Revised', editedAt: serverTimestamp },
      message(2, { reply: { ...quote, text: 'Revised' } }),
    ]);
  });

  it('removes personal visibility and clears all local quote projections', async () => {
    const initial = message(1, { senderId: 'peer' });
    const quote = {
      messageId: initial.id,
      available: true,
      senderId: 'peer',
      kind: 'TEXT',
      text: 'Original',
    } as const;
    await ready([initial, message(2, { reply: quote })]);
    store.selectReply(store.messages()[0]!);
    store.acceptMessageDeletion('me', 'thread', initial.id, 'for-me');
    expect(store.messages().map((entry) => entry.id)).toEqual(['m2']);
    expect(store.messages()[0]?.reply).toEqual({ messageId: initial.id, available: false });
    expect(store.replyDraft()).toBeNull();
    await finishReconcile([message(2, { reply: { messageId: initial.id, available: false } })]);
  });

  it('redacts a shared deletion without making up a server date, then reads the tombstone', async () => {
    await ready([message(1)]);
    store.acceptMessageDeletion('me', 'thread', 'm1', 'for-everyone');
    expect(store.messages()[0]).toMatchObject({
      id: 'm1',
      text: null,
      deletedAt: null,
      locallyDeleted: true,
    });
    await finishReconcile([message(1, { text: null, deletedAt: serverTimestamp })]);
    expect(store.messages()[0]).toMatchObject({ id: 'm1', text: null, deletedAt: serverTimestamp });
    expect(store.messages()[0]?.locallyDeleted).toBeUndefined();
  });

  it('revalidates already loaded older windows on mutation but not on an ordinary incoming revision', async () => {
    await ready([message(4), message(5)], 4);
    store.loadOlder();
    TestBed.tick();
    http
      .expectOne((req) => req.url === url && req.params.get('beforeSequence') === '4')
      .flush({ messages: [message(2), message(3)], nextBeforeSequence: 2 });
    await settleResources();
    store.onSync({ announceIncoming: true });
    await finishReconcile([message(5), message(6)], 5);
    expect(store.messages().map((entry) => entry.id)).toEqual(['m2', 'm3', 'm4', 'm5', 'm6']);

    store.onSync({ revalidateHistory: true });
    await finishReconcile([message(6)], 6);
    TestBed.tick();
    http
      .expectOne((req) => req.url === url && req.params.get('beforeSequence') === '6')
      .flush({
        messages: [message(3, { text: 'Edited remotely', editedAt: serverTimestamp }), message(5)],
        nextBeforeSequence: 3,
      });
    await settleResources();
    TestBed.tick();
    http
      .expectOne((req) => req.url === url && req.params.get('beforeSequence') === '3')
      .flush({ messages: [message(1)], nextBeforeSequence: null });
    await settleResources();
    await settleResources();
    expect(store.messages().map((entry) => entry.id)).toEqual(['m1', 'm3', 'm5', 'm6']);
    expect(store.messages()[1]?.text).toBe('Edited remotely');
  });
});
