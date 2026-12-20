import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { DiscussionMessage } from '../../models/live-room.model';
import { RoomControls } from '../room-controls/room-controls';
import { RoomDiscussion } from './room-discussion';

@Component({
  imports: [RoomControls, RoomDiscussion],
  template: `
    <app-room-discussion
      [inlineControls]="compact ? controls : null"
      [messages]="[]"
      [chatError]="false"
      [canToggleComments]="true"
      [commentsCollapsed]="true"
      (sendMessage)="send($event)"
    />
    <app-room-controls
      #controls
      [compact]="compact"
      [muted]="muted()"
      [handRaised]="false"
      [canUseMic]="true"
      [canModerate]="true"
      (toggleMute)="mute()"
      (openActivities)="games()"
    />
  `,
})
class RoomDockFixture {
  compact = true;
  readonly muted = signal(false);
  readonly mute = vi.fn();
  readonly games = vi.fn();
  readonly send = vi.fn();
}

describe('RoomDiscussion', () => {
  const sampleMessages: DiscussionMessage[] = [
    {
      id: 'm1',
      author: 'Jilali',
      avatarText: 'J',
      avatarClass: 'grad',
      timeLabel: 'Just now',
      text: 'Welcome everyone!',
      isHost: true,
      isYou: true,
      isThreadReply: false,
      reactions: [{ code: 'CLAP', emoji: '👏', label: 'Applause', count: 1, active: false }],
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RoomDiscussion, RoomDockFixture],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  it('renders one room dock with inline GIF and reactions, and swaps Games for Send without moving the input', async () => {
    const fixture = TestBed.createComponent(RoomDockFixture);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const dock = root.querySelector<HTMLFormElement>('#composer.is-docked')!;
    const field = dock.querySelector<HTMLTextAreaElement>('#composerInput')!;
    const gif = dock.querySelector('.composer-field [aria-label="Choose a GIF"]');
    const reactions = dock.querySelector('.composer-field #reactBtn');
    expect(gif).not.toBeNull();
    expect(reactions).not.toBeNull();
    expect(root.querySelectorAll('#reactBtn')).toHaveLength(1);
    expect(root.querySelector('#disc-h')?.classList.contains('sr-only')).toBe(true);
    expect(root.querySelector('.disc-head #leaveRoomBtn, .disc-head #leaveMenuBtn')).toBeNull();

    const mic = dock.querySelector<HTMLButtonElement>('#muteBtn')!;
    expect(mic.classList.contains('is-icon-only')).toBe(true);
    expect(mic.querySelector('#muteLabel')).toBeNull();
    expect(mic.querySelector('mat-icon')?.textContent?.trim()).toBe('mic');
    expect(mic.getAttribute('aria-label')).toBe('Mic on. Mute mic');
    fixture.componentInstance.muted.set(true);
    await fixture.whenStable();
    const mutedMic = dock.querySelector<HTMLButtonElement>('#muteBtn')!;
    expect(mutedMic.querySelector('mat-icon')?.textContent?.trim()).toBe('mic_off');
    expect(mutedMic.getAttribute('aria-label')).toBe('Mic off. Unmute mic');
    expect(mutedMic.getAttribute('aria-pressed')).toBe('false');
    mutedMic.click();
    dock.querySelector<HTMLButtonElement>('#roomActivitiesBtn')!.click();
    expect(fixture.componentInstance.mute).toHaveBeenCalledOnce();
    expect(fixture.componentInstance.games).toHaveBeenCalledOnce();

    field.focus();
    field.value = 'Hello room';
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(document.activeElement).toBe(field);
    expect(dock.querySelector('#roomActivitiesBtn')).toBeNull();
    expect(dock.querySelector('[aria-label="Choose a GIF"]')).toBe(gif);
    expect(dock.querySelector('#reactBtn')).toBe(reactions);
    dock.querySelector<HTMLButtonElement>('[aria-label="Send message"]')!.click();
    expect(fixture.componentInstance.send).toHaveBeenCalledWith('Hello room');

    fixture.componentInstance.compact = false;
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(root.querySelector('#composerInput')).toBe(field);
    expect(root.querySelector('#composer.is-docked')).toBeNull();
    expect(root.querySelector('.room-controls #muteLabel')?.textContent?.trim()).toBe('Muted');
    expect(root.querySelector('.room-controls #reactBtn')).not.toBeNull();
    expect(root.querySelectorAll('#reactBtn')).toHaveLength(1);
  });

  it('hides starter chat while the host is alone without hiding the composer', () => {
    const fixture = TestBed.createComponent(RoomDiscussion);
    fixture.componentRef.setInput('hideEmptyChat', true);
    fixture.componentRef.setInput('messages', []);
    fixture.componentRef.setInput('chatError', false);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#chatEmpty')).toBeNull();
    expect(fixture.nativeElement.querySelector('#discScroll').hidden).toBe(true);
    expect(fixture.nativeElement.querySelector('#composer')).not.toBeNull();

    fixture.componentRef.setInput('hideEmptyChat', false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.chat-starter-btn')).not.toBeNull();
  });

  it('scopes the live log to messages, excluding empty-state starters', () => {
    const fixture = TestBed.createComponent(RoomDiscussion);
    fixture.componentRef.setInput('messages', []);
    fixture.componentRef.setInput('chatError', false);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.chat-starter-btn')).not.toBeNull();
    expect(root.querySelector('[role="log"] .chat-starter-btn')).toBeNull();
    expect(root.querySelector('[role="log"] #chatEmpty')).toBeNull();

    fixture.componentRef.setInput('messages', sampleMessages);
    fixture.detectChanges();
    const log = root.querySelector('[role="log"]');
    expect(log?.getAttribute('aria-live')).toBe('polite');
    expect(log?.textContent).toContain('Welcome everyone!');
    expect(log?.querySelector('.chat-starter-btn')).toBeNull();
    expect(root.querySelector('#discMessages')?.hasAttribute('aria-live')).toBe(false);
  });

  it('reveals the first message without interrupting a draft when the empty history was hidden', () => {
    const fixture = TestBed.createComponent(RoomDiscussion);
    fixture.componentRef.setInput('hideEmptyChat', true);
    fixture.componentRef.setInput('messages', []);
    fixture.componentRef.setInput('chatError', false);
    fixture.detectChanges();

    fixture.componentInstance.draftMessage.set('Hello!');
    fixture.componentRef.setInput('messages', sampleMessages);
    fixture.detectChanges();

    const history = fixture.nativeElement.querySelector('#discScroll') as HTMLElement;
    expect(history.hidden).toBe(false);
    expect(history.textContent).toContain('Welcome everyone!');
    expect(fixture.componentInstance.draftMessage()).toBe('Hello!');
  });

  it('keeps incoming comments collapsed during a game until the user opens them', () => {
    const fixture = TestBed.createComponent(RoomDiscussion);
    fixture.componentRef.setInput('canToggleComments', true);
    fixture.componentRef.setInput('commentsCollapsed', true);
    fixture.componentRef.setInput('messages', []);
    fixture.componentRef.setInput('chatError', false);
    fixture.componentInstance.toggleComments.subscribe(() =>
      fixture.componentRef.setInput('commentsCollapsed', false),
    );
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const history = root.querySelector<HTMLElement>('#discScroll')!;
    const toggle = root.querySelector<HTMLButtonElement>('.disc-toggle-comments')!;
    fixture.componentInstance.draftMessage.set('Hello!');
    fixture.componentRef.setInput('messages', sampleMessages);
    fixture.detectChanges();

    expect(history.hidden).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(root.querySelector('#composerInput')).not.toBeNull();
    toggle.click();
    fixture.detectChanges();

    expect(history.hidden).toBe(false);
    expect(history.textContent).toContain('Welcome everyone!');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(fixture.componentInstance.draftMessage()).toBe('Hello!');
  });

  it('adds a keyboard scroll stop only for populated chat and names the topic action by state', () => {
    const fixture = TestBed.createComponent(RoomDiscussion);
    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('chatError', false);
    fixture.componentRef.setInput('messages', []);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const history = root.querySelector('#discScroll');
    const topic = root.querySelector('button[aria-controls="roomDiscussionTopic"]');
    expect(history?.getAttribute('tabindex')).toBeNull();
    expect(topic?.getAttribute('aria-label')).toBe('Pin chat topic');
    expect(root.querySelector('#roomDiscussionTopic')).not.toBeNull();

    fixture.componentRef.setInput('messages', sampleMessages);
    fixture.componentRef.setInput('pinnedTopic', 'Travel');
    fixture.detectChanges();

    expect(history?.getAttribute('tabindex')).toBe('0');
    expect(history?.getAttribute('aria-label')).toBe('Chat history');
    expect(topic?.getAttribute('aria-label')).toBe('Edit pinned topic');
  });

  it('should render messages and emit sendMessage on non-empty submit', () => {
    const fixture = TestBed.createComponent(RoomDiscussion);
    fixture.componentRef.setInput('messages', sampleMessages);
    fixture.componentRef.setInput('chatError', false);
    const sendSpy = vi.fn();
    fixture.componentInstance.sendMessage.subscribe(sendSpy);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Welcome everyone!');

    fixture.componentInstance.draftMessage.set('Hola!');
    fixture.detectChanges();
    const composerForm = fixture.nativeElement.querySelector('#composer') as HTMLFormElement;
    composerForm.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(sendSpy).toHaveBeenCalledWith('Hola!');
    expect(fixture.componentInstance.draftMessage()).toBe('Hola!');
    fixture.componentInstance.clearSentDraft('Hola!');
    expect(fixture.componentInstance.draftMessage()).toBe('');
  });

  it('prefills corrections and preserves separate drafts across normal, reply, and correction modes', () => {
    const fixture = TestBed.createComponent(RoomDiscussion);
    fixture.componentRef.setInput('messages', [
      { ...sampleMessages[0], correctionSourceText: 'Welcome everyone!' },
    ]);
    fixture.componentRef.setInput('chatError', false);
    fixture.componentInstance.draftMessage.set('Normal draft');
    fixture.detectChanges();

    fixture.componentRef.setInput('replyTarget', 'Jilali');
    fixture.componentRef.setInput('replyTargetCommentId', 'm1');
    fixture.detectChanges();
    expect(fixture.componentInstance.draftMessage()).toBe('');
    expect(fixture.nativeElement.querySelector('.reply-banner-description')?.textContent).toContain(
      'Welcome everyone!',
    );

    fixture.componentInstance.draftMessage.set('Reply draft');
    fixture.detectChanges();
    fixture.componentRef.setInput('replyTarget', null);
    fixture.componentRef.setInput('replyTargetCommentId', null);
    fixture.detectChanges();
    expect(fixture.componentInstance.draftMessage()).toBe('Normal draft');

    fixture.componentRef.setInput('correcting', true);
    fixture.componentRef.setInput('correctingCommentId', 'm1');
    fixture.detectChanges();
    expect(fixture.componentInstance.draftMessage()).toBe('Welcome everyone!');
    expect(fixture.componentInstance.correctionIsUnchanged()).toBe(true);
    expect(fixture.nativeElement.querySelector('.reply-banner-description')?.textContent).toContain(
      'Welcome everyone!',
    );
    expect((fixture.nativeElement.querySelector('.send-btn') as HTMLButtonElement).disabled).toBe(
      true,
    );

    fixture.componentInstance.draftMessage.set('Welcome, everyone!');
    fixture.detectChanges();
    expect(fixture.componentInstance.correctionIsUnchanged()).toBe(false);
    expect((fixture.nativeElement.querySelector('.send-btn') as HTMLButtonElement).disabled).toBe(
      false,
    );

    fixture.componentRef.setInput('correcting', false);
    fixture.componentRef.setInput('correctingCommentId', null);
    fixture.detectChanges();
    expect(fixture.componentInstance.draftMessage()).toBe('Normal draft');

    fixture.componentRef.setInput('correcting', true);
    fixture.componentRef.setInput('correctingCommentId', 'm1');
    fixture.detectChanges();
    expect(fixture.componentInstance.draftMessage()).toBe('Welcome, everyone!');
    expect(fixture.componentInstance.draftMessage()).not.toBe('Reply draft');
  });

  it('preserves structured mention identity when restoring a draft after switching modes', () => {
    const candidate = {
      userId: 'u-mateo',
      displayName: 'Mateo',
      username: 'mateo',
      handle: 'mateo',
      avatarUrl: null,
      avatarText: 'M',
      avatarClass: 'avatar-blue',
      roleLabel: 'Listener',
    };
    const fixture = TestBed.createComponent(RoomDiscussion);
    fixture.componentRef.setInput('messages', sampleMessages);
    fixture.componentRef.setInput('chatError', false);
    fixture.componentRef.setInput('mentionCandidates', [candidate]);
    fixture.componentRef.setInput('roomParticipants', [candidate]);
    fixture.detectChanges();

    fixture.componentInstance.onComposerTyping({ value: '@Mat', caretIndex: 4 });
    fixture.componentInstance.selectMentionCandidate(candidate);
    expect(fixture.componentInstance.draftMentions()[0]?.userId).toBe('u-mateo');

    fixture.componentRef.setInput('replyTarget', 'Jilali');
    fixture.componentRef.setInput('replyTargetCommentId', 'm1');
    fixture.detectChanges();
    fixture.componentInstance.draftMessage.set('Reply draft');
    fixture.detectChanges();

    fixture.componentRef.setInput('replyTarget', null);
    fixture.componentRef.setInput('replyTargetCommentId', null);
    fixture.detectChanges();
    expect(fixture.componentInstance.draftMessage()).toBe('@Mateo ');
    expect(fixture.componentInstance.draftMentions()).toEqual([
      { userId: 'u-mateo', offset: 0, length: 6, displayText: '@Mateo' },
    ]);
  });

  it('preserves the scroll position when a reader sends a comment away from the latest messages', () => {
    const fixture = TestBed.createComponent(RoomDiscussion);
    fixture.componentRef.setInput('messages', sampleMessages);
    fixture.componentRef.setInput('chatError', false);
    fixture.detectChanges();

    const scroll = fixture.nativeElement.querySelector('#discScroll') as HTMLDivElement;
    Object.defineProperties(scroll, {
      scrollHeight: { value: 1000 },
      clientHeight: { value: 300 },
    });
    scroll.scrollTop = 50;
    scroll.scrollTo = vi.fn();
    scroll.dispatchEvent(new Event('scroll'));
    const sent = vi.fn();
    fixture.componentInstance.sendMessage.subscribe(sent);
    fixture.componentInstance.onSubmitMessage('A reply while reading');
    expect(sent).toHaveBeenCalledWith('A reply while reading');
    expect(scroll.scrollTo).not.toHaveBeenCalled();
    fixture.componentRef.setInput('messages', [
      ...sampleMessages,
      { ...sampleMessages[0], id: 'm2' },
    ]);
    fixture.detectChanges();
    fixture.detectChanges();

    expect(scroll.scrollTop).toBe(50);
    expect(scroll.scrollTo).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.new-msgs-wrap').hidden).toBe(false);

    fixture.nativeElement.querySelector('#newMsgsPill').click();
    expect(scroll.scrollTo).toHaveBeenCalledWith({ top: 1000, behavior: 'smooth' });
  });

  it('keeps existing messages mounted while refresh runs and after it fails', () => {
    const fixture = TestBed.createComponent(RoomDiscussion);
    fixture.componentRef.setInput('messages', sampleMessages);
    fixture.componentRef.setInput('chatError', false);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const originalMessage = element.querySelector('article');

    fixture.componentRef.setInput('loading', true);
    fixture.detectChanges();
    expect(element.querySelector('article')).toBe(originalMessage);

    fixture.componentRef.setInput('loading', false);
    fixture.componentRef.setInput('chatError', true);
    fixture.detectChanges();
    expect(element.querySelector('article')).toBe(originalMessage);
    expect(element.querySelector<HTMLElement>('#discScroll')?.hidden).toBe(false);
    expect(element.querySelector<HTMLElement>('#chatError')?.hidden).toBe(false);
  });

  it('disables reactions when chat-muted and shows character count near the 500-char limit', () => {
    const fixture = TestBed.createComponent(RoomDiscussion);
    fixture.componentRef.setInput('messages', sampleMessages);
    fixture.componentRef.setInput('chatError', false);
    fixture.componentRef.setInput('canSend', false);
    fixture.detectChanges();

    const reactionChip = fixture.nativeElement.querySelector(
      '.reaction-chip',
    ) as HTMLButtonElement | null;
    expect(reactionChip?.disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('[aria-label="Add a reaction"]')).toBeNull();

    fixture.componentRef.setInput('canSend', true);
    fixture.componentInstance.draftMessage.set('a'.repeat(420));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.composer-char-count')?.textContent).toContain(
      '420 / 500',
    );
  });

  it('animates comment reaction chips with Noto Emoji on hover and click/tap', () => {
    const fixture = TestBed.createComponent(RoomDiscussion);
    fixture.componentRef.setInput('messages', sampleMessages);
    fixture.componentRef.setInput('chatError', false);
    const toggleSpy = vi.fn();
    fixture.componentInstance.toggleReaction.subscribe(toggleSpy);
    fixture.detectChanges();

    const chip = fixture.nativeElement.querySelector('.reaction-chip') as HTMLButtonElement;
    const emojiEl = chip.querySelector('app-animated-emoji') as HTMLElement;
    expect(emojiEl.getAttribute('data-animated')).toBe('false');

    chip.dispatchEvent(new Event('pointerenter'));
    fixture.detectChanges();
    expect(emojiEl.getAttribute('data-animated')).toBe('true');
    expect(emojiEl.querySelector('source')?.getAttribute('srcset')).toContain('/1f44f/512.webp');

    chip.dispatchEvent(new Event('pointerleave'));
    fixture.detectChanges();
    expect(emojiEl.getAttribute('data-animated')).toBe('false');

    chip.click();
    fixture.detectChanges();
    expect(toggleSpy).toHaveBeenCalledWith({ messageId: 'm1', reaction: 'CLAP' });
    expect(chip.classList.contains('is-bursting')).toBe(true);
    expect(emojiEl.getAttribute('data-animated')).toBe('true');
    expect(
      fixture.nativeElement.querySelector('.reaction-chip-floater app-animated-emoji'),
    ).toBeTruthy();
  });

  it('supports expandable pinned topics, full Reply in chat context banner lifecycle, and mobile-friendly inline topic editing', () => {
    const fixture = TestBed.createComponent(RoomDiscussion);
    fixture.componentRef.setInput('messages', sampleMessages);
    fixture.componentRef.setInput('chatError', false);
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('canSend', true);
    fixture.componentRef.setInput(
      'pinnedTopic',
      'Share one phrase you learned today in conversation, tell us when it fits naturally, and try using it in a sentence.',
    );
    const topicSpy = vi.fn();
    fixture.componentInstance.topicChange.subscribe(topicSpy);
    fixture.detectChanges();

    const banner = fixture.nativeElement.querySelector('#pinnedChatTopic') as HTMLElement | null;
    expect(banner?.textContent).toContain('Share one phrase you learned today');

    const textEl = banner?.querySelector('.disc-pinned-topic-text') as HTMLElement | null;
    expect(textEl?.getAttribute('dir')).toBe('auto');
    expect(textEl?.classList.contains('is-expanded')).toBe(false);

    // Expanding shows full text; tapping Reply in chat auto-collapses and activates composer context banner
    const moreBtn = banner?.querySelector('.disc-pinned-topic-more') as HTMLButtonElement | null;
    expect(moreBtn?.textContent?.trim()).toBe('Show more');
    moreBtn?.click();
    fixture.detectChanges();
    expect(textEl?.classList.contains('is-expanded')).toBe(true);
    expect(moreBtn?.textContent?.trim()).toBe('Show less');

    const composerInput = fixture.nativeElement.querySelector(
      '#composerInput',
    ) as HTMLTextAreaElement;
    const focusSpy = vi.spyOn(composerInput, 'focus');
    const replyCta = banner?.querySelector('.disc-pinned-topic-cta') as HTMLButtonElement | null;
    expect(replyCta?.textContent).toContain('Reply in chat');
    replyCta?.click();
    fixture.detectChanges();

    expect(focusSpy).toHaveBeenCalledOnce();
    expect(textEl?.classList.contains('is-expanded')).toBe(false);
    expect(replyCta?.getAttribute('aria-pressed')).toBe('true');
    expect(replyCta?.classList.contains('is-active')).toBe(true);
    expect(fixture.nativeElement.querySelector('.reply-banner')?.textContent).toContain('Topic');
    expect(composerInput.getAttribute('placeholder')).toBe('Reply to pinned topic…');

    // Dismissing composer banner exits topic reply mode
    (
      fixture.nativeElement.querySelector('.reply-banner-close') as HTMLButtonElement | null
    )?.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.reply-banner')).toBeNull();
    expect(replyCta?.getAttribute('aria-pressed')).toBe('false');

    // Re-engaging topic reply, then clearing after sending a message
    replyCta?.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.reply-banner')).toBeTruthy();
    fixture.componentInstance.draftMessage.set('In morning tea!');
    fixture.componentInstance.clearSentDraft('In morning tea!');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.reply-banner')).toBeNull();

    // Chat mute hides Reply in chat CTA and prevents topic reply banner
    replyCta?.click();
    fixture.detectChanges();
    fixture.componentRef.setInput('canSend', false);
    fixture.detectChanges();
    expect(banner?.querySelector('.disc-pinned-topic-cta')).toBeNull();
    expect(fixture.nativeElement.querySelector('.reply-banner')).toBeNull();

    // Editing inline topic uses mini pill input: validates unchanged/image input, supports clear button & cancel, and saves cleaned text
    const editBtn = banner?.querySelector(
      '[aria-label="Edit pinned topic"]',
    ) as HTMLButtonElement | null;
    editBtn?.click();
    fixture.detectChanges();

    const topicInput = fixture.nativeElement.querySelector(
      '.topic-editor-input',
    ) as HTMLInputElement;
    const saveBtn = fixture.nativeElement.querySelector(
      '.topic-editor-actions button[type="submit"]',
    ) as HTMLButtonElement;
    expect(topicInput.getAttribute('enterkeyhint')).toBe('done');
    expect(saveBtn.disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('.topic-editor-remaining')).toBeNull();

    // Remaining counter only appears near the 200-char limit
    topicInput.value = 'x'.repeat(175);
    topicInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('.topic-editor-remaining')?.textContent?.trim(),
    ).toBe('25');

    // Clear button empties draft and enables fresh entry
    (fixture.nativeElement.querySelector('.topic-editor-clear') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(topicInput.value).toBe('');
    expect(saveBtn.disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('.topic-editor-remaining')).toBeNull();

    // Blocked image URLs are rejected
    topicInput.value = 'https://example.com/photo.png';
    topicInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(topicInput.value).toBe('');
    expect(saveBtn.disabled).toBe(true);

    // Valid new topic enables Pin topic and submits cleanly
    topicInput.value = '  What phrase made you smile today?  ';
    topicInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(saveBtn.disabled).toBe(false);
    saveBtn.click();
    fixture.detectChanges();
    expect(topicSpy).toHaveBeenCalledWith('What phrase made you smile today?');

    // Cancel button closes editor cleanly without changing topic
    (
      fixture.nativeElement.querySelector(
        '[aria-label="Edit pinned topic"]',
      ) as HTMLButtonElement | null
    )?.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.topic-editor-form')).toBeTruthy();
    (
      fixture.nativeElement.querySelector('.topic-editor-cancel') as HTMLButtonElement | null
    )?.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.topic-editor-form')).toBeNull();

    // Unpin button still emits empty string
    const unpinBtn = fixture.nativeElement.querySelector(
      '#pinnedChatTopic [aria-label="Unpin chat topic"]',
    ) as HTMLButtonElement | null;
    unpinBtn?.click();
    expect(topicSpy).toHaveBeenCalledWith('');
  });

  it('tracks unread count on the Latest messages pill and keeps it hidden while jumping to bottom', () => {
    const fixture = TestBed.createComponent(RoomDiscussion);
    const base = sampleMessages[0]!;
    fixture.componentRef.setInput('messages', sampleMessages);
    fixture.componentRef.setInput('chatError', false);
    fixture.detectChanges();

    const scroll = fixture.nativeElement.querySelector('#discScroll') as HTMLDivElement;
    Object.defineProperties(scroll, {
      scrollHeight: { value: 1000, configurable: true },
      clientHeight: { value: 300, configurable: true },
    });
    scroll.scrollTop = 100;
    scroll.scrollTo = vi.fn();

    fixture.componentRef.setInput('messages', [
      ...sampleMessages,
      { ...base, id: 'm2', isYou: false },
      { ...base, id: 'm3', isYou: false },
    ]);
    fixture.detectChanges();
    fixture.detectChanges();

    const pill = fixture.nativeElement.querySelector('#newMsgsPill') as HTMLButtonElement;
    expect(pill.textContent).toContain('2 new messages');
    expect(pill.classList.contains('has-unread')).toBe(true);

    pill.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.showNewMessagesPill()).toBe(false);
    expect(fixture.componentInstance.unreadCount()).toBe(0);

    // Intermediate smooth-scroll progress downward must not flicker the pill back on
    scroll.scrollTop = 260;
    fixture.componentInstance.onScrollMessages();
    expect(fixture.componentInstance.showNewMessagesPill()).toBe(false);
  });

  it('disallows pinning, correcting, and copying GIF messages and hides empty overflow menus', () => {
    const fixture = TestBed.createComponent(RoomDiscussion);
    const base: DiscussionMessage = { ...sampleMessages[0]!, authorId: 'user-1' };
    const gifMessage: DiscussionMessage = {
      ...base,
      id: 'gif-1',
      text: '',
      gifUrl: 'https://media.tenor.com/demo.gif',
    };
    fixture.componentRef.setInput('messages', [base, gifMessage]);
    fixture.componentRef.setInput('chatError', false);
    fixture.componentRef.setInput('isHost', true);
    fixture.detectChanges();

    // Open GIF comment overflow menu and confirm View profile, Copy, Pin, and Correct are absent
    const moreButtons = fixture.nativeElement.querySelectorAll(
      '.msg-more-btn',
    ) as NodeListOf<HTMLButtonElement>;
    expect(moreButtons.length).toBe(2);
    moreButtons[1]!.click();
    fixture.detectChanges();
    const menuItems = Array.from(
      document.querySelectorAll<HTMLButtonElement>('.mat-mdc-menu-panel button[mat-menu-item]'),
    ).map((btn) => btn.textContent?.trim() ?? '');
    expect(menuItems.some((label) => label.includes('View profile'))).toBe(false);
    expect(menuItems.some((label) => label.includes('Copy'))).toBe(false);
    expect(menuItems.some((label) => label.includes('Pin to stage'))).toBe(false);
    expect(menuItems.some((label) => label.includes('Correct'))).toBe(false);
    expect(menuItems.some((label) => label.includes('Reply'))).toBe(false);

    // Non-host with chat disabled has no actions for a GIF message, so the overflow button hides
    fixture.componentRef.setInput('isHost', false);
    fixture.componentRef.setInput('canSend', false);
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[data-comment-id="m1"] .msg-more-btn'),
    ).toBeTruthy();
    expect(
      fixture.nativeElement.querySelector('[data-comment-id="gif-1"] .msg-more-btn'),
    ).toBeNull();
  });

  it('allows moderators to mute/unmute regular users in chat while protecting hosts and other moderators', () => {
    const fixture = TestBed.createComponent(RoomDiscussion);
    const hostMsg: DiscussionMessage = {
      ...sampleMessages[0]!,
      id: 'm-host',
      authorId: 'host-1',
      isHost: true,
      isYou: false,
    };
    const modMsg: DiscussionMessage = {
      ...sampleMessages[0]!,
      id: 'm-mod',
      authorId: 'mod-2',
      isHost: false,
      isYou: false,
    };
    const userMsg: DiscussionMessage = {
      ...sampleMessages[0]!,
      id: 'm-user',
      authorId: 'user-3',
      isHost: false,
      isYou: false,
    };
    fixture.componentRef.setInput('messages', [hostMsg, modMsg, userMsg]);
    fixture.componentRef.setInput('chatError', false);
    fixture.componentRef.setInput('isHost', false);
    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('moderatorIds', new Set(['mod-1', 'mod-2']));
    fixture.componentRef.setInput('mutedUsers', new Set(['user-3']));
    fixture.componentRef.setInput('canSend', false);
    fixture.detectChanges();

    const readMenuLabels = (btn: HTMLButtonElement): string[] => {
      btn.click();
      fixture.detectChanges();
      const menuId = btn.getAttribute('aria-controls');
      const panel = menuId ? document.getElementById(menuId) : null;
      const labels = Array.from(
        panel?.querySelectorAll<HTMLButtonElement>('button[mat-menu-item]') ?? [],
      ).map((item) => item.textContent?.trim() ?? '');
      (document.querySelector('.cdk-overlay-backdrop') as HTMLElement | null)?.click();
      fixture.detectChanges();
      return labels;
    };

    const userMenuLabels = readMenuLabels(
      fixture.nativeElement.querySelector(
        '[data-comment-id="m-user"] .msg-more-btn',
      ) as HTMLButtonElement,
    );
    expect(userMenuLabels.some((label) => label.includes('Unmute in chat'))).toBe(true);

    const modMenuLabels = readMenuLabels(
      fixture.nativeElement.querySelector(
        '[data-comment-id="m-mod"] .msg-more-btn',
      ) as HTMLButtonElement,
    );
    expect(modMenuLabels.some((label) => label.includes('Mute in chat'))).toBe(false);
    expect(modMenuLabels.some((label) => label.includes('Unmute in chat'))).toBe(false);

    const hostMenuLabels = readMenuLabels(
      fixture.nativeElement.querySelector(
        '[data-comment-id="m-host"] .msg-more-btn',
      ) as HTMLButtonElement,
    );
    expect(hostMenuLabels.some((label) => label.includes('Mute in chat'))).toBe(false);
    expect(hostMenuLabels.some((label) => label.includes('Unmute in chat'))).toBe(false);

    expect(fixture.componentInstance.mutedUsers().has('user-3')).toBe(true);
    expect(fixture.componentInstance.composerPlaceholder()).toBe("You're muted in chat");
  });

  it('collapses replies by default, surfaces smart Reply-to-you indicators, and preserves scroll on expand/collapse', () => {
    const fixture = TestBed.createComponent(RoomDiscussion);
    const parent: DiscussionMessage = {
      ...sampleMessages[0]!,
      id: 'p1',
      authorId: 'me',
      author: 'Me',
      isYou: true,
      text: 'How do you say this in Spanish?',
    };
    const reply1: DiscussionMessage = {
      ...sampleMessages[0]!,
      id: 'r1',
      authorId: 'u2',
      author: 'Sofia',
      isHost: false,
      isYou: false,
      isThreadReply: true,
      replyToId: 'p1',
      threadRootId: 'p1',
      replyToAuthorId: 'me',
      replyToAuthorName: 'Me',
      isDirectedToYou: true,
      directedToYouReason: 'reply',
      text: 'You can say "¿Cómo se dice esto?"',
    };
    const reply2: DiscussionMessage = {
      ...sampleMessages[0]!,
      id: 'r2',
      authorId: 'u3',
      author: 'Mateo',
      isHost: false,
      isYou: false,
      isThreadReply: true,
      replyToId: 'r1',
      threadRootId: 'p1',
      text: 'Agree with @Sofia',
    };

    fixture.componentRef.setInput('messages', [parent, reply1, reply2]);
    fixture.componentRef.setInput('chatError', false);
    fixture.detectChanges();

    // Replies start collapsed
    expect(fixture.nativeElement.querySelectorAll('article.msg').length).toBe(1);
    const toggle = fixture.nativeElement.querySelector('.msg-thread-toggle') as HTMLButtonElement;
    expect(toggle.textContent).toContain('View 2 replies');
    expect(toggle.textContent).toContain('Reply to you');
    expect(toggle.classList.contains('has-reply-to-you')).toBe(true);

    // Preserve reader scroll position when toggling thread
    const scroll = fixture.nativeElement.querySelector('#discScroll') as HTMLDivElement;
    Object.defineProperties(scroll, {
      scrollHeight: { value: 900, configurable: true },
      clientHeight: { value: 300, configurable: true },
    });
    scroll.scrollTop = 120;
    scroll.scrollTo = vi.fn();

    toggle.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('article.msg').length).toBe(3);
    expect(scroll.scrollTo).not.toHaveBeenCalled();
    expect(scroll.scrollTop).toBe(120);

    const directedCard = fixture.nativeElement.querySelector(
      '[data-comment-id="r1"]',
    ) as HTMLElement;
    expect(directedCard.classList.contains('msg-directed-to-you')).toBe(true);
    expect(directedCard.textContent).toContain('Replied to you');

    // Replying to a reply auto-prepends @Mateo in composer and emits reply action
    const actionSpy = vi.fn();
    fixture.componentInstance.commentAction.subscribe(actionSpy);
    const replyBtn = fixture.nativeElement.querySelector(
      '[data-comment-id="r2"] .msg-reply-action',
    ) as HTMLButtonElement;
    replyBtn.click();
    fixture.detectChanges();
    expect(actionSpy).toHaveBeenCalledWith({
      action: 'reply',
      message: expect.objectContaining({ id: 'r2' }),
    });
    expect(fixture.componentInstance.draftMessage()).toBe('@Mateo ');

    // Collapsing again hides replies and clears seen unread Reply-to-you badge
    toggle.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('article.msg').length).toBe(1);
    expect(toggle.classList.contains('has-reply-to-you')).toBe(false);
  });

  it('supports @mention autocomplete across spaces, renders display names, and disambiguates duplicate names by userId', () => {
    const fixture = TestBed.createComponent(RoomDiscussion);
    const saraSpeaker = {
      userId: 'u-sara-1',
      displayName: 'Sara',
      username: 'sara_k',
      handle: 'sara_k',
      avatarUrl: null,
      avatarText: 'S',
      avatarClass: 'grad-a',
      roleLabel: 'Speaker',
    };
    const saraListener = {
      userId: 'u-sara-2',
      displayName: 'Sara',
      username: 'sara_m',
      handle: 'sara_m',
      avatarUrl: null,
      avatarText: 'S',
      avatarClass: 'grad-b',
      roleLabel: 'Listener',
    };
    const mohammed = {
      userId: 'u-mohammed',
      displayName: 'Mohammed El-Kabli',
      username: 'mohammed_k',
      handle: 'mohammed_k',
      avatarUrl: null,
      avatarText: 'M',
      avatarClass: 'grad',
      roleLabel: 'Host',
    };

    const msgWithMention: DiscussionMessage = {
      ...sampleMessages[0]!,
      id: 'm-mention',
      authorId: 'u1',
      author: 'Jilali',
      text: 'Welcome @Sara and @Sara to stage!',
      mentions: [
        { userId: 'u-sara-1', offset: 8, length: 5, displayText: '@Sara' },
        { userId: 'u-sara-2', offset: 18, length: 5, displayText: '@Sara' },
      ],
    };
    fixture.componentRef.setInput('messages', [msgWithMention]);
    fixture.componentRef.setInput('chatError', false);
    fixture.componentRef.setInput('roomParticipants', [saraSpeaker, saraListener, mohammed]);
    fixture.componentRef.setInput('mentionCandidates', [saraSpeaker, saraListener, mohammed]);

    const mentionProfileSpy = vi.fn();
    fixture.componentInstance.openMentionProfile.subscribe(mentionProfileSpy);
    fixture.detectChanges();

    // Clicking each identically named "@Sara" opens its exact distinct userId
    const tokenBtns = Array.from(
      fixture.nativeElement.querySelectorAll('.msg-mention-token') as NodeListOf<HTMLButtonElement>,
    );
    expect(tokenBtns.map((b) => b.textContent)).toEqual(['@Sara', '@Sara']);
    tokenBtns[0]!.click();
    tokenBtns[1]!.click();
    expect(mentionProfileSpy).toHaveBeenNthCalledWith(1, 'u-sara-1');
    expect(mentionProfileSpy).toHaveBeenNthCalledWith(2, 'u-sara-2');

    // Dropdown disambiguates both Saras using @username and room role
    const textarea = fixture.nativeElement.querySelector('#composerInput') as HTMLTextAreaElement;
    textarea.value = 'Hi @Sa';
    textarea.selectionStart = 6;
    textarea.selectionEnd = 6;
    fixture.componentInstance.draftMessage.set('Hi @Sa');
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const options = Array.from(
      fixture.nativeElement.querySelectorAll(
        '.mention-option-btn',
      ) as NodeListOf<HTMLButtonElement>,
    );
    expect(options.length).toBe(2);
    expect(options[0]?.textContent).toContain('@sara_k');
    expect(options[0]?.textContent).toContain('Speaker');
    expect(options[1]?.textContent).toContain('@sara_m');
    expect(options[1]?.textContent).toContain('Listener');

    // Typing a multi-word display name with a space stays open and inserts @Display Name
    textarea.value = 'Hi @Mohammed El';
    textarea.selectionStart = 15;
    textarea.selectionEnd = 15;
    fixture.componentInstance.draftMessage.set('Hi @Mohammed El');
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const mohOption = fixture.nativeElement.querySelector(
      '.mention-option-btn',
    ) as HTMLButtonElement;
    expect(mohOption.textContent).toContain('Mohammed El-Kabli');
    textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    fixture.detectChanges();

    expect(fixture.componentInstance.draftMessage()).toBe('Hi @Mohammed El-Kabli ');
    expect(fixture.componentInstance.consumeMentions('Hi @Mohammed El-Kabli')).toEqual([
      {
        userId: 'u-mohammed',
        offset: 3,
        length: 18,
        username: 'mohammed_k',
        displayName: 'Mohammed El-Kabli',
      },
    ]);
  });

  it('distinguishes self-mentions, prevents HTML injection, sets dir=auto, and preserves multiline textbox semantics for mentions', () => {
    const fixture = TestBed.createComponent(RoomDiscussion);
    const msg: DiscussionMessage = {
      ...sampleMessages[0]!,
      id: 'm-xss-rtl',
      authorId: 'u-host',
      author: 'Host',
      isYou: false,
      text: '<script>alert(1)</script> مرحبا @me_user و @sofia_r <img src=x onerror=alert(1)>',
    };
    const me = {
      userId: 'u-me',
      displayName: 'Me User',
      username: 'me_user',
      handle: 'me_user',
      avatarUrl: null,
      avatarText: 'M',
      avatarClass: 'grad',
      roleLabel: 'Listener',
    };
    const sofia = {
      userId: 'u-sofia',
      displayName: 'Sofia Ruiz',
      username: 'sofia_r',
      handle: 'sofia_r',
      avatarUrl: null,
      avatarText: 'S',
      avatarClass: 'grad',
      roleLabel: 'Speaker',
    };
    const mateo = {
      userId: 'u-mateo',
      displayName: 'Mateo Diaz',
      username: 'mateo_d',
      handle: 'mateo_d',
      avatarUrl: null,
      avatarText: 'M',
      avatarClass: 'grad',
      roleLabel: 'Listener',
    };

    fixture.componentRef.setInput('messages', [msg]);
    fixture.componentRef.setInput('chatError', false);
    fixture.componentRef.setInput('currentUserId', 'u-me');
    fixture.componentRef.setInput('roomParticipants', [me, sofia, mateo]);
    fixture.componentRef.setInput('mentionCandidates', [sofia, mateo]);
    fixture.detectChanges();

    const msgEl = fixture.nativeElement.querySelector('.msg-text') as HTMLParagraphElement;
    expect(msgEl.getAttribute('dir')).toBe('auto');
    expect(msgEl.querySelector('script')).toBeNull();
    expect(msgEl.querySelector('img')).toBeNull();
    expect(msgEl.textContent).toContain('<script>alert(1)</script>');
    expect(msgEl.textContent).toContain('<img src=x onerror=alert(1)>');

    const mentionBtns = Array.from(msgEl.querySelectorAll<HTMLButtonElement>('.msg-mention-token'));
    expect(mentionBtns.map((b) => b.textContent)).toEqual(['@Me User', '@Sofia Ruiz']);
    expect(mentionBtns[0]?.classList.contains('is-self')).toBe(true);
    expect(mentionBtns[1]?.classList.contains('is-self')).toBe(false);
    expect(mentionBtns[0]?.getAttribute('dir')).toBe('auto');

    // Native textarea with list suggestions and a polite screen-reader announcement.
    const textarea = fixture.nativeElement.querySelector('#composerInput') as HTMLTextAreaElement;
    expect(textarea.getAttribute('role')).toBe('combobox');
    expect(textarea.getAttribute('aria-expanded')).toBe('false');
    expect(textarea.getAttribute('aria-controls')).toBe('mentionAutocompleteList');

    textarea.value = 'Hey @';
    textarea.selectionStart = 5;
    textarea.selectionEnd = 5;
    fixture.componentInstance.draftMessage.set('Hey @');
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(textarea.getAttribute('aria-expanded')).toBe('true');
    expect(textarea.getAttribute('aria-controls')).toBe('mentionAutocompleteList');
    expect(textarea.getAttribute('aria-activedescendant')).toBe('mention-opt-u-sofia');
    expect(fixture.componentInstance.mentionAnnouncement()).toContain('2 people available.');
    expect(fixture.componentInstance.mentionAnnouncement()).toContain('Sofia Ruiz');

    textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true }));
    fixture.detectChanges();
    expect(textarea.getAttribute('aria-activedescendant')).toBe('mention-opt-u-mateo');
    expect(fixture.componentInstance.mentionAnnouncement()).toContain('Mateo Diaz');

    textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    fixture.detectChanges();
    expect(textarea.getAttribute('aria-expanded')).toBe('false');
    expect(textarea.getAttribute('aria-activedescendant')).toBeNull();
  });

  it('emits chatScrolledAwayChange when scrolling away and jumping back to latest messages', () => {
    const fixture = TestBed.createComponent(RoomDiscussion);
    const states: boolean[] = [];
    fixture.componentInstance.chatScrolledAwayChange.subscribe((away) => states.push(away));
    fixture.componentRef.setInput('messages', sampleMessages);
    fixture.componentRef.setInput('chatError', false);
    fixture.detectChanges();

    const scroll = fixture.nativeElement.querySelector('#discScroll') as HTMLDivElement;
    Object.defineProperties(scroll, {
      scrollHeight: { value: 1200, configurable: true },
      clientHeight: { value: 300, configurable: true },
    });
    scroll.scrollTop = 100;
    scroll.scrollTo = vi.fn();

    scroll.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();
    expect(states[states.length - 1]).toBe(true);

    const jump = fixture.nativeElement.querySelector('#newMsgsPill') as HTMLButtonElement;
    jump.focus();
    jump.click();
    fixture.detectChanges();
    expect(states[states.length - 1]).toBe(false);
    expect(document.activeElement).toBe(fixture.nativeElement.querySelector('#discMessages'));
  });

  it('keeps an in-progress comment when a story turn arrives', () => {
    const fixture = TestBed.createComponent(RoomDiscussion);
    const discussion = fixture.componentInstance;
    const comment = vi.fn();
    const story = vi.fn();
    discussion.sendMessage.subscribe(comment);
    discussion.submitStoryLine.subscribe(story);
    fixture.componentRef.setInput('messages', sampleMessages);
    fixture.componentRef.setInput('chatError', false);
    fixture.componentRef.setInput('canSend', true);
    fixture.detectChanges();
    discussion.draftMessage.set('An unfinished comment');
    fixture.detectChanges();

    fixture.componentRef.setInput('activeActivityMode', 'FINISH_SENTENCE');
    fixture.componentRef.setInput('isStoryTurn', true);
    fixture.componentRef.setInput('storyRoundKey', 'story:4');
    fixture.detectChanges();

    expect(discussion.effectiveStoryComposerMode()).toBe(false);
    expect(discussion.draftMessage()).toBe('An unfinished comment');
    discussion.onSubmitMessage('An unfinished comment');
    expect(comment).toHaveBeenCalledWith('An unfinished comment');
    expect(story).not.toHaveBeenCalled();
  });

  it('toggles Story composer mode during FINISH_SENTENCE and submits story lines separately', () => {
    const fixture = TestBed.createComponent(RoomDiscussion);
    const storyLineSpy = vi.fn();
    fixture.componentInstance.submitStoryLine.subscribe(storyLineSpy);
    fixture.componentRef.setInput('messages', sampleMessages);
    fixture.componentRef.setInput('chatError', false);
    fixture.componentRef.setInput('canSend', true);
    fixture.componentRef.setInput('activeActivityMode', 'FINISH_SENTENCE');
    fixture.componentRef.setInput('isStoryTurn', true);
    fixture.detectChanges();

    const toggleBtn = fixture.nativeElement.querySelector(
      '#toggleStoryComposerBtn',
    ) as HTMLButtonElement | null;
    expect(toggleBtn).toBeTruthy();
    expect(fixture.componentInstance.effectiveStoryComposerMode()).toBe(true);
    expect(fixture.componentInstance.composerPlaceholder()).toBe('Add the next story line…');

    fixture.componentInstance.draftMessage.set('The compass started spinning backwards.');
    fixture.detectChanges();
    const form = fixture.nativeElement.querySelector('#composer') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { cancelable: true }));

    expect(storyLineSpy).toHaveBeenCalledWith('The compass started spinning backwards.');
    fixture.componentInstance.clearSentDraft('The compass started spinning backwards.');
    expect(fixture.componentInstance.draftMessage()).toBe('');

    // Toggling off reverts outgoing submissions to plain chat
    toggleBtn?.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.effectiveStoryComposerMode()).toBe(false);
    expect(fixture.componentInstance.composerPlaceholder()).toBe('Say something…');
  });
});
