import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { InRoomBanner } from './inroom-banner';

describe('InRoomBanner', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [InRoomBanner],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  it('should display room title when visible and emit backToRoom, toggleMic, and leaveRoom', () => {
    const fixture = TestBed.createComponent(InRoomBanner);
    fixture.componentRef.setInput('visible', true);
    fixture.componentRef.setInput('roomTitle', 'French Bistro');
    fixture.componentRef.setInput('canPublish', true);
    fixture.componentRef.setInput('micOn', true);
    fixture.componentRef.setInput('audioStatus', 'connected');

    const backSpy = vi.fn();
    const micSpy = vi.fn();
    const leaveSpy = vi.fn();
    fixture.componentInstance.backToRoom.subscribe(backSpy);
    fixture.componentInstance.toggleMic.subscribe(micSpy);
    fixture.componentInstance.leaveRoom.subscribe(leaveSpy);
    fixture.detectChanges();

    const banner: HTMLElement | null = fixture.nativeElement.querySelector('#inRoomBanner');
    expect(banner?.hidden).toBe(false);
    expect(banner?.textContent).toContain('French Bistro');

    const micBtn: HTMLButtonElement | null = fixture.nativeElement.querySelector('.banner-mic-btn');
    expect(micBtn?.getAttribute('aria-label')).toBe('Mute mic');
    expect(micBtn?.hasAttribute('aria-pressed')).toBe(false);
    expect(micBtn?.disabled).toBe(false);
    micBtn?.click();
    expect(micSpy).toHaveBeenCalledTimes(1);

    const leaveBtn: HTMLButtonElement | null =
      fixture.nativeElement.querySelector('.banner-leave-btn');
    leaveBtn?.click();
    expect(leaveSpy).toHaveBeenCalledTimes(1);

    const backBtn: HTMLButtonElement | null =
      fixture.nativeElement.querySelector('.banner-room-name');
    backBtn?.click();
    expect(backSpy).toHaveBeenCalledTimes(1);
  });

  it('keeps the existing room, mute and leave actions in the compact Chats player', () => {
    const fixture = TestBed.createComponent(InRoomBanner);
    fixture.componentRef.setInput('visible', true);
    fixture.componentRef.setInput('compact', true);
    fixture.componentRef.setInput('roomTitle', 'French Bistro');
    fixture.componentRef.setInput('hostUserId', 'host-id');
    fixture.componentRef.setInput('canPublish', true);
    fixture.componentRef.setInput('audioStatus', 'connected');
    fixture.detectChanges();

    const player: HTMLElement = fixture.nativeElement.querySelector('.inroom-banner-compact');
    expect(player.querySelector('.banner-host-btn')).toBeNull();
    expect(player.querySelector('.banner-room-name')?.getAttribute('aria-label')).toBe(
      'Back to room: French Bistro',
    );
    expect(player.querySelector('.banner-mic-btn')?.getAttribute('aria-label')).toBe('Unmute mic');
    expect(player.querySelector('.banner-leave-btn')?.getAttribute('aria-label')).toBe(
      'Leave room',
    );

    fixture.componentRef.setInput('micOn', true);
    fixture.detectChanges();

    expect(player.querySelector('.banner-mic-btn')?.getAttribute('aria-label')).toBe('Mute mic');
  });

  it('hides mic button for listeners and disables it when muted by host', () => {
    const fixture = TestBed.createComponent(InRoomBanner);
    fixture.componentRef.setInput('visible', true);
    fixture.componentRef.setInput('roomTitle', 'Spanish Cafe');
    fixture.componentRef.setInput('canPublish', false);
    fixture.componentRef.setInput('mutedByHost', false);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.banner-mic-btn')).toBeNull();

    fixture.componentRef.setInput('mutedByHost', true);
    fixture.detectChanges();
    const micBtn: HTMLButtonElement | null = fixture.nativeElement.querySelector('.banner-mic-btn');
    expect(micBtn?.disabled).toBe(true);
  });
});
