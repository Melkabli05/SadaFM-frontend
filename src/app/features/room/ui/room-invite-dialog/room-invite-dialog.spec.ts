import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { UsersApi } from '../../../../core/auth/users-api';
import { ToastNotifier } from '../../../../core/services/toast-notifier';
import { VoiceRoomApi } from '../../data-access/voice-room-api';
import { RoomInviteDialog } from './room-invite-dialog';

describe('RoomInviteDialog eligibility', () => {
  const people = [
    { id: 'alice', displayName: 'Alice', username: 'alice', nativeLanguage: 'en' },
    { id: 'bob', displayName: 'Bob', username: 'bob', nativeLanguage: 'en' },
  ];

  async function setup(denied = true) {
    let ids = ['alice'];
    const roomInviteCandidates = vi.fn(() => of(ids));
    const inviteToRoom = vi.fn(() =>
      denied ? throwError(() => new HttpErrorResponse({ status: 403 })) : of(undefined),
    );
    const toast = { show: vi.fn() };
    const resource = {
      hasValue: () => true,
      value: () => people,
      error: () => undefined,
      status: () => 'resolved',
      reload: vi.fn(),
    };
    TestBed.configureTestingModule({
      imports: [RoomInviteDialog],
      providers: [
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            roomId: 'room',
            roomTitle: 'Café',
            practiseLang: 'English',
            currentUserId: 'me',
            excludedUserIds: new Set<string>(),
            onCopyLink: vi.fn(),
            onShareLink: vi.fn(),
          },
        },
        {
          provide: UsersApi,
          useValue: { connectionsResource: () => resource, searchResource: () => resource },
        },
        { provide: VoiceRoomApi, useValue: { roomInviteCandidates, inviteToRoom } },
        { provide: ToastNotifier, useValue: toast },
      ],
    });
    const fixture = TestBed.createComponent(RoomInviteDialog);
    fixture.detectChanges();
    await fixture.whenStable();
    return {
      fixture,
      roomInviteCandidates,
      inviteToRoom,
      toast,
      setEligible: (next: string[]) => {
        ids = next;
      },
    };
  }

  it('only shows server-approved people and hides those removed on refresh', async () => {
    const { fixture, roomInviteCandidates, setEligible } = await setup();
    const component = fixture.componentInstance;
    expect(roomInviteCandidates).toHaveBeenCalledExactlyOnceWith('room', ['alice', 'bob']);
    expect(component.visiblePeople().map(({ id }) => id)).toEqual(['alice']);
    setEligible(['bob']);
    component.refreshEligibility();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(component.visiblePeople().map(({ id }) => id)).toEqual(['bob']);
  });

  it('keeps the confirmed recipient at the top even when the eligibility refresh excludes them', async () => {
    const { fixture, inviteToRoom, setEligible } = await setup(false);
    const component = fixture.componentInstance;
    const person = component.visiblePeople()[0]!;
    component.invite(person);
    fixture.detectChanges();
    await fixture.whenStable();
    const confirmed: HTMLElement = fixture.nativeElement.querySelector('.room-invite-confirmed');
    expect(confirmed.textContent).toContain('Alice');
    expect(confirmed.textContent).toContain('Invited');
    expect(component.visiblePeople()).toEqual([]);

    setEligible(['bob']);
    component.refreshEligibility();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(component.invitedPeople().map(({ id }) => id)).toEqual(['alice']);
    expect(component.visiblePeople().map(({ id }) => id)).toEqual(['bob']);
    component.invite(person);
    expect(inviteToRoom).toHaveBeenCalledTimes(1);
  });

  it('removes a refused recipient without disclosing their preferences', async () => {
    const { fixture, inviteToRoom, toast } = await setup();
    const component = fixture.componentInstance;
    const person = component.visiblePeople()[0]!;
    component.invite(person);
    expect(component.visiblePeople()).toEqual([]);
    expect(toast.show).toHaveBeenCalledExactlyOnceWith('Can’t invite this person.');
    component.invite(person);
    expect(inviteToRoom).toHaveBeenCalledTimes(1);
  });
});
