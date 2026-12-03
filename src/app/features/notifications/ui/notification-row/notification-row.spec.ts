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

  it('renders live status cue, triggers open on row tap, and emits markRead from separate dot button', () => {
    const fixture = TestBed.createComponent(NotificationRow);
    fixture.componentRef.setInput('item', SAMPLE);
    fixture.componentRef.setInput('roomStatus', 'live');
    const openSpy = vi.fn();
    const markReadSpy = vi.fn();
    fixture.componentInstance.open.subscribe(openSpy);
    fixture.componentInstance.markRead.subscribe(markReadSpy);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Live now');
    expect(fixture.nativeElement.textContent).toContain('Went live');

    const markBtn: HTMLButtonElement | null =
      fixture.nativeElement.querySelector('.notif-mark-read-btn');
    expect(markBtn).toBeTruthy();
    markBtn?.click();
    expect(markReadSpy).toHaveBeenCalledWith('n-1');
    expect(openSpy).not.toHaveBeenCalled();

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
      label: string;
      body: string | null;
      expectedBody: string | null;
      expectsQuote: boolean;
    }[] = [
      {
        type: 'HOST_WENT_LIVE',
        label: 'Went live',
        body: 'Morning Arabic Café',
        expectedBody: 'Morning Arabic Café',
        expectsQuote: false,
      },
      {
        type: 'ROOM_DIRECT_INVITE',
        label: 'Room invite',
        body: 'Evening Tea Lounge',
        expectedBody: 'Evening Tea Lounge',
        expectsQuote: false,
      },
      {
        type: 'COMMENT_MENTION',
        label: 'Mention',
        body: 'Sample preview body',
        expectedBody: 'Sample preview body',
        expectsQuote: true,
      },
      {
        type: 'COMMENT_REPLY',
        label: 'Reply',
        body: 'Great tip!',
        expectedBody: 'Great tip!',
        expectsQuote: true,
      },
      {
        type: 'NEW_FOLLOWER',
        label: 'New follower',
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
      expect(fixture.nativeElement.textContent).toContain(c.label);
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
    for (const type of ['HOST_WENT_LIVE', 'ROOM_DIRECT_INVITE', 'COMMENT_MENTION', 'COMMENT_REPLY'] as const) {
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
        'Ended',
      );

      const markBtn: HTMLButtonElement | null =
        fixture.nativeElement.querySelector('.notif-mark-read-btn');
      markBtn?.click();
      expect(markReadSpy).toHaveBeenCalledWith('n-1');
    }
  });

  it('renders clear button on both unread live and read ended notifications and emits remove without triggering open', () => {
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

      const clearBtn: HTMLButtonElement | null =
        fixture.nativeElement.querySelector('.notif-clear-btn');
      expect(clearBtn).toBeTruthy();
      clearBtn?.click();

      expect(removeSpy).toHaveBeenCalledWith('n-1');
      expect(openSpy).not.toHaveBeenCalled();
    }
  });

  it('omits redundant quick-join button in compact drawer mode while preserving live dot and interactions', () => {
    const fixture = TestBed.createComponent(NotificationRow);
    fixture.componentRef.setInput('item', SAMPLE);
    fixture.componentRef.setInput('roomStatus', 'live');
    fixture.componentRef.setInput('compact', true);
    const openSpy = vi.fn();
    fixture.componentInstance.open.subscribe(openSpy);
    fixture.detectChanges();

    const row: HTMLElement | null = fixture.nativeElement.querySelector('.notif-row');
    expect(row?.classList.contains('is-compact')).toBe(true);
    expect(fixture.nativeElement.querySelector('.notif-quick-action-btn')).toBeNull();
    expect(fixture.nativeElement.querySelector('.notif-live-dot')).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('Live now');

    const trigger: HTMLButtonElement | null =
      fixture.nativeElement.querySelector('.notif-row-trigger');
    trigger?.click();
    expect(openSpy).toHaveBeenCalledWith(SAMPLE);
  });
});
