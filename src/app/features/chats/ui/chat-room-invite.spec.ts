import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { vi } from 'vitest';
import { VoiceRoomApi } from '../../room/data-access/voice-room-api';
import { ChatRoomInvite } from './chat-room-invite';

describe('ChatRoomInvite', () => {
  function setup() {
    const response = new Subject<void>();
    const inviteToRoom = vi.fn(() => response.asObservable());
    TestBed.configureTestingModule({
      imports: [ChatRoomInvite],
      providers: [{ provide: VoiceRoomApi, useValue: { inviteToRoom } }],
    });
    const fixture = TestBed.createComponent(ChatRoomInvite);
    fixture.componentRef.setInput('accountId', 'me');
    fixture.componentRef.setInput('roomId', 'room');
    fixture.componentRef.setInput('roomTitle', 'Language café');
    fixture.componentRef.setInput('participantId', 'peer');
    fixture.componentRef.setInput('participantName', 'Peer');
    fixture.detectChanges();
    return { fixture, inviteToRoom, response, component: fixture.componentInstance };
  }

  it('names the room on the trigger without sending just by opening the menu', () => {
    const { fixture, inviteToRoom } = setup();
    const trigger = fixture.nativeElement.querySelector('.invite-trigger') as HTMLButtonElement;
    expect(trigger.querySelector('.invite-label')?.textContent?.trim()).toBe('Invite to Language café');
    expect(trigger.getAttribute('aria-label')).toBe('Invite to Language café for Peer');
    trigger.click();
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

  it('exposes an inline retry state without claiming success', () => {
    const { component, response } = setup();
    component.invite();
    response.error(new Error('Unavailable'));
    expect(component.state()).toBe('failed');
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
