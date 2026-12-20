import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import type { NotificationDto } from '../../models/notification.model';
import { NotificationRow } from './notification-row';

const SAMPLE: NotificationDto = {
  id: 'n-1',
  actorId: 'u-1',
  actorName: 'Nadia',
  actorAvatar: null,
  type: 'HOST_WENT_LIVE',
  referenceId: 'room-1',
  title: 'Nadia went live',
  body: 'Morning Arabic Café',
  read: false,
  createdAt: new Date().toISOString(),
};

describe('NotificationRow', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NotificationRow],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  it.each(['HOST_WENT_LIVE', 'ROOM_DIRECT_INVITE', 'COMMENT_REPLY', 'NEW_FOLLOWER'] as const)(
    'keeps the same event icon and color selector with or without an actor for %s',
    (type) => {
      const fixture = TestBed.createComponent(NotificationRow);
      fixture.componentRef.setInput('item', { ...SAMPLE, type });
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      const badge = root.querySelector('.notif-type-badge');
      expect(badge?.getAttribute('data-type')).toBe(type);
      const icon = badge?.textContent?.trim();
      expect(icon).toBeTruthy();

      fixture.componentRef.setInput('item', { ...SAMPLE, type, actorId: '', actorName: null });
      fixture.detectChanges();
      const fallback = root.querySelector('.notif-event-icon');
      expect(fallback?.getAttribute('data-type')).toBe(type);
      expect(fallback?.textContent?.trim()).toBe(icon);
    },
  );

  it('keeps unread and live status without a corner dot', () => {
    const fixture = TestBed.createComponent(NotificationRow);
    fixture.componentRef.setInput('item', SAMPLE);
    fixture.componentRef.setInput('roomStatus', 'live');
    const openSpy = vi.fn();
    const markReadSpy = vi.fn();
    fixture.componentInstance.open.subscribe(openSpy);
    fixture.componentInstance.markRead.subscribe(markReadSpy);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Live now');
    expect(fixture.nativeElement.textContent).not.toContain('Went live');
    expect(fixture.nativeElement.textContent).toContain('Unread notification');
    expect(fixture.nativeElement.querySelector('.notif-unread-dot')).toBeNull();
    expect(fixture.nativeElement.querySelector('.notif-row.unread')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.notif-more-btn')).toBeTruthy();
    expect(markReadSpy).not.toHaveBeenCalled();

    const trigger: HTMLButtonElement | null =
      fixture.nativeElement.querySelector('.notif-row-trigger');
    trigger?.click();
    expect(openSpy).toHaveBeenCalledWith(SAMPLE);

    const quickJoin: HTMLButtonElement | null =
      fixture.nativeElement.querySelector('.notif-quick-action-btn');
    expect(quickJoin).toBeTruthy();
    quickJoin?.click();
    expect(openSpy).toHaveBeenCalledTimes(2);
  });

  it('renders distinct semantic type badges and comment snippets while stripping generic tap-to prompts', () => {
    const cases: readonly {
      type: NotificationDto['type'];
      icon: string;
      body: string | null;
      expectedBody: string | null;
      expectsQuote: boolean;
    }[] = [
      {
        type: 'HOST_WENT_LIVE',
        icon: 'graphic_eq',
        body: 'Morning Arabic Café',
        expectedBody: 'Morning Arabic Café',
        expectsQuote: false,
      },
      {
        type: 'ROOM_DIRECT_INVITE',
        icon: 'headphones',
        body: 'Evening Tea Lounge',
        expectedBody: 'Evening Tea Lounge',
        expectsQuote: false,
      },
      {
        type: 'COMMENT_MENTION',
        icon: 'forum',
        body: 'Sample preview body',
        expectedBody: 'Sample preview body',
        expectsQuote: true,
      },
      {
        type: 'COMMENT_REPLY',
        icon: 'reply',
        body: 'Great tip!',
        expectedBody: 'Great tip!',
        expectsQuote: true,
      },
      {
        type: 'NEW_FOLLOWER',
        icon: 'person_add',
        body: 'Tap to see people on SadaFM.',
        expectedBody: null,
        expectsQuote: false,
      },
    ];

    for (const c of cases) {
      const fixture = TestBed.createComponent(NotificationRow);
      fixture.componentRef.setInput('item', {
        ...SAMPLE,
        id: `n-${c.type}`,
        type: c.type,
        body: c.body,
      });
      fixture.componentRef.setInput('roomStatus', c.type === 'NEW_FOLLOWER' ? 'unknown' : 'live');
      fixture.componentRef.setInput('isNew', true);
      fixture.detectChanges();

      const row: HTMLElement | null = fixture.nativeElement.querySelector('.notif-row');
      expect(row?.getAttribute('data-type')).toBe(c.type);
      expect(row?.classList.contains('is-new')).toBe(true);
      expect(
        fixture.nativeElement.querySelector('.notif-type-badge mat-icon')?.textContent?.trim(),
      ).toBe(c.icon);
      expect(fixture.nativeElement.querySelector('.notif-action-cue')).toBeNull();
      expect(Boolean(fixture.nativeElement.querySelector('.notif-comment-quote'))).toBe(
        c.expectsQuote,
      );
      if (c.expectedBody) {
        expect(fixture.nativeElement.textContent).toContain(c.expectedBody);
      } else {
        expect(fixture.nativeElement.querySelector('.notif-body')).toBeNull();
        expect(fixture.nativeElement.textContent).not.toContain('Tap to see people');
      }
    }
  });

  it('emits openProfile when clicking the actor avatar on live or ended notifications without triggering open', () => {
    for (const status of ['live', 'ended'] as const) {
      const fixture = TestBed.createComponent(NotificationRow);
      fixture.componentRef.setInput('item', SAMPLE);
      fixture.componentRef.setInput('roomStatus', status);
      const openSpy = vi.fn();
      const openProfileSpy = vi.fn();
      fixture.componentInstance.open.subscribe(openSpy);
      fixture.componentInstance.openProfile.subscribe(openProfileSpy);
      fixture.detectChanges();

      const avatarBtn: HTMLButtonElement | null =
        fixture.nativeElement.querySelector('.notif-avatar-btn');
      expect(avatarBtn).toBeTruthy();
      expect(avatarBtn?.disabled).toBe(false);
      avatarBtn?.click();

      expect(openProfileSpy).toHaveBeenCalledWith(SAMPLE);
      expect(openSpy).not.toHaveBeenCalled();
    }
  });

  it('renders ended room notifications as static content, not a disabled button, keeping mark-read available', () => {
    for (const type of [
      'HOST_WENT_LIVE',
      'ROOM_DIRECT_INVITE',
      'COMMENT_MENTION',
      'COMMENT_REPLY',
    ] as const) {
      const fixture = TestBed.createComponent(NotificationRow);
      fixture.componentRef.setInput('item', { ...SAMPLE, type });
      fixture.componentRef.setInput('roomStatus', 'ended');
      const openSpy = vi.fn();
      const markReadSpy = vi.fn();
      fixture.componentInstance.open.subscribe(openSpy);
      fixture.componentInstance.markRead.subscribe(markReadSpy);
      fixture.detectChanges();

      const row: HTMLElement | null = fixture.nativeElement.querySelector('.notif-row');
      expect(row?.classList.contains('is-unclickable')).toBe(true);
      expect(row?.classList.contains('is-live')).toBe(false);
      expect(row?.classList.contains('is-ended')).toBe(true);

      const trigger: HTMLElement | null = fixture.nativeElement.querySelector('.notif-row-trigger');
      if (type === 'ROOM_DIRECT_INVITE') {
        expect(trigger).toBeNull();
        expect(fixture.nativeElement.querySelector('.notif-invite-action button')).toBeNull();
      } else {
        // Non-clickable rows are plain content: no button, nothing disabled.
        expect(trigger?.tagName).toBe('DIV');
        expect(fixture.nativeElement.querySelector('button.notif-row-trigger')).toBeNull();
        expect(trigger?.hasAttribute('disabled')).toBe(false);
        expect(trigger?.getAttribute('aria-disabled')).toBeNull();
      }
      trigger?.click();
      expect(openSpy).not.toHaveBeenCalled();

      expect(fixture.nativeElement.querySelector('.notif-action-cue')).toBeNull();
      expect(fixture.nativeElement.querySelector('.notif-ended-note')).toBeNull();
      expect(fixture.nativeElement.querySelector('.notif-row-aside-arrow')).toBeNull();
      expect(fixture.nativeElement.textContent).toContain('Room ended');

      expect(fixture.nativeElement.querySelector('.notif-row.unread')).toBeTruthy();
      expect(fixture.nativeElement.querySelector('.notif-more-btn')).toBeTruthy();
      expect(markReadSpy).not.toHaveBeenCalled();
    }
  });

  it('leads with the room and offers Check or confirmed Join without changing unread', () => {
    const fixture = TestBed.createComponent(NotificationRow);
    const invite = { ...SAMPLE, type: 'ROOM_DIRECT_INVITE' as const };
    fixture.componentRef.setInput('item', invite);
    const retry = vi.fn();
    const open = vi.fn();
    const read = vi.fn();
    fixture.componentInstance.checkRoom.subscribe(retry);
    fixture.componentInstance.open.subscribe(open);
    fixture.componentInstance.markRead.subscribe(read);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.notif-title')?.textContent).toContain(SAMPLE.body);
    expect(host.textContent).toContain('Invited by Nadia');
    expect(host.querySelector('.notif-quick-action-btn')).toBeNull();
    host.querySelector<HTMLButtonElement>('.notif-invite-action button')?.click();
    expect(retry).toHaveBeenCalledWith(invite);
    expect(open).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();

    fixture.componentRef.setInput('roomStatus', 'checking');
    fixture.detectChanges();
    expect(host.textContent).toContain('Checking room…');
    expect(host.querySelector('.notif-invite-action button')).toBeNull();
    fixture.componentRef.setInput('roomStatus', 'live');
    fixture.detectChanges();
    expect(host.querySelector('.notif-row.is-invitation')).toBeTruthy();
    expect(host.querySelector('.notif-quick-action-btn')?.textContent).toContain('Join room');

    fixture.componentRef.setInput('roomStatus', 'unavailable');
    fixture.detectChanges();
    expect(host.querySelector('.notif-invite-action button')).toBeNull();
    expect(host.textContent).toContain('No longer available');
    expect(host.querySelector('.notif-more-btn')).toBeTruthy();
  });

  it('transitions from join to joining to return and back to join in-place', () => {
    const fixture = TestBed.createComponent(NotificationRow);
    fixture.componentRef.setInput('item', SAMPLE);
    fixture.componentRef.setInput('roomStatus', 'live');
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const quick = () => root.querySelector<HTMLButtonElement>('.notif-quick-action-btn');
    expect(quick()?.textContent).toContain('Join room');

    fixture.componentRef.setInput('joiningRoom', true);
    fixture.detectChanges();
    expect(quick()?.textContent).toContain('Joining…');
    expect(quick()?.disabled).toBe(true);

    fixture.componentRef.setInput('joiningRoom', false);
    fixture.componentRef.setInput('inRoom', true);
    fixture.detectChanges();
    expect(quick()?.textContent).toContain('Return to room');

    fixture.componentRef.setInput('inRoom', false);
    fixture.detectChanges();
    expect(quick()?.textContent).toContain('Join room');
  });

  it('renders overflow actions on read and unread notifications', () => {
    for (const cfg of [
      { read: false, roomStatus: 'live' as const },
      { read: true, roomStatus: 'ended' as const },
    ]) {
      const fixture = TestBed.createComponent(NotificationRow);
      fixture.componentRef.setInput('item', { ...SAMPLE, read: cfg.read });
      fixture.componentRef.setInput('roomStatus', cfg.roomStatus);
      const openSpy = vi.fn();
      const removeSpy = vi.fn();
      fixture.componentInstance.open.subscribe(openSpy);
      fixture.componentInstance.remove.subscribe(removeSpy);
      fixture.detectChanges();

      const moreBtn: HTMLButtonElement | null =
        fixture.nativeElement.querySelector('.notif-more-btn');
      expect(moreBtn).toBeTruthy();
      expect(fixture.nativeElement.querySelector('.notif-clear-btn')).toBeNull();
      expect(openSpy).not.toHaveBeenCalled();
      expect(removeSpy).not.toHaveBeenCalled();
    }
  });

  it('keeps actionable live-room controls in compact drawer mode', () => {
    const fixture = TestBed.createComponent(NotificationRow);
    fixture.componentRef.setInput('item', SAMPLE);
    fixture.componentRef.setInput('roomStatus', 'live');
    fixture.componentRef.setInput('compact', true);
    const openSpy = vi.fn();
    fixture.componentInstance.open.subscribe(openSpy);
    fixture.detectChanges();

    const row: HTMLElement | null = fixture.nativeElement.querySelector('.notif-row');
    expect(row?.classList.contains('is-compact')).toBe(true);
    const joinBtn: HTMLButtonElement | null =
      fixture.nativeElement.querySelector('.notif-quick-action-btn');
    expect(joinBtn?.textContent).toContain('Join');
    expect(fixture.nativeElement.querySelector('.notif-live-cue .count-badge-dot')).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('Live now');

    const trigger: HTMLButtonElement | null =
      fixture.nativeElement.querySelector('.notif-row-trigger');
    trigger?.click();
    expect(openSpy).toHaveBeenCalledWith(SAMPLE);
  });

  it('shows follow-back only for new follower events and emits the social action', () => {
    const fixture = TestBed.createComponent(NotificationRow);
    const follower = {
      ...SAMPLE,
      type: 'NEW_FOLLOWER' as const,
      referenceId: null,
    };
    fixture.componentRef.setInput('item', follower);
    fixture.componentRef.setInput('following', false);
    fixture.componentRef.setInput('followBackAvailable', true);
    const followSpy = vi.fn();
    fixture.componentInstance.followBack.subscribe(followSpy);
    fixture.detectChanges();

    const button: HTMLButtonElement | null = fixture.nativeElement.querySelector(
      'app-follow-button button',
    );
    expect(button?.textContent).toContain('Follow back');
    button?.click();
    expect(followSpy).toHaveBeenCalledWith(follower);
  });

  it('shows Following as status, not an unfollow button', () => {
    const fixture = TestBed.createComponent(NotificationRow);
    fixture.componentRef.setInput('item', { ...SAMPLE, type: 'NEW_FOLLOWER', referenceId: null });
    fixture.componentRef.setInput('following', true);
    fixture.detectChanges();
    const status = fixture.nativeElement.querySelector('.notif-following-state');
    expect(status?.textContent).toContain('Following');
    expect(status?.querySelector('button')).toBeNull();
    expect(status?.querySelector('mat-icon')?.textContent).toContain('check');
  });

  it('shows an inline Open conversation action for comment notifications in open rooms', () => {
    const fixture = TestBed.createComponent(NotificationRow);
    const reply = {
      ...SAMPLE,
      type: 'COMMENT_REPLY' as const,
      title: 'Nadia replied',
    };
    fixture.componentRef.setInput('item', reply);
    fixture.componentRef.setInput('roomStatus', 'live');
    const openSpy = vi.fn();
    fixture.componentInstance.open.subscribe(openSpy);
    fixture.detectChanges();

    const button: HTMLButtonElement | null =
      fixture.nativeElement.querySelector('.notif-quick-action-btn');
    expect(button?.textContent).toContain('Open conversation');
    button?.click();
    expect(openSpy).toHaveBeenCalledWith(reply);
  });

  it('hides View once the room has ended', () => {
    const fixture = TestBed.createComponent(NotificationRow);
    fixture.componentRef.setInput('item', {
      ...SAMPLE,
      type: 'COMMENT_MENTION' as const,
    });
    fixture.componentRef.setInput('roomStatus', 'ended');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.notif-quick-action-btn')).toBeNull();
  });
  it('offers messaging on follower and room-invite alerts without replacing their primary action', () => {
    const fixture = TestBed.createComponent(NotificationRow);
    const item = { ...SAMPLE, type: 'ROOM_DIRECT_INVITE' as const };
    fixture.componentRef.setInput('item', item);
    fixture.componentRef.setInput('roomStatus', 'live');
    fixture.componentRef.setInput('messagingAvailable', true);
    fixture.detectChanges();
    const message = vi.fn();
    fixture.componentInstance.messageActor.subscribe(message);
    expect(fixture.componentInstance.canMessage()).toBe(true);
    expect(fixture.componentInstance.action()?.kind).toBe('join');
    fixture.componentInstance.onMessageClick(new Event('click'));
    expect(message).toHaveBeenCalledWith(item);
    fixture.componentRef.setInput('actorAccessible', false);
    fixture.detectChanges();
    fixture.componentInstance.onMessageClick(new Event('click'));
    expect(message).toHaveBeenCalledTimes(1);
  });
});
