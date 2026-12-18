import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { MessagingAttentionService } from '../data-access/messaging-attention.service';
import { MessagingNoticeBanner } from './messaging-notice-banner';

describe('MessagingNoticeBanner', () => {
  function setup() {
    const banner = signal<{
      notice: { kind: 'ROOM_INVITE' | 'MESSAGE' };
      count: number;
      grouped: boolean;
    } | null>(null);
    const attention = {
      banner,
      opening: signal(false),
      activate: vi.fn(),
      dismiss: vi.fn(),
      setInteracting: vi.fn(),
    };
    const fixture = TestBed.configureTestingModule({
      imports: [MessagingNoticeBanner],
      providers: [{ provide: MessagingAttentionService, useValue: attention }],
    }).createComponent(MessagingNoticeBanner);
    const host: HTMLElement = fixture.nativeElement;
    return { attention, fixture, host };
  }

  it('distinguishes an invite without displaying the room title or promising a join', () => {
    const { attention, fixture, host } = setup();
    attention.banner.set({ notice: { kind: 'ROOM_INVITE' }, count: 1, grouped: false });
    fixture.detectChanges();
    expect(host.querySelector('.notice')?.classList.contains('is-invite')).toBe(true);
    expect(host.querySelector('[role="status"]')?.textContent?.trim()).toBe('Room invitation');
    host.querySelector<HTMLButtonElement>('[aria-label="Room invitation. View in chat"]')?.click();
    expect(attention.activate).toHaveBeenCalledOnce();
    host.querySelector<HTMLButtonElement>('[aria-label="Dismiss chat notice"]')?.click();
    expect(attention.dismiss).toHaveBeenCalledOnce();
  });

  it('groups updates across chats without letting a later invite take over the notice', () => {
    const { attention, fixture, host } = setup();
    attention.banner.set({ notice: { kind: 'ROOM_INVITE' }, count: 3, grouped: true });
    fixture.detectChanges();
    expect(host.querySelector('.is-invite')).toBeNull();
    expect(host.querySelector('[aria-label="New chat activity. View chats"]')).not.toBeNull();
    attention.opening.set(true);
    fixture.detectChanges();
    expect(host.querySelector('.open')?.getAttribute('aria-busy')).toBe('true');
    expect(host.querySelector('.open')?.textContent).toContain('Opening…');
  });
});
