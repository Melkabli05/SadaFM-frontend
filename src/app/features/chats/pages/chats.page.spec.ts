import { MessageComposer } from '../../../shared/ui/message-composer/message-composer';
import { By } from '@angular/platform-browser';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { UsersApi } from '../../../core/auth/users-api';
import { IdentityStore } from '../../../core/auth/identity';
import { SocialRelationshipStore } from '../../../core/auth/social-relationship.store';
import { ToastNotifier } from '../../../core/services/toast-notifier';
import { AppStore } from '../../../core/store/app.store';
import { PreferencesStore } from '../../../core/preferences/preferences.store';
import { KlipyGifSearch } from '../../../shared/data-access/klipy-gifs';
import { DmFacade } from '../../dm/dm.facade';
import type { DmActionResult, DmConversation, DmMessage } from '../../dm/models/dm.models';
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
    muteConversation: vi.fn(async () => ({ ok: true })),
    archiveConversation: vi.fn(async () => ({ ok: true })),
    notifyTyping: vi.fn(),
    startVoiceRecording: vi.fn(),
    sendCorrection: vi.fn(async () => ({ ok: true })),
    toggleReaction: vi.fn(async () => ({ ok: true })),
    sendText: vi.fn(async () => ({ ok: true })),
    sendGif: vi.fn<(url: string) => Promise<DmActionResult>>(async () => ({ ok: true })),
    retryMessage: vi.fn<(id: string) => Promise<DmActionResult>>(async () => ({ ok: true })),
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
  const shareReadReceipts = signal(false);
  const toast = { show: vi.fn() };
  const announcer = { announce: vi.fn() };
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
      { provide: ToastNotifier, useValue: toast },
      { provide: LiveAnnouncer, useValue: announcer },
      { provide: PreferencesStore, useValue: { readReceiptSharingConfirmed: shareReadReceipts } },
    ],
  })
    .overrideComponent(ChatsPage, {
      set: {
        providers: [
          {
            provide: KlipyGifSearch,
            useValue: {
              results: () => [],
              loading: () => false,
              error: () => false,
              search: vi.fn(),
            },
          },
        ],
      },
    })
    .createComponent(ChatsPage);
  return {
    fixture,
    dm,
    users,
    shareReadReceipts,
    toast,
    announcer,
    host: fixture.nativeElement as HTMLElement,
  };
}

