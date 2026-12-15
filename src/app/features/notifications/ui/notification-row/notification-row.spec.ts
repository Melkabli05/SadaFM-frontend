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

  it('renders a consistent unread dot, live status cue and contextual row actions', () => {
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
    expect(fixture.nativeElement.querySelector('.notif-unread-dot')).toBeTruthy();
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
        icon: 'chat_bubble_outline',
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

  it('disables clicking when a room notification has ended while keeping mark-read available', () => {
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

      const trigger: HTMLButtonElement | null =
        fixture.nativeElement.querySelector('.notif-row-trigger');
      expect(trigger?.disabled).toBe(true);
      trigger?.click();
      expect(openSpy).not.toHaveBeenCalled();

      expect(fixture.nativeElement.querySelector('.notif-action-cue')).toBeNull();
      expect(fixture.nativeElement.querySelector('.notif-ended-note')).toBeNull();
      expect(fixture.nativeElement.querySelector('.notif-row-aside-arrow')).toBeNull();
      expect(fixture.nativeElement.querySelector('.notif-ended-cue')?.textContent).toContain(
        'Room ended',
      );

      expect(fixture.nativeElement.querySelector('.notif-unread-dot')).toBeTruthy();
      expect(fixture.nativeElement.querySelector('.notif-more-btn')).toBeTruthy();
      expect(markReadSpy).not.toHaveBeenCalled();
    }
  });

  it('offers only View invitation for a room reference and does not imply it is live', () => {
    const fixture = TestBed.createComponent(NotificationRow);
    const invite = { ...SAMPLE, type: 'ROOM_DIRECT_INVITE' as const };
    fixture.componentRef.setInput('item', invite);
    const openSpy = vi.fn();
    fixture.componentInstance.open.subscribe(openSpy);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.notif-row.is-invitation')).toBeNull();
    expect(fixture.nativeElement.querySelector('.notif-live-cue')).toBeNull();
    expect(fixture.nativeElement.querySelector('.sr-only')?.textContent).toContain('Unread');
    const action: HTMLButtonElement =
      fixture.nativeElement.querySelector('.notif-quick-action-btn');
    expect(action.textContent).toContain('View invitation');
    expect(fixture.nativeElement.textContent).not.toContain('Decline');
    action.click();
    expect(openSpy).toHaveBeenCalledWith(invite);

    fixture.componentRef.setInput('roomStatus', 'live');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.notif-row.is-invitation')).toBeTruthy();
    expect(action.textContent).toContain('Join room');

    fixture.componentRef.setInput('roomStatus', 'ended');
    fixture.detectChanges();
    const browse: HTMLButtonElement | undefined = Array.from<Element>(
      fixture.nativeElement.querySelectorAll('.notif-row-actions button'),
    ).find((button) => button.textContent?.includes('Browse rooms')) as
      HTMLButtonElement | undefined;
    browse?.click();
    expect(openSpy).toHaveBeenCalledTimes(2);

    fixture.componentRef.setInput('roomStatus', 'unknown');
    fixture.componentRef.setInput('item', { ...invite, referenceId: null, read: true });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.notif-quick-action-btn')).toBeNull();
    expect(fixture.nativeElement.querySelector('.notif-unread-dot')).toBeNull();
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

  it('shows shared tonal Following with check when already following', () => {
    const fixture = TestBed.createComponent(NotificationRow);
    const follower = { ...SAMPLE, type: 'NEW_FOLLOWER' as const, referenceId: null };
    fixture.componentRef.setInput('item', follower);
    fixture.componentRef.setInput('following', true);
    const followSpy = vi.fn();
    fixture.componentInstance.followBack.subscribe(followSpy);
    fixture.detectChanges();

    const button: HTMLButtonElement | null = fixture.nativeElement.querySelector(
      'app-follow-button button',
    );
    expect(button?.textContent).toContain('Following');
    expect(button?.querySelector('mat-icon')?.textContent).toContain('check');
    expect(fixture.nativeElement.querySelector('.notif-following-state')).toBeNull();
    button?.click();
    expect(followSpy).toHaveBeenCalledWith(follower);
  });
  it('shows an inline View action for comment notifications in open rooms', () => {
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
    expect(button?.textContent).toContain('View');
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
});
