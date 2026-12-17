import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import type { RoomInvitationStatus } from '../../../rooms/data-access/room-availability-feed';
import { ChatInvitationMessage } from './chat-invitation-message';

function render(status: RoomInvitationStatus) {
  const fixture = TestBed.createComponent(ChatInvitationMessage);
  fixture.componentRef.setInput('title', 'Practise English');
  fixture.componentRef.setInput('language', 'English');
  fixture.componentRef.setInput('status', status);
  fixture.detectChanges();
  const host = fixture.nativeElement as HTMLElement;
  return { fixture, host, button: () => host.querySelector('button') };
}

describe('ChatInvitationMessage', () => {
  it('keeps one action and changes from checking to join to return without replacing the card', () => {
    const { fixture, host, button } = render('checking');
    const action = vi.fn();
    fixture.componentInstance.action.subscribe(action);
    const title = host.querySelector('.title');
    expect(title?.textContent).toBe('Practise English');
    expect(host.textContent).toContain('English');
    expect(host.textContent).toContain('Checking room…');
    expect(button()).toBeNull();

    fixture.componentRef.setInput('status', 'available');
    fixture.detectChanges();
    expect(host.querySelector('.title')).toBe(title);
    expect(host.textContent).toContain('Live now');
    expect(button()?.textContent).toContain('Join room');
    button()?.click();
    expect(action).toHaveBeenCalledTimes(1);

    fixture.componentRef.setInput('returning', true);
    fixture.detectChanges();
    expect(button()?.textContent).toContain('Return to room');
  });

  it('offers a quiet check after failure and keeps the invitation when it is unavailable', () => {
    const { fixture, host, button } = render('unknown');
    const action = vi.fn();
    fixture.componentInstance.action.subscribe(action);
    expect(button()?.textContent).toContain('Check room');
    expect(button()?.classList.contains('is-primary')).toBe(false);
    button()?.focus();
    button()?.click();
    expect(action).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(host);

    fixture.componentRef.setInput('status', 'unavailable');
    fixture.detectChanges();
    expect(host.textContent).toContain('Practise English');
    expect(host.textContent).toContain('No longer available');
    expect(host.textContent).not.toContain('Room ended');
    expect(button()).toBeNull();
  });

  it('keeps returning available without waiting for the feed', () => {
    const { fixture, host, button } = render('checking');
    fixture.componentRef.setInput('returning', true);
    fixture.detectChanges();
    expect(host.textContent).toContain('In this room');
    expect(button()?.textContent).toContain('Return to room');
  });

  it('uses explicit switch copy and ignores activation while opening', () => {
    const { fixture, host, button } = render('available');
    const action = vi.fn();
    fixture.componentInstance.action.subscribe(action);
    fixture.componentRef.setInput('switching', true);
    fixture.detectChanges();
    expect(button()?.textContent).toContain('Switch rooms');

    fixture.componentRef.setInput('opening', true);
    fixture.componentRef.setInput('status', 'checking');
    fixture.detectChanges();
    expect(button()?.disabled).toBe(true);
    expect(button()?.textContent).toContain('Joining room…');
    expect(host.querySelector('[role=status]')?.textContent).toContain('Joining room…');
    button()?.click();
    expect(action).not.toHaveBeenCalled();

    fixture.componentRef.setInput('opening', false);
    fixture.componentRef.setInput('status', 'available');
    fixture.componentRef.setInput('navigationFailed', true);
    fixture.detectChanges();
    expect(button()?.disabled).toBe(false);
    expect(host.textContent).toContain('Couldn’t open the room.');
  });

  it.each(['offline', 'pending'] as const)('does not offer an action while %s', (status) => {
    expect(render(status).button()).toBeNull();
  });
});
