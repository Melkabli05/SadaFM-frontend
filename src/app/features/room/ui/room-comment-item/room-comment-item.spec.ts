import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import type { CommentTextSegment, DiscussionMessage } from '../../models/live-room.model';
import { RoomCommentItem } from './room-comment-item';

describe('RoomCommentItem', () => {
  const baseMessage: DiscussionMessage = {
    id: 'm1',
    authorId: 'u1',
    author: 'Jilali',
    avatarText: 'J',
    avatarClass: 'grad',
    timeLabel: 'Just now',
    text: 'Welcome everyone!',
    isHost: true,
    isYou: false,
    isThreadReply: false,
    reactions: [{ code: 'CLAP', emoji: '👏', label: 'Applause', count: 1, active: false }],
  };

  const plainSegments = (text: string): readonly CommentTextSegment[] => [{ kind: 'text', text }];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RoomCommentItem],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  it('renders author, mentions, directed indicator, and emits profile & mention events', () => {
    const fixture = TestBed.createComponent(RoomCommentItem);
    const openProfileSpy = vi.fn();
    const openMentionSpy = vi.fn();
    fixture.componentInstance.openProfile.subscribe(openProfileSpy);
    fixture.componentInstance.openMentionProfile.subscribe(openMentionSpy);

    const msg: DiscussionMessage = {
      ...baseMessage,
      isDirectedToYou: true,
      directedToYouReason: 'mention',
      text: 'Hi @Me User!',
    };
    const segments: readonly CommentTextSegment[] = [
      { kind: 'text', text: 'Hi ' },
      {
        kind: 'mention',
        text: '@Me User',
        mention: { userId: 'u-me', offset: 3, length: 8, displayText: '@Me User' },
      },
      { kind: 'text', text: '!' },
    ];

    fixture.componentRef.setInput('message', msg);
    fixture.componentRef.setInput('segments', segments);
    fixture.componentRef.setInput('currentUserId', 'u-me');
    fixture.detectChanges();

    const article = fixture.nativeElement.querySelector('article.msg') as HTMLElement;
    expect(article.classList.contains('msg-directed-to-you')).toBe(true);
    expect(article.textContent).toContain('Mentioned you');

    const identity = article.querySelector('.msg-head-identity') as HTMLElement;
    const meta = article.querySelector('.msg-head-meta') as HTMLElement;
    expect(identity.querySelector('.user-identity-name')?.textContent).toBe('Jilali');
    expect(identity.querySelector('.msg-directed-badge')?.textContent).toContain('Mentioned you');
    expect(meta.querySelector('.msg-time')?.textContent).toBe('Just now');
    expect(meta.querySelector('.msg-more-btn')).toBeTruthy();

    const authorBtn = article.querySelector('.msg-author-btn') as HTMLButtonElement;
    authorBtn.click();
    expect(openProfileSpy).toHaveBeenCalledWith(msg);
    expect(article.querySelector('.msg-avatar-btn')).toBeNull();

    const mentionBtn = article.querySelector('.msg-mention-token') as HTMLButtonElement;
    expect(mentionBtn.classList.contains('is-self')).toBe(true);
    mentionBtn.click();
    expect(openMentionSpy).toHaveBeenCalledWith('u-me');
  });

  it('animates reaction chips on hover/click and emits toggleReaction', () => {
    const fixture = TestBed.createComponent(RoomCommentItem);
    const toggleSpy = vi.fn();
    fixture.componentInstance.toggleReaction.subscribe(toggleSpy);
    fixture.componentRef.setInput('message', baseMessage);
    fixture.componentRef.setInput('segments', plainSegments(baseMessage.text));
    fixture.detectChanges();

    const reactionTrigger = fixture.nativeElement.querySelector(
      '.msg-react-trigger',
    ) as HTMLButtonElement;
    expect(reactionTrigger.classList.contains('mat-mdc-icon-button')).toBe(true);
    expect(reactionTrigger.querySelector('mat-icon')?.classList.contains('icon-18')).toBe(true);

    const chip = fixture.nativeElement.querySelector('.reaction-chip') as HTMLButtonElement;
    const emojiEl = chip.querySelector('app-animated-emoji') as HTMLElement;
    expect(emojiEl.getAttribute('data-animated')).toBe('false');

    chip.dispatchEvent(new Event('pointerenter'));
    fixture.detectChanges();
    expect(emojiEl.getAttribute('data-animated')).toBe('true');

    chip.dispatchEvent(new Event('pointerleave'));
    fixture.detectChanges();
    expect(emojiEl.getAttribute('data-animated')).toBe('false');

    chip.click();
    fixture.detectChanges();
    expect(toggleSpy).toHaveBeenCalledWith({ messageId: 'm1', reaction: 'CLAP' });
    expect(chip.classList.contains('is-bursting')).toBe(true);
    expect(
      fixture.nativeElement.querySelector('.reaction-chip-floater app-animated-emoji'),
    ).toBeTruthy();
  });

  it('enforces GIF action restrictions and moderator mute rules', () => {
    const fixture = TestBed.createComponent(RoomCommentItem);
    const gifMessage: DiscussionMessage = {
      ...baseMessage,
      id: 'gif-1',
      text: '',
      gifUrl: 'https://media.tenor.com/demo.gif',
      isHost: false,
    };

    fixture.componentRef.setInput('message', gifMessage);
    fixture.componentRef.setInput('segments', []);
    fixture.componentRef.setInput('isHost', false);
    fixture.componentRef.setInput('canSend', false);
    fixture.detectChanges();

    expect(fixture.componentInstance.canPin()).toBe(false);
    expect(fixture.componentInstance.canCorrect()).toBe(false);
    expect(fixture.componentInstance.canCopy()).toBe(false);
    expect(fixture.componentInstance.hasActions()).toBe(false);
    expect(fixture.nativeElement.querySelector('.msg-more-btn')).toBeNull();

    // Moderator can mute regular member, but not host or another moderator
    const memberMsg: DiscussionMessage = {
      ...baseMessage,
      id: 'm-user',
      authorId: 'user-3',
      isHost: false,
    };
    const modMsg: DiscussionMessage = {
      ...baseMessage,
      id: 'm-mod',
      authorId: 'mod-2',
      isHost: false,
    };
    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('moderatorIds', new Set(['mod-1', 'mod-2']));
    fixture.componentRef.setInput('message', memberMsg);
    fixture.componentRef.setInput('segments', plainSegments(memberMsg.text));
    fixture.detectChanges();
    expect(fixture.componentInstance.canMuteAuthor()).toBe(true);

    fixture.componentRef.setInput('message', modMsg);
    fixture.detectChanges();
    expect(fixture.componentInstance.canMuteAuthor()).toBe(false);

    fixture.componentRef.setInput('message', baseMessage);
    fixture.detectChanges();
    expect(fixture.componentInstance.canMuteAuthor()).toBe(false);
  });

  it('renders correction diff with tip and emits reply & mediaLoad events', () => {
    const fixture = TestBed.createComponent(RoomCommentItem);
    const actionSpy = vi.fn();
    const mediaLoadSpy = vi.fn();
    fixture.componentInstance.commentAction.subscribe(actionSpy);
    fixture.componentInstance.mediaLoad.subscribe(mediaLoadSpy);

    const correctionMsg: DiscussionMessage = {
      ...baseMessage,
      id: 'corr-1',
      correction: {
        status: 'PENDING',
        canResolve: false,
        originalParts: [{ text: 'I goed', changed: true }],
        correctedParts: [{ text: 'I went', changed: true }],
        tip: 'Past tense of go is irregular.',
      },
    };
    fixture.componentRef.setInput('message', correctionMsg);
    fixture.componentRef.setInput('segments', []);
    fixture.componentRef.setInput('isCorrecting', true);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Correction');
    expect(fixture.nativeElement.textContent).toContain('I went');
    expect(fixture.nativeElement.textContent).toContain('Past tense of go is irregular.');
    expect(fixture.nativeElement.querySelector('.msg-correcting-pill')).toBeTruthy();

    const replyBtn = fixture.nativeElement.querySelector('.msg-reply-action') as HTMLButtonElement;
    replyBtn.click();
    expect(actionSpy).toHaveBeenCalledWith({ action: 'reply', message: correctionMsg });

    fixture.componentRef.setInput('message', {
      ...baseMessage,
      id: 'gif-2',
      text: '',
      gifUrl: 'https://media.tenor.com/demo.gif',
    });
    fixture.detectChanges();
    const img = fixture.nativeElement.querySelector('img.msg-gif') as HTMLImageElement;
    img.dispatchEvent(new Event('load'));
    expect(mediaLoadSpy).toHaveBeenCalledTimes(1);
  });

  it('allows moderators to invite non-stage listener message authors to the mic', () => {
    const fixture = TestBed.createComponent(RoomCommentItem);
    const actionSpy = vi.fn();
    fixture.componentInstance.commentAction.subscribe(actionSpy);

    const listenerMsg: DiscussionMessage = {
      ...baseMessage,
      id: 'm-listener',
      authorId: 'listener-9',
      author: 'Maya',
      isHost: false,
      isYou: false,
    };

    fixture.componentRef.setInput('message', listenerMsg);
    fixture.componentRef.setInput('segments', plainSegments(listenerMsg.text));
    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('stageSpeakerIds', new Set(['u1']));
    fixture.detectChanges();

    expect(fixture.componentInstance.canInviteAuthorToMic()).toBe(true);
    fixture.componentInstance.emitAction('invite-mic');
    expect(actionSpy).toHaveBeenCalledWith({ action: 'invite-mic', message: listenerMsg });

    // Once author joins the stage, invite-mic hides automatically.
    fixture.componentRef.setInput('stageSpeakerIds', new Set(['u1', 'listener-9']));
    fixture.detectChanges();
    expect(fixture.componentInstance.canInviteAuthorToMic()).toBe(false);
  });

  it('renders system word hints, solve results, and truth explanations as System without Host/You tags or reply/reaction controls', () => {
    const fixture = TestBed.createComponent(RoomCommentItem);
    const openProfileSpy = vi.fn();
    fixture.componentInstance.openProfile.subscribe(openProfileSpy);

    const systemHint: DiscussionMessage = {
      id: 'sys-hint-1',
      author: 'System',
      avatarText: 'SYS',
      avatarClass: 'msg-system-avatar',
      timeLabel: 'Just now',
      text: 'Word hint: _ r o _ (4 letters)',
      isHost: false,
      isYou: false,
      isSystem: true,
      systemKind: 'hint',
      reactions: [],
    };

    fixture.componentRef.setInput('message', systemHint);
    fixture.componentRef.setInput('segments', plainSegments(systemHint.text));
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('canSend', true);
    fixture.detectChanges();

    const article = fixture.nativeElement.querySelector('article.msg') as HTMLElement;
    expect(article.classList.contains('msg-system')).toBe(true);
    expect(article.querySelector('.msg-author')?.textContent).toBe('System');
    expect(article.querySelector('.msg-role-label.is-system')?.textContent).toBe('Word hint');
    expect(article.textContent).not.toContain('Host');
    expect(article.textContent).not.toContain('You');
    expect(article.querySelector('.msg-author-btn')).toBeNull();
    expect(article.querySelector('.msg-avatar-btn')).toBeNull();
    expect(article.querySelector('.msg-actions')).toBeNull();
    expect(article.querySelector('.msg-reply-action')).toBeNull();

    expect(fixture.componentInstance.canPin()).toBe(false);
    expect(fixture.componentInstance.canCorrect()).toBe(false);
    expect(fixture.componentInstance.canReply()).toBe(false);
    expect(fixture.componentInstance.canSaveToNotes()).toBe(false);
    expect(fixture.componentInstance.canInviteAuthorToMic()).toBe(false);
    expect(fixture.componentInstance.canMuteAuthor()).toBe(false);
    expect(fixture.componentInstance.canCopy()).toBe(true);
    expect(openProfileSpy).not.toHaveBeenCalled();

    fixture.componentRef.setInput('message', {
      ...systemHint,
      id: 'sys-res-1',
      systemKind: 'result',
      text: 'Amir solved the word! (#1 · +100 pts · 4.2s)',
    });
    fixture.detectChanges();
    expect(article.querySelector('.msg-role-label.is-system')?.textContent).toBe('Round result');
    expect(article.querySelector('.msg-actions')).toBeNull();

    for (const notice of [
      'Quiz result: Gravity — 3/4 answered right (75%).',
      'Two truths result: Lie was #2 ("I flew a glider") — 2/4 fooled.',
      'Story round: 5 lines added by 3 speakers — Top contributor: Maya.',
      'Hot seat: Noor wrapped their turn with 4 props.',
    ]) {
      fixture.componentRef.setInput('message', {
        ...systemHint,
        id: `sys-${notice.slice(0, 6)}`,
        systemKind: 'result',
        text: notice,
      });
      fixture.detectChanges();
      expect(article.querySelector('.msg-author')?.textContent).toBe('System');
      expect(article.querySelector('.msg-role-label.is-system')?.textContent).toBe('Round result');
      expect(article.textContent).not.toContain('Host');
      expect(article.textContent).not.toContain('You');
    }
  });
});
