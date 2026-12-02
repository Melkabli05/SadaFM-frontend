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

  it('renders distinct semantic type badges, comment snippets, and action cues for all notification types', () => {
    const cases: readonly {
      type: NotificationDto['type'];
      label: string;
      cue: string;
      expectsQuote: boolean;
    }[] = [
      { type: 'HOST_WENT_LIVE', label: 'Went live', cue: 'Join live room', expectsQuote: false },
      { type: 'ROOM_DIRECT_INVITE', label: 'Room invite', cue: 'Accept invite', expectsQuote: false },
      { type: 'COMMENT_MENTION', label: 'Mention', cue: 'View mention', expectsQuote: true },
      { type: 'COMMENT_REPLY', label: 'Reply', cue: 'View reply', expectsQuote: true },
      { type: 'NEW_FOLLOWER', label: 'New follower', cue: 'View profile', expectsQuote: false },
    ];

    for (const c of cases) {
      const fixture = TestBed.createComponent(NotificationRow);
      fixture.componentRef.setInput('item', {
        ...SAMPLE,
        id: `n-${c.type}`,
        type: c.type,
        body: 'Sample preview body',
      });
      fixture.componentRef.setInput('roomStatus', c.type === 'NEW_FOLLOWER' ? 'unknown' : 'live');
      fixture.componentRef.setInput('isNew', true);
      fixture.detectChanges();

      const row: HTMLElement | null = fixture.nativeElement.querySelector('.notif-row');
      expect(row?.getAttribute('data-type')).toBe(c.type);
      expect(row?.classList.contains('is-new')).toBe(true);
      expect(fixture.nativeElement.textContent).toContain(c.label);
      expect(fixture.nativeElement.textContent).toContain(c.cue);
      expect(Boolean(fixture.nativeElement.querySelector('.notif-comment-quote'))).toBe(
        c.expectsQuote,
      );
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

      const trigger: HTMLButtonElement | null =
        fixture.nativeElement.querySelector('.notif-row-trigger');
      expect(trigger?.disabled).toBe(true);
      trigger?.click();
      expect(openSpy).not.toHaveBeenCalled();

      expect(fixture.nativeElement.querySelector('.notif-action-cue')).toBeNull();
      expect(fixture.nativeElement.querySelector('.notif-row-aside-arrow')).toBeNull();
      expect(fixture.nativeElement.textContent).toContain('This room has ended');

      const markBtn: HTMLButtonElement | null =
        fixture.nativeElement.querySelector('.notif-mark-read-btn');
      markBtn?.click();
      expect(markReadSpy).toHaveBeenCalledWith('n-1');
    }
  });
});
