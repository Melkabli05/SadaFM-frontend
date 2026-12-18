import { HttpErrorResponse } from '@angular/common/http';
import { inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_BOTTOM_SHEET_DATA, MatBottomSheetRef } from '@angular/material/bottom-sheet';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import type { UserSummaryResponse } from '../../../../core/auth/auth.models';
import { UsersApi } from '../../../../core/auth/users-api';
import { ToastNotifier } from '../../../../core/services/toast-notifier';
import { VoiceRoomApi } from '../../data-access/voice-room-api';
import { RoomInviteSuggestions } from '../../services/room-invite-suggestions';
import { RoomInviteDialog } from './room-invite-dialog';

describe('RoomInviteDialog eligibility', () => {
  const people = [
    { id: 'alice', displayName: 'Alice', username: 'alice', nativeLanguage: 'en' },
    { id: 'bob', displayName: 'Bob', username: 'bob', nativeLanguage: 'en' },
  ];

  async function setup(denied = true, mobile = false, status = 403) {
    const dismiss = vi.fn();
    let ids = ['alice'];
    const roomInviteCandidates = vi.fn((): import('rxjs').Observable<readonly string[]> => of(ids));
    const followingPage = vi.fn(() => of(people));
    const inviteToRoom = vi.fn(() =>
      denied ? throwError(() => new HttpErrorResponse({
          status,
          error: status === 429
            ? { type: 'urn:SadaFM:live-communication:problem:room-invitation-already-sent' }
            : null,
        })) : of(undefined),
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
        RoomInviteSuggestions,
        { provide: MatBottomSheetRef, useValue: mobile ? { dismiss } : null },
        {
          provide: mobile ? MAT_BOTTOM_SHEET_DATA : MAT_DIALOG_DATA,
          useFactory: () => ({
            suggestions: inject(RoomInviteSuggestions),
            roomId: 'room',
            roomTitle: 'Café',
            practiseLang: 'English',
            currentUserId: 'me',
            excludedUserIds: new Set<string>(),
            confirmedInvites: signal<ReadonlyMap<string, UserSummaryResponse>>(new Map()),
            onCopyLink: vi.fn(),
            onShareLink: vi.fn(),
          }),
        },
        {
          provide: UsersApi,
          useValue: { followingPage, searchResource: () => resource },
        },
        { provide: VoiceRoomApi, useValue: { roomInviteCandidates, inviteToRoom } },
        { provide: ToastNotifier, useValue: toast },
      ],
    });
    const suggestions = TestBed.inject(RoomInviteSuggestions);
    suggestions.open('room', 'me');
    const fixture = TestBed.createComponent(RoomInviteDialog);
    fixture.detectChanges();
    await fixture.whenStable();
    return {
      fixture,
      dismiss,
      roomInviteCandidates,
      followingPage,
      suggestions,
      inviteToRoom,
      toast,
      reopen: () => {
        suggestions.open('room', 'me');
        const next = TestBed.createComponent(RoomInviteDialog);
        next.detectChanges();
        return next;
      },
      setEligible: (next: string[]) => {
        ids = next;
      },
    };
  }

  it('uses bottom sheet data and dismisses from its close button', async () => {
    const { fixture, dismiss, inviteToRoom } = await setup(false, true);
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('Invite people');
    expect(element.textContent).toContain('Café');
    element.querySelector<HTMLButtonElement>('button[aria-label="Close invite people"]')?.click();
    expect(dismiss).toHaveBeenCalledOnce();
    expect(inviteToRoom).not.toHaveBeenCalled();
  });

  it('keeps a duplicate response as already invited instead of retrying', async () => {
    const { fixture, inviteToRoom, toast } = await setup(true, false, 429);
    const component = fixture.componentInstance;
    const person = component.visiblePeople()[0]!;
    component.invite(person);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(component.isInvited(person.id)).toBe(true);
    expect(component.failureLabel(person.id)).toBeNull();
    expect(toast.show).toHaveBeenCalledWith('Alice is already invited.');
    component.invite(person);
    expect(inviteToRoom).toHaveBeenCalledOnce();
  });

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

  it('keeps the confirmed person at the top of the same list after closing and reopening', async () => {
    const { fixture, inviteToRoom, roomInviteCandidates, followingPage, reopen, setEligible } =
      await setup(false);
    const person = fixture.componentInstance.visiblePeople()[0]!;
    fixture.componentInstance.invite(person);
    fixture.detectChanges();
    await fixture.whenStable();

    fixture.destroy();
    const reopened = reopen();
    await reopened.whenStable();
    expect(followingPage).toHaveBeenCalledTimes(1);
    expect(roomInviteCandidates).toHaveBeenCalledTimes(1);
    expect(reopened.componentInstance.visiblePeople().map(({ id }) => id)).toEqual(['alice']);
    setEligible(['bob']); // The backend excludes room invites already sent.
    reopened.componentInstance.refreshEligibility();
    reopened.detectChanges();
    await reopened.whenStable();
    expect(reopened.componentInstance.visiblePeople().map(({ id }) => id)).toEqual([
      'alice',
      'bob',
    ]);
    const host: HTMLElement = reopened.nativeElement;
    expect(host.querySelectorAll('.room-invite-people')).toHaveLength(1);
    const rows = host.querySelectorAll('.room-invite-person');
    expect(rows[0]?.textContent).toContain('Alice');
    expect(rows[0]?.textContent).toContain('Invited');
    expect(rows[1]?.textContent).toContain('Bob');
    reopened.componentInstance.invite(person);
    expect(inviteToRoom).toHaveBeenCalledTimes(1);

    setEligible([]);
    reopened.componentInstance.refreshEligibility();
    reopened.detectChanges();
    await reopened.whenStable();
    expect(reopened.componentInstance.visiblePeople().map(({ id }) => id)).toEqual(['alice']);
  });

  it('shows stale results during one background refresh and does not send from the stale list', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(10_000);
    try {
      const { fixture, followingPage, roomInviteCandidates, inviteToRoom, reopen } =
        await setup(false);
      fixture.destroy();
      now.mockReturnValue(31_000);
      const response = new Subject<readonly string[]>();
      roomInviteCandidates.mockReturnValueOnce(response.asObservable());

      const first = reopen();
      expect(first.componentInstance.visiblePeople().map(({ id }) => id)).toEqual(['alice']);
      expect(first.componentInstance.checkingSuggestions()).toBe(true);
      first.componentInstance.invite(people[0]!);
      expect(inviteToRoom).not.toHaveBeenCalled();
      first.destroy();

      const second = reopen();
      expect(second.componentInstance.visiblePeople().map(({ id }) => id)).toEqual(['alice']);
      expect(followingPage).toHaveBeenCalledTimes(2);
      expect(roomInviteCandidates).toHaveBeenCalledTimes(2);
      response.next(['bob']);
      response.complete();
      await second.whenStable();
      expect(second.componentInstance.visiblePeople().map(({ id }) => id)).toEqual(['bob']);
      expect(second.componentInstance.checkingSuggestions()).toBe(false);
    } finally {
      now.mockRestore();
    }
  });

  it('discards the cached list when the room or account changes', async () => {
    const { fixture, suggestions, followingPage, roomInviteCandidates } = await setup();
    expect(fixture.componentInstance.visiblePeople()).toHaveLength(1);
    suggestions.clearIfOutside('room', 'another-account');
    expect(fixture.componentInstance.visiblePeople()).toEqual([]);
    suggestions.open('another-room', 'another-account');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(followingPage).toHaveBeenLastCalledWith('another-account', 30);
    expect(roomInviteCandidates).toHaveBeenLastCalledWith('another-room', ['alice', 'bob']);
    expect(fixture.componentInstance.visiblePeople()).toEqual([]);
  });

  it('removes a refused recipient without disclosing their preferences', async () => {
    const { fixture, inviteToRoom, toast, reopen } = await setup();
    const component = fixture.componentInstance;
    const person = component.visiblePeople()[0]!;
    component.invite(person);
    expect(component.visiblePeople()).toEqual([]);
    expect(toast.show).toHaveBeenCalledExactlyOnceWith('Can’t invite this person.');
    component.invite(person);
    expect(inviteToRoom).toHaveBeenCalledTimes(1);
    fixture.destroy();
    expect(reopen().componentInstance.visiblePeople()).toEqual([]);
  });
});

