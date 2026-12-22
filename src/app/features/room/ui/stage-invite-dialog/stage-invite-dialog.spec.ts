import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { vi } from 'vitest';
import type { ActiveStageInvite } from '../../models/stage-request.model';
import { StageInviteDialog, type StageInviteDialogData } from './stage-invite-dialog';

describe('StageInviteDialog', () => {
  const baseInvite: ActiveStageInvite = {
    inviteId: 'room-1:u-1:1',
    roomId: 'room-1',
    roomTitle: 'Evening Japanese Lounge',
    inviterId: 'kenji',
    inviterLabel: 'Kenji',
    inviterAvatarUrl: 'https://cdn.example.com/kenji.png',
    inviterInitial: 'K',
    inviterChipClass: 'avatar-chip-blue',
    hasRaisedHand: false,
  };

  function setup(overrides?: Partial<StageInviteDialogData>) {
    const invite = signal<ActiveStageInvite | null>(baseInvite);
    const micError = signal<string | null>(null);
    const actionError = signal<string | null>(null);
    const checkingMic = signal(false);
    const onAccept = vi.fn();
    const onDecline = vi.fn();
    const onClose = vi.fn();

    const data: StageInviteDialogData = {
      initialInvite: baseInvite,
      invite,
      micError,
      actionError,
      checkingMic,
      onAccept,
      onDecline,
      onClose,
      ...overrides,
    };

    TestBed.configureTestingModule({
      imports: [StageInviteDialog],
      providers: [provideZonelessChangeDetection(), { provide: MAT_DIALOG_DATA, useValue: data }],
    });

    const fixture = TestBed.createComponent(StageInviteDialog);
    fixture.detectChanges();
    return { fixture, invite, micError, actionError, checkingMic, onAccept, onDecline, onClose };
  }

  it('renders inviter identity, accessible heading/description, and invokes Accept/Decline callbacks', () => {
    const { fixture, onAccept, onDecline } = setup();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('#stageInviteTitle')?.textContent?.trim()).toBe(
      'Kenji invited you to speak',
    );
    expect(el.querySelector('#stageInviteDesc')?.textContent?.trim()).toBe("You'll join muted.");
    expect(el.textContent).not.toContain('Evening Japanese Lounge');
    expect(el.textContent?.match(/Kenji/g)).toHaveLength(1);
    expect(el.querySelector('.stage-invite-avatar img')?.getAttribute('src')).toBe(
      'https://cdn.example.com/kenji.png',
    );

    const acceptBtn = el.querySelector('#acceptStageInviteBtn') as HTMLButtonElement;
    const declineBtn = el.querySelector('#declineStageInviteBtn') as HTMLButtonElement;
    const actions = el.querySelector('[role="group"][aria-label="Stage invitation actions"]');
    expect(actions?.contains(acceptBtn)).toBe(true);
    expect(actions?.contains(declineBtn)).toBe(true);
    expect(acceptBtn.classList.contains('expressive-press')).toBe(true);
    expect(acceptBtn.querySelector('mat-icon')?.getAttribute('aria-hidden')).toBe('true');
    expect(acceptBtn.querySelector('mat-icon')?.textContent?.trim()).toBe('mic');
    expect(declineBtn.classList.contains('is-low-emphasis')).toBe(true);
    expect(acceptBtn.hasAttribute('cdkfocusinitial')).toBe(true);

    acceptBtn.click();
    declineBtn.click();
    expect(onAccept).toHaveBeenCalledTimes(1);
    expect(onDecline).toHaveBeenCalledTimes(1);
  });

  it('uses a short neutral title when the sender was not identified', () => {
    const unknownSender = { ...baseInvite, inviterId: null, inviterLabel: 'Host or moderator' };
    const { fixture } = setup({
      initialInvite: unknownSender,
      invite: signal<ActiveStageInvite | null>(unknownSender),
    });
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('#stageInviteTitle')?.textContent?.trim()).toBe('Stage invitation');
    expect(el.textContent).not.toContain('Host or moderator');
  });

  it('disables both actions and updates button label while checking mic or accepting', () => {
    const { fixture, checkingMic, invite, onAccept, onDecline } = setup();
    const el = fixture.nativeElement as HTMLElement;

    checkingMic.set(true);
    fixture.detectChanges();

    const acceptBtn = el.querySelector('#acceptStageInviteBtn') as HTMLButtonElement;
    const declineBtn = el.querySelector('#declineStageInviteBtn') as HTMLButtonElement;
    expect(acceptBtn.disabled).toBe(true);
    expect(declineBtn.disabled).toBe(true);
    expect(acceptBtn.textContent).toContain('Joining…');

    acceptBtn.click();
    declineBtn.click();
    expect(onAccept).not.toHaveBeenCalled();
    expect(onDecline).not.toHaveBeenCalled();

    checkingMic.set(false);
    invite.set({ ...baseInvite, pending: 'decliningInvite' });
    fixture.detectChanges();
    expect(declineBtn.textContent).toContain('Declining…');
    expect(acceptBtn.disabled).toBe(true);
  });

  it('shows inline alert message when microphone permission is denied', () => {
    const { fixture, micError } = setup();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('[role="alert"]')).toBeNull();

    micError.set(
      'Microphone access is blocked. Allow microphone permission in your browser settings.',
    );
    fixture.detectChanges();

    const alert = el.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('Microphone access is blocked');
  });

  it('omits the timer when the server does not supply a valid deadline', () => {
    const { fixture, invite } = setup();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[role="timer"]')).toBeNull();

    invite.set({ ...baseInvite, expiresAt: 'not-a-date' });
    fixture.detectChanges();
    expect(el.querySelector('mat-progress-spinner')).toBeNull();
    expect((el.querySelector('#acceptStageInviteBtn') as HTMLButtonElement).disabled).toBe(false);
  });

  it('uses the existing deadline, highlights the last ten seconds and blocks expired joins', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
      const timedInvite = { ...baseInvite, expiresAt: '2026-01-01T00:00:30.000Z' };
      const { fixture, onAccept, onDecline, onClose } = setup({
        initialInvite: timedInvite,
        invite: signal<ActiveStageInvite | null>(timedInvite),
      });
      const el = fixture.nativeElement as HTMLElement;
      const accept = el.querySelector('#acceptStageInviteBtn') as HTMLButtonElement;
      const decline = el.querySelector('#declineStageInviteBtn') as HTMLButtonElement;
      const countdown = () => el.querySelector('[role="timer"]');

      expect(countdown()?.textContent?.trim()).toBe('0:30');
      expect(countdown()?.getAttribute('aria-label')).toBe('30 seconds left');
      expect(countdown()?.closest('.stage-invite-timepiece')).not.toBeNull();
      expect(countdown()?.closest('[aria-hidden="true"]')).toBeNull();
      expect(countdown()?.getAttribute('aria-live')).toBe('off');
      const ring = el.querySelector('mat-progress-spinner') as HTMLElement;
      expect(ring.style.width).toBe('80px');
      expect(el.querySelector('mat-progress-spinner')?.getAttribute('aria-valuenow')).toBe('50');
      expect(
        el.querySelector('mat-progress-spinner')?.closest('[aria-hidden="true"]'),
      ).not.toBeNull();

      vi.advanceTimersByTime(20_000);
      fixture.detectChanges();
      expect(countdown()?.textContent?.trim()).toBe('0:10');
      expect(!!countdown()?.closest('.stage-invite-ending-soon')).toBe(true);
      expect(fixture.componentInstance.countdownPercent()).toBeCloseTo((10 / 60) * 100);

      vi.advanceTimersByTime(10_000);
      fixture.detectChanges();
      expect(countdown()).toBeNull();
      expect(el.querySelector('[role="status"]')?.textContent?.trim()).toBe('Invitation expired.');
      expect(accept.disabled).toBe(true);
      fixture.componentInstance.accept();
      decline.click();
      expect(onAccept).not.toHaveBeenCalled();
      expect(onDecline).not.toHaveBeenCalled();
      expect(onClose).toHaveBeenCalledOnce();
      fixture.destroy();
    } finally {
      vi.useRealTimers();
    }
  });
});