describe('existing Chats components on the F-09 route', () => {
  it('reveals both inbox rails without activating them, then pins and archives on explicit taps', async () => {
    const { fixture, dm, host, toast } = setup();
    dm.currentUserId.set('swipe-test-account');
    const key = 'sadafm:chat-pins:swipe-test-account';
    const other = { ...conversation, id: 'other' };
    dm.conversations.set([conversation, other]);
    await fixture.whenStable();
    const row = (id: string) => host.querySelector<HTMLElement>(`[data-conversation-id="${id}"]`)!;
    const target = row(other.id);
    const pin = target.querySelector<HTMLButtonElement>('.pin-action')!;
    const archive = target.querySelector<HTMLButtonElement>('.archive-action')!;
    target.setPointerCapture = vi.fn();

    function swipe(startX: number, endX: number, endY = 80): void {
      const link = target.querySelector('a')!;
      for (const [type, x, y] of [
        ['pointerdown', startX, 80],
        ['pointermove', endX, endY],
        ['pointerup', endX, endY],
      ] as const) {
        const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y });
        Object.defineProperties(event, {
          pointerType: { value: 'touch' },
          pointerId: { value: 1 },
          isPrimary: { value: true },
        });
        link.dispatchEvent(event);
      }
      fixture.detectChanges();
    }

    try {
      swipe(160, 181, 134);
      expect(target.classList.contains('is-swipe-reveal-open')).toBe(false);
      swipe(160, 178);
      expect(pin.parentElement!.hasAttribute('inert')).toBe(true);
      swipe(160, 223);
      expect(pin.parentElement!.hasAttribute('inert')).toBe(false);
      expect(window.localStorage.getItem(key)).toBeNull();
      expect(dm.archiveConversation).not.toHaveBeenCalled();
      pin.click();
      fixture.detectChanges();
      expect(host.querySelector('[data-conversation-id]')).toBe(target);
      expect(window.localStorage.getItem(key)).toBe(JSON.stringify([other.id]));
      expect(toast.show).toHaveBeenCalledWith('Chat pinned');

      swipe(220, 95);
      expect(archive.parentElement!.hasAttribute('inert')).toBe(false);
      expect(dm.archiveConversation).not.toHaveBeenCalled();
      archive.click();
      await fixture.whenStable();
      expect(dm.archiveConversation).toHaveBeenCalledExactlyOnceWith(other.id, true);
      expect(toast.show).toHaveBeenCalledWith('Chat archived');
      expect(row(other.id).classList.contains('is-swipe-reveal-open')).toBe(false);

      dm.currentUserId.set('different-swipe-test-account');
      fixture.detectChanges();
      expect(host.querySelector('[data-conversation-id]')).toBe(row(conversation.id));
    } finally {
      window.localStorage.removeItem(key);
    }
  });

  it('clears the touch-open message button state after an action and restores keyboard focus', async () => {
    const { fixture, host } = setup();
    await fixture.whenStable();
    const trigger = host.querySelector<HTMLButtonElement>('.message-menu-trigger')!;
    trigger.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    await fixture.whenStable();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    document.querySelector<HTMLButtonElement>('[aria-label="Reactions"] button')!.click();
    await fixture.whenStable();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).not.toBe(trigger);

    trigger.focus();
    trigger.click();
    await fixture.whenStable();
    document.querySelector<HTMLButtonElement>('[aria-label="Reactions"] button')!.click();
    await fixture.whenStable();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
  });

  it('uses the same primary control for recording and sending with no second mic', async () => {
    const originalMedia = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn() },
    });
    vi.stubGlobal(
      'MediaRecorder',
      class {
        static isTypeSupported(): boolean {
          return true;
        }
      },
    );
    try {
      const { fixture, dm, host } = setup();
      dm.voiceNoteLocked.set(false);
      await fixture.whenStable();
      expect(host.querySelector('app-message-composer form.is-docked')).not.toBeNull();
      const primary = host.querySelector<HTMLButtonElement>('.send-btn');
      expect(primary?.getAttribute('aria-label')).toBe('Record voice note');
      expect(host.querySelectorAll('[aria-label="Record voice note"]')).toHaveLength(1);
      const input = host.querySelector('textarea')!;
      input.value = 'Hi';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await fixture.whenStable();
      expect(host.querySelector('.send-btn')).toBe(primary);
      expect(primary?.getAttribute('aria-label')).toBe('Send message');
      expect(host.querySelector('[aria-label="Record voice note"]')).toBeNull();
      expect(dm.startVoiceRecording).not.toHaveBeenCalled();
    } finally {
      if (originalMedia) Object.defineProperty(navigator, 'mediaDevices', originalMedia);
      else Reflect.deleteProperty(navigator, 'mediaDevices');
      vi.unstubAllGlobals();
    }
  });

  it('shows a plain empty state and a single action for a quoted GIF', async () => {
    const { fixture, dm, host } = setup();
    dm.messages.set([]);
    await fixture.whenStable();
    expect(host.querySelector('.empty-thread')?.textContent).toBe('No messages yet');
    expect(host.querySelector('.history app-empty-state')).toBeNull();

    dm.messages.set([
      {
        ...original,
        reply: {
          messageId: 'gif',
          kind: 'GIF',
          snippet: 'GIF',
          deleted: false,
        },
      },
    ]);
    await fixture.whenStable();
    expect(host.querySelector('.empty-thread')).toBeNull();
    const quote = host.querySelector<HTMLButtonElement>('[aria-label="Jump to original: GIF"]');
    expect(quote?.querySelector('bdi')?.textContent).toBe('GIF');
    quote?.click();
    await fixture.whenStable();
    expect(dm.jumpToMessage).toHaveBeenCalledExactlyOnceWith('gif');
  });

  it('plays a sent GIF directly in the thread', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() =>
        Object.assign(new EventTarget(), {
          matches: false,
          addListener: vi.fn(),
          removeListener: vi.fn(),
        }),
      ),
    );
    try {
      const { fixture, dm, host } = setup();
      const url = 'https://static.klipy.com/wave.gif';
      dm.messages.set([{ ...original, kind: 'GIF', body: null, mediaUrl: url }]);
      await fixture.whenStable();
      const media = host.querySelector('app-chat-gif-media');
      expect(media?.querySelector('img')?.src).toBe(url);
      expect(media?.querySelector('[aria-label="Pause GIF"]')).not.toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('sends a preview only on confirmation, retries with the original ID and preserves the text draft', async () => {
    const { fixture, dm, host } = setup();
    const key = 'sadafm:recent-dm-gifs:gif-test-account';
    dm.currentUserId.set('gif-test-account');
    dm.sendGif.mockResolvedValueOnce({
      ok: false,
      reason: 'Couldn’t send. Try again.',
      retryClientMsgId: 'gif-retry',
    });
    await fixture.whenStable();
    const gif = {
      id: 'wave',
      title: 'Wave',
      url: 'https://static.klipy.com/wave.gif',
      previewUrl: 'https://static.klipy.com/wave.gif',
      stillUrl: 'https://static.klipy.com/wave.jpg',
    };
    const composer = fixture.debugElement.query(By.directive(MessageComposer))
      .componentInstance as MessageComposer;
    composer.value.set('My original draft');
    composer.selectGif(gif);
    await fixture.whenStable();
    expect(dm.sendGif).not.toHaveBeenCalled();
    expect(host.querySelector('[aria-label="Play GIF: Wave"]')).not.toBeNull();
    host.querySelector<HTMLButtonElement>('[aria-label="Send GIF"]')!.click();
    await fixture.whenStable();
    expect(dm.sendGif).toHaveBeenCalledExactlyOnceWith(gif.url);
    expect(window.localStorage.getItem(key)).toBeNull();
    expect(host.textContent).toContain('GIF not sent');
    host.querySelector<HTMLButtonElement>('[aria-label="Retry GIF"]')!.click();
    await fixture.whenStable();
    expect(dm.retryMessage).toHaveBeenCalledExactlyOnceWith('gif-retry');
    expect(host.querySelector('textarea')?.value).toBe('My original draft');
    expect(window.localStorage.getItem(key)).toContain('wave');
    window.localStorage.removeItem(key);
  });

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

  it('delegates recording to the DM facade without a composer correction shortcut', async () => {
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

      expect(host.querySelector('button[aria-label="Message tools"]')).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('offers an inline suggestion with a quote and preserves the ordinary draft', async () => {
    const { fixture, dm, host } = setup();
    await fixture.whenStable();
    const draft = host.querySelector('app-message-composer textarea') as HTMLTextAreaElement;
    draft.value = 'My unsent reply';
    draft.dispatchEvent(new Event('input', { bubbles: true }));
    host.querySelector<HTMLButtonElement>('[aria-label="Message actions"]')!.click();
    await fixture.whenStable();
    const correct = [
      ...document.querySelectorAll<HTMLButtonElement>('[aria-label="Message options"] button'),
    ].find((button) => button.textContent.trim().endsWith('Suggest correction'))!;
    correct.click();
    await fixture.whenStable();
    expect(document.querySelector('[role=dialog]')).toBeNull();
    expect(host.querySelector('.reply-banner--learning')?.textContent).toContain(original.body);
    expect(draft.value).toBe(original.body);
    const send = host.querySelector<HTMLButtonElement>('[aria-label="Send correction"]')!;
    expect(send.disabled).toBe(true);
    draft.value = 'A suggested correction';
    draft.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
    send.click();
    await fixture.whenStable();
    expect(dm.sendCorrection).toHaveBeenCalledExactlyOnceWith(
      original.body,
      'A suggested correction',
      original.id,
    );
    expect(draft.value).toBe('My unsent reply');
    expect(host.querySelector('.reply-banner--learning')).toBeNull();
  });

  it('keeps all quick reactions in one scrollable tray without a Close action', async () => {
    const { fixture, dm, announcer, host } = setup();
    await fixture.whenStable();
    host.querySelector<HTMLButtonElement>('[aria-label="Message actions"]')!.click();
    await fixture.whenStable();
    const grid = document.querySelector('[role=group][aria-label=Reactions]')!;
    expect(grid.querySelectorAll('button')).toHaveLength(9);
    expect(grid.getAttribute('tabindex')).toBe('0');
    expect(grid.querySelector('[aria-label="More reactions"]')).toBeNull();
    const options = document.querySelector('[aria-label="Message options"]')!;
    expect(
      [...options.querySelectorAll('button')].some((button) =>
        button.textContent.trim().endsWith('Close'),
      ),
    ).toBe(false);
    grid.querySelector<HTMLButtonElement>('[aria-label=Fire]')!.click();
    await fixture.whenStable();
    await vi.waitFor(() =>
      expect(dm.toggleReaction).toHaveBeenCalledExactlyOnceWith(original.id, '🔥'),
    );
    expect(announcer.announce).toHaveBeenCalledExactlyOnceWith('Fire reaction added');
  });

  it('aggregates reactions per emoji with count, pressed state and sender text', async () => {
    const { fixture, dm, host } = setup();
    dm.messages.set([
      {
        ...original,
        reactions: [
          { userId: 'me', emoji: '❤️' },
          { userId: 'peer', emoji: '❤️' },
          { userId: 'peer', emoji: '👍' },
        ],
      },
    ]);
    await fixture.whenStable();
    const chips = host.querySelectorAll<HTMLButtonElement>('.reaction-chip');
    expect(chips).toHaveLength(2);
    expect(chips[0]?.getAttribute('aria-label')).toBe('Heart, 2 reactions, including you');
    expect(chips[0]?.getAttribute('aria-pressed')).toBe('true');
    expect(chips[0]?.textContent).toContain('2');
    expect(chips[1]?.getAttribute('aria-label')).toBe('Thumbs up, 1 reaction');
    expect(chips[1]?.getAttribute('aria-pressed')).toBe('false');
    expect(host.querySelector('.bubble .sr-only')?.textContent).toContain('Sam said:');
  });

  it('removes the selected reaction with one activation and closes the tray', async () => {
    const { fixture, dm, announcer, host } = setup();
    dm.messages.set([{ ...original, reactions: [{ userId: 'me', emoji: '👍' }] }]);
    await fixture.whenStable();
    const trigger = host.querySelector<HTMLButtonElement>('[aria-label="Message actions"]')!;
    trigger.click();
    await fixture.whenStable();
    const active = document.querySelector<HTMLButtonElement>(
      '[aria-label="Reactions"] button[aria-pressed="true"]',
    )!;
    expect(active.getAttribute('aria-label')).toBe('Thumbs up');
    active.click();
    await fixture.whenStable();
    expect(dm.toggleReaction).toHaveBeenCalledExactlyOnceWith(original.id, '👍');
    expect(announcer.announce).toHaveBeenCalledExactlyOnceWith('Thumbs up reaction removed');
    expect(document.querySelector('[aria-label="Reactions"]')).toBeNull();
  });

  it('shows Sent on the latest own message and Seen only on the exact receipt with consent', async () => {
    const { fixture, dm, host, shareReadReceipts } = setup();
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
    expect(status('earlier')).toBeUndefined();
    shareReadReceipts.set(true);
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
    const notice = host.querySelector('[role=region][aria-label="Message request"]');
    expect(notice?.querySelector('.request-icon')?.getAttribute('aria-hidden')).toBe('true');
    expect(notice?.textContent).toContain('Accept to reply');
    dm.conversations.set([{ ...conversation, state: 'PENDING_REQUEST', incomingRequest: true }]);
    await fixture.whenStable();
    const requestIcon = host.querySelector('.inbox-row-line [aria-label="Message request"]');
    expect(requestIcon?.getAttribute('aria-hidden')).toBe('false');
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
