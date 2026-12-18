import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ChatRoomInvite } from './chat-room-invite';

describe('ChatRoomInvite', () => {
  function setup() {
    TestBed.configureTestingModule({ imports: [ChatRoomInvite] });
    const fixture = TestBed.createComponent(ChatRoomInvite);
    fixture.componentRef.setInput('scopeKey', 'room:peer');
    fixture.componentRef.setInput('state', 'idle');
    fixture.componentRef.setInput('roomTitle', 'Language café');
    fixture.componentRef.setInput('roomLanguage', 'English');
    fixture.componentRef.setInput('participantName', 'Peer');
    const send = vi.fn();
    fixture.componentInstance.sendRequested.subscribe(send);
    fixture.detectChanges();
    const trigger = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '.invite-trigger',
    )!;
    const open = () => {
      trigger.click();
      fixture.detectChanges();
      return document.querySelector<HTMLElement>('mat-dialog-container')!;
    };
    return { fixture, trigger, open, send };
  }

  it('previews the room and recipient without sending on open', () => {
    const { trigger, open, send } = setup();
    expect(trigger.getAttribute('aria-label')).toBe('Invite to Language café for Peer');
    expect(trigger.querySelector('.app-button-label')?.textContent?.trim()).toBe('Invite');
    expect(trigger.closest('app-button')?.classList.contains('is-compact')).toBe(true);
    expect(open().querySelector('.room-preview')?.textContent).toContain('English');
    expect(send).not.toHaveBeenCalled();
  });

  it('only emits when explicitly confirmed and does not emit while sending', () => {
    const { fixture, open, send } = setup();
    const preview = open();
    const confirm = preview.querySelector<HTMLButtonElement>(
      'app-button[variant="primary"] button',
    )!;
    confirm.click();
    expect(send).toHaveBeenCalledOnce();

    fixture.componentRef.setInput('state', 'sending');
    fixture.detectChanges();
    expect(confirm.disabled).toBe(true);
    confirm.click();
    expect(send).toHaveBeenCalledOnce();
  });

  it('shows a neutral refusal with no submit action', () => {
    const { fixture, open, send } = setup();
    fixture.componentRef.setInput('state', 'unavailable');
    fixture.detectChanges();
    const preview = open();
    expect(preview.querySelector('[role="alert"]')?.textContent).toContain(
      'Can’t invite this person.',
    );
    expect(preview.querySelector('app-button[variant="primary"]')).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });

  it.each([true, false])('shows the right uncertain retry for persistent=%s', (persistent) => {
    const { fixture, open } = setup();
    fixture.componentRef.setInput('state', 'unknown');
    fixture.componentRef.setInput('persistent', persistent);
    fixture.detectChanges();
    const preview = open();
    expect(preview.querySelector('[role="alert"]')?.textContent).toContain(
      persistent ? 'same invitation ID' : 'may create another alert',
    );
    expect(preview.querySelector('app-button[variant="primary"] button')?.textContent).toContain(
      persistent ? 'Retry' : 'Send again',
    );
  });

  it('blocks a stale confirmation immediately when the invitation scope changes', () => {
    const { fixture, open, send } = setup();
    const preview = open();
    const confirm = preview.querySelector<HTMLButtonElement>(
      'app-button[variant="primary"] button',
    )!;
    fixture.componentRef.setInput('scopeKey', 'other-room:peer');
    confirm.click();
    expect(send).not.toHaveBeenCalled();
  });

  it('closes an open preview when a realtime update confirms the invitation', async () => {
    const { fixture, trigger, open, send } = setup();
    open();
    fixture.componentRef.setInput('persistent', true);
    fixture.componentRef.setInput('state', 'sent');
    fixture.detectChanges();
    await vi.waitFor(() => expect(document.querySelector('mat-dialog-container')).toBeNull());
    expect(trigger.getAttribute('aria-label')).toBe('Invitation sent for Peer');
    expect(send).not.toHaveBeenCalled();
  });

  it('confirms an existing invite without saying it was sent in this chat', async () => {
    const { fixture, trigger, open, send } = setup();
    open();
    fixture.componentRef.setInput('persistent', true);
    fixture.componentRef.setInput('state', 'already');
    fixture.detectChanges();
    await vi.waitFor(() => expect(document.querySelector('mat-dialog-container')).toBeNull());
    expect(trigger.getAttribute('aria-label')).toBe('Already invited for Peer');
    expect(send).not.toHaveBeenCalled();
  });

  it('does not let disabled users open the dialog', () => {
    const { fixture, trigger, send } = setup();
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();
    trigger.click();
    expect(document.querySelector('mat-dialog-container')).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });
});
