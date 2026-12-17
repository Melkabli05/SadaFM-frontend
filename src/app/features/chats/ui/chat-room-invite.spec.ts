import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { vi } from 'vitest';
import { VoiceRoomApi } from '../../room/data-access/voice-room-api';
import { ChatRoomInvite } from './chat-room-invite';

describe('ChatRoomInvite', () => {
  function setup() {
    const response = new Subject<void>();
    const inviteToRoom = vi.fn(() => response.asObservable());
    const inviteResponses: Subject<void>[] = [];
    const inviteToChat = vi.fn<(room: string, participant: string, conversation: string, clientMessageId: string) => ReturnType<Subject<void>['asObservable']>>(() => {
      const next = new Subject<void>();
      inviteResponses.push(next);
      return next.asObservable();
    });
    TestBed.configureTestingModule({
      imports: [ChatRoomInvite],
      providers: [{ provide: VoiceRoomApi, useValue: { inviteToRoom, inviteToChat } }],
    });
    const fixture = TestBed.createComponent(ChatRoomInvite);
    fixture.componentRef.setInput('accountId', 'me');
    fixture.componentRef.setInput('roomId', 'room');
    fixture.componentRef.setInput('roomTitle', 'Language café');
    fixture.componentRef.setInput('roomLanguage', 'English');
    fixture.componentRef.setInput('participantId', 'peer');
    fixture.componentRef.setInput('participantName', 'Peer');
    fixture.detectChanges();
    return { fixture, inviteToRoom, inviteToChat, inviteResponses, response, component: fixture.componentInstance };
  }

  it('previews the room and recipient without sending just by opening the dialog', () => {
    const { fixture, inviteToRoom } = setup();
    const trigger = fixture.nativeElement.querySelector('.invite-trigger') as HTMLButtonElement;
    expect(trigger.querySelector('.invite-label')?.textContent?.trim()).toBe('Invite to Language café');
    expect(trigger.getAttribute('aria-label')).toBe('Invite to Language café for Peer');
    trigger.click();
    fixture.detectChanges();
    const preview = document.querySelector('mat-dialog-container .room-preview');
    expect(preview?.textContent).toContain('Language café');
    expect(preview?.textContent).toContain('English');
    expect(inviteToRoom).not.toHaveBeenCalled();
  });

  it('uses the existing invite endpoint exactly once while pending or sent', () => {
    const { component, inviteToRoom, response } = setup();
    component.invite();
    component.invite();
    expect(inviteToRoom).toHaveBeenCalledExactlyOnceWith('room', 'peer');
    expect(component.state()).toBe('sending');
    response.next();
    response.complete();
    expect(component.state()).toBe('sent');
    expect(component.inviteLabel()).toBe('Invite requested');
    component.invite();
    expect(inviteToRoom).toHaveBeenCalledTimes(1);
  });

  it('ignores a stale response after changing conversations', () => {
    const { fixture, component, response } = setup();
    component.invite();
    fixture.componentRef.setInput('participantId', 'another');
    fixture.detectChanges();
    response.next();
    expect(component.state()).toBe('idle');
  });

  it('shows a neutral refusal without retry when the invite is not permitted', () => {
    const { component, inviteToRoom, response } = setup();
    component.invite();
    response.error(new HttpErrorResponse({ status: 403 }));
    expect(component.state()).toBe('unavailable');
    expect(component.announcement()).toBe('Can’t invite this person.');
    component.invite();
    expect(inviteToRoom).toHaveBeenCalledTimes(1);
  });

  it('distinguishes uncertain delivery from a rejected request', () => {
    const { component, response } = setup();
    component.invite();
    response.error(new HttpErrorResponse({ status: 503 }));
    expect(component.state()).toBe('unknown');
    expect(component.inviteLabel()).toBe('Invite unconfirmed');
  });

  it('keeps one persistent invite id across uncertain retries, without falling back to alerts', () => {
    const { fixture, component, inviteToRoom, inviteToChat, inviteResponses } = setup();
    fixture.componentRef.setInput('persistent', true);
    fixture.componentRef.setInput('conversationId', 'thread');
    fixture.detectChanges();
    component.invite();
    component.invite();
    const args = inviteToChat.mock.calls[0]!;
    expect(args.slice(0, 3)).toEqual(['room', 'peer', 'thread']);
    expect(inviteToChat).toHaveBeenCalledTimes(1);
    inviteResponses[0]!.error(new HttpErrorResponse({ status: 503 }));
    expect(component.state()).toBe('unknown');
    component.invite();
    expect(inviteToChat.mock.calls[1]).toEqual(args);
    inviteResponses[1]!.error(new HttpErrorResponse({ status: 404 }));
    expect(component.state()).toBe('unknown');
    expect(inviteToRoom).not.toHaveBeenCalled();

    // A persisted chat-history update can settle an ambiguous acknowledgement.
    fixture.componentRef.setInput('confirmedClientIds', new Set([args[3]]));
    fixture.detectChanges();
    expect(component.state()).toBe('sent');
    expect(component.inviteLabel()).toBe('Invitation sent');
  });

  it('does not send when persistent capability has no conversation', () => {
    const { fixture, component, inviteToRoom, inviteToChat } = setup();
    fixture.componentRef.setInput('persistent', true);
    fixture.detectChanges();
    component.invite();
    expect(inviteToRoom).not.toHaveBeenCalled();
    expect(inviteToChat).not.toHaveBeenCalled();
  });

  it('does not send when offline or targeting the signed-in user', () => {
    const { fixture, component, inviteToRoom } = setup();
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();
    component.invite();
    fixture.componentRef.setInput('disabled', false);
    fixture.componentRef.setInput('participantId', 'me');
    fixture.detectChanges();
    component.invite();
    expect(inviteToRoom).not.toHaveBeenCalled();
  });
});
