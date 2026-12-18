import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { UsersApi } from '../../../core/auth/users-api';
import { IdentityStore } from '../../../core/auth/identity';
import { SocialRelationshipStore } from '../../../core/auth/social-relationship.store';
import { AppStore } from '../../../core/store/app.store';
import { KlipyGifSearch } from '../../../shared/data-access/klipy-gifs';
import { DmFacade } from '../../dm/dm.facade';
import type { DmConversation, DmMessage } from '../../dm/models/dm.models';
import { RoomsApi } from '../../rooms/data-access/rooms-api';
import { ChatsPage } from './chats.page';

const conversation = {
  id: 'thread',
  peerId: 'peer',
  state: 'ACTIVE',
  incomingRequest: false,
  archived: false,
  muted: false,
  unreadCount: 1,
  lastMessageAt: '2026-01-01T00:00:00Z',
} satisfies DmConversation;
const original = {
  id: 'message',
  clientMsgId: 'client',
  conversationId: 'thread',
  senderId: 'peer',
  kind: 'TEXT',
  body: 'Hello from the existing chats design',
  hasVoiceNote: false,
  deleted: false,
  reactions: [],
  createdAt: '2026-01-01T00:00:00Z',
} satisfies DmMessage;

function setup(thread: DmConversation | null = conversation) {
  const dm = {
    activeConversation: signal<DmConversation | null>(thread),
    activeConversationId: signal('thread'),
    currentUserId: signal('me'),
    conversations: signal<readonly DmConversation[]>(thread ? [thread] : []),
    messages: signal<readonly DmMessage[]>([original]),
    inboxLoading: signal(false),
    inboxError: signal(undefined),
    inboxHasMore: signal(false),
    loadingMoreInbox: signal(false),
    threadSummaryError: signal(undefined),
    threadSummaryLoading: signal(false),
    messagesError: signal(undefined),
    messagesLoading: signal(false),
    hasOlder: signal(false),
    hasNewer: signal(false),
    isDetachedWindow: signal(false),
    detachedUnreadCount: signal(0),
    highlightedMessageId: signal(null),
    peerTyping: signal(false),
    peerLastReadId: signal<string | null>(null),
    handlingRequest: signal(false),
    pendingReactionIds: signal(new Set()),
    canReactInActiveThread: signal(thread?.state === 'ACTIVE'),
    canEdit: () => false,
    mutationError: signal(undefined),
    operationError: signal(undefined),
    editingMessage: signal(null),
    replyingTo: signal<DmMessage | null>(null),
    sending: signal(false),
    savingEdit: signal(false),
    uploadingVoice: signal(false),
    voiceNoteLocked: signal(true),
    recordingState: signal('idle'),
    recordingError: signal(null),
    pendingVoiceNote: signal(null),
    isAllowedKlipyUrl: () => true,
    showInbox: vi.fn(),
    selectTab: vi.fn(),
    enterThread: vi.fn(),
    markLatestRead: vi.fn(),
    resolveThreadSummary: vi.fn(),
    jumpToMessage: vi.fn(async () => ({ ok: true })),
    jumpToLatest: vi.fn(),
    markRead: vi.fn(),
    notifyTyping: vi.fn(),
    startVoiceRecording: vi.fn(),
    sendCorrection: vi.fn(async () => ({ ok: true })),
    toggleReaction: vi.fn(async () => ({ ok: true })),
    sendText: vi.fn(async () => ({ ok: true })),
    acceptRequest: vi.fn(async () => ({ ok: true })),
  };
  const paramMap = convertToParamMap({ conversationId: 'thread' });
  const queryParamMap = convertToParamMap({});
  const users = {
    getBatch: vi.fn(() => of([{ id: 'peer', displayName: 'Sam' }])),
    connectionsResource: () => ({
      status: () => 'idle',
      hasValue: () => false,
      isLoading: () => false,
      error: () => undefined,
    }),
    searchResource: () => ({
      hasValue: () => false,
      isLoading: () => false,
      error: () => undefined,
    }),
  };
  const fixture = TestBed.configureTestingModule({
    imports: [ChatsPage],
    providers: [
      provideRouter([]),
      { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      {
        provide: ActivatedRoute,
        useValue: {
          paramMap: of(paramMap),
          queryParamMap: of(queryParamMap),
          snapshot: { paramMap, queryParamMap },
        },
      },
      { provide: DmFacade, useValue: dm },
      { provide: UsersApi, useValue: users },
      { provide: IdentityStore, useValue: { userId: () => 'me', isAuthenticated: () => true } },
      { provide: SocialRelationshipStore, useValue: { isBlocked: () => false } },
      { provide: AppStore, useValue: { activeRoomId: () => null } },
      { provide: RoomsApi, useValue: {} },
    ],
  })
    .overrideComponent(ChatsPage, {
      set: {
        providers: [
          {
            provide: KlipyGifSearch,
            useValue: { results: () => [], loading: () => false, error: () => false },
          },
        ],
      },
    })
    .createComponent(ChatsPage);
  return { fixture, dm, users, host: fixture.nativeElement as HTMLElement };
}

describe('existing Chats components on the F-09 route', () => {
  it('reuses the message composer and sends through the facade', async () => {
    const { fixture, dm, host } = setup();
    await fixture.whenStable();
    expect(dm.enterThread).toHaveBeenCalledWith('thread');
    expect(dm.resolveThreadSummary).not.toHaveBeenCalled();
    expect(host.textContent).toContain(original.body);
    const composer = host.querySelector('app-message-composer')!;
    const input = composer.querySelector('textarea')!;
    input.value = 'A real composer message';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
    composer
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    expect(dm.sendText).toHaveBeenCalledOnce();
    expect(dm.sendText).toHaveBeenCalledWith('A real composer message');
  });

  it('keeps each action beside its bubble and groups same-minute messages', async () => {
    const { fixture, dm, host } = setup();
    dm.messages.set([
      { ...original, id: 'one', clientMsgId: 'a', senderId: 'me' },
      {
        ...original,
        id: 'two',
        clientMsgId: 'b',
        senderId: 'me',
        createdAt: '2026-01-01T00:00:30Z',
      },
      {
        ...original,
        id: 'three',
        clientMsgId: 'c',
        senderId: 'me',
        createdAt: '2026-01-01T00:01:00Z',
      },
    ]);
    await fixture.whenStable();
    const rows = [...host.querySelectorAll('.message')];
    expect(rows[0]?.classList.contains('connects-after')).toBe(true);
    expect(rows[1]?.classList.contains('connects-before')).toBe(true);
    expect(rows[2]?.classList.contains('connects-before')).toBe(false);
    expect(rows[0]?.querySelector('time.sr-only')).not.toBeNull();
    expect(rows[1]?.querySelector('time:not(.sr-only)')).not.toBeNull();
    expect(
      rows.every(
        (row) => !!row.querySelector('.message-main button[aria-label="Message actions"]'),
      ),
    ).toBe(true);
  });

  it('keeps correction in message tools and delegates recording to the DM facade', async () => {
    const { fixture, dm, host } = setup();
    dm.voiceNoteLocked.set(false);
    vi.stubGlobal(
      'MediaRecorder',
      class {
        static isTypeSupported() {
          return true;
        }
      },
    );
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn() } });
    try {
      await fixture.whenStable();
      host.querySelector<HTMLButtonElement>('button[aria-label="Record voice note"]')!.click();
      expect(dm.startVoiceRecording).toHaveBeenCalledOnce();
      expect(host.querySelector('app-voice-recorder')).toBeNull();

      host.querySelector<HTMLButtonElement>('button[aria-label="Message tools"]')!.click();
      await fixture.whenStable();
      const correction = [...document.querySelectorAll<HTMLButtonElement>('[role=menuitem]')].find(
        (button) => button.textContent.includes('Correction'),
      );
      correction!.click();
      await fixture.whenStable();
      expect(host.querySelector('.correction-draft input')).not.toBeNull();
      host.querySelector<HTMLButtonElement>('button[aria-label="Use plain text"]')!.click();
      await fixture.whenStable();
      expect(host.querySelector('.correction-draft')).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('offers Correct on a received text and sends a linked suggestion without changing the draft', async () => {
    const { fixture, dm, host } = setup();
    await fixture.whenStable();
    const draft = host.querySelector('app-message-composer textarea') as HTMLTextAreaElement;
    draft.value = 'My unsent reply';
    draft.dispatchEvent(new Event('input', { bubbles: true }));
    host.querySelector<HTMLButtonElement>('[aria-label="Message actions"]')!.click();
    await fixture.whenStable();
    const correct = [...document.querySelectorAll<HTMLButtonElement>('[role=menuitem]')].find(
      (button) => button.textContent.trim().endsWith('Correct'),
    )!;
    correct.click();
    await fixture.whenStable();
    const dialog = document.querySelector('[role=dialog]')!;
    expect(dialog.querySelector('blockquote')?.textContent?.trim()).toBe(original.body);
    const input = dialog.querySelector('textarea')!;
    expect(input.value).toBe(original.body);
    expect(dialog.querySelector<HTMLButtonElement>('button[type=submit]')!.disabled).toBe(true);
    input.value = 'A suggested correction';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
    dialog.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await fixture.whenStable();
    expect(dm.sendCorrection).toHaveBeenCalledExactlyOnceWith(
      original.body,
      'A suggested correction',
      original.id,
    );
    expect(draft.value).toBe('My unsent reply');
  });

  it('uses one emoji grid instead of a nested reaction menu', async () => {
    const { fixture, dm, host } = setup();
    await fixture.whenStable();
    host.querySelector<HTMLButtonElement>('[aria-label="Message actions"]')!.click();
    await fixture.whenStable();
    [...document.querySelectorAll<HTMLButtonElement>('[role=menuitem]')]
      .find((button) => button.textContent.trim().endsWith('React'))!
      .click();
    await fixture.whenStable();
    const grid = document.querySelector('[role=group][aria-label=Reactions]')!;
    expect(grid.querySelectorAll('button')).toHaveLength(9);
    grid.querySelector<HTMLButtonElement>('[aria-label=Fire]')!.click();
    await fixture.whenStable();
    await vi.waitFor(() =>
      expect(dm.toggleReaction).toHaveBeenCalledExactlyOnceWith(original.id, '🔥'),
    );
  });

  it('shows Sent on the latest own message and Seen only on the exact receipt', async () => {
    const { fixture, dm, host } = setup();
    dm.messages.set([
      { ...original, id: 'earlier', clientMsgId: 'earlier', senderId: 'me' },
      { ...original, id: 'latest', clientMsgId: 'latest', senderId: 'me' },
    ]);
    await fixture.whenStable();
    const status = (id: string) =>
      host.querySelector(`[data-message-id="${id}"] .delivery-status`)?.textContent;
    expect(status('earlier')).toBeUndefined();
    expect(status('latest')).toBe('Sent');
    dm.peerLastReadId.set('earlier');
    await fixture.whenStable();
    expect(status('earlier')).toBe('Seen');
    expect(status('latest')).toBe('Sent');
    dm.peerLastReadId.set('latest');
    await fixture.whenStable();
    expect(status('earlier')).toBeUndefined();
    expect(status('latest')).toBe('Seen');
  });

  it('loads a direct-link summary without showing history or unlocking the composer early', async () => {
    const { fixture, dm, host } = setup(null);
    await fixture.whenStable();
    expect(dm.resolveThreadSummary).toHaveBeenCalledOnce();
    expect(host.querySelector('app-message-composer')).toBeNull();
    expect(host.textContent).not.toContain(original.body);
    dm.activeConversation.set(conversation);
    await fixture.whenStable();
    expect(host.querySelector('app-message-composer')).not.toBeNull();
  });

  it('keeps requests read-only and exposes the existing accept/decline actions', async () => {
    const { fixture, dm, host } = setup({
      ...conversation,
      state: 'PENDING_REQUEST',
      incomingRequest: true,
    });
    await fixture.whenStable();
    expect(host.querySelector('app-message-composer')).toBeNull();
    const actions = [...host.querySelectorAll<HTMLButtonElement>('button')];
    actions.find((button) => button.textContent.trim() === 'Accept')!.click();
    await fixture.whenStable();
    expect(dm.acceptRequest).toHaveBeenCalledOnce();
    expect(actions.some((button) => button.textContent.trim() === 'Decline')).toBe(true);
  });

  it('opens an available quote and never renders deleted quote text', async () => {
    const { fixture, dm, host } = setup();
    const reply = { ...original, id: 'reply', clientMsgId: 'reply-client' };
    dm.messages.set([
      { ...reply, reply: { messageId: original.id, snippet: 'original', deleted: false } },
    ]);
    await fixture.whenStable();
    host.querySelector<HTMLButtonElement>('button.quote-preview')!.click();
    expect(dm.jumpToMessage).toHaveBeenCalledWith(original.id);
    dm.messages.set([
      {
        ...reply,
        reply: { messageId: original.id, snippet: 'old private snippet', deleted: true },
      },
    ]);
    await fixture.whenStable();
    expect(host.querySelector('button.quote-preview')).toBeNull();
    expect(host.textContent).toContain('Original message unavailable');
    expect(host.textContent).not.toContain('old private snippet');
  });
});
