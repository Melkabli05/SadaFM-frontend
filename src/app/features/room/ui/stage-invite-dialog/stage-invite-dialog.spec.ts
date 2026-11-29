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

    const data: StageInviteDialogData = {
      initialInvite: baseInvite,
      invite,
      micError,
      actionError,
      checkingMic,
      onAccept,
      onDecline,
      ...overrides,
    };

    TestBed.configureTestingModule({
      imports: [StageInviteDialog],
      providers: [
        provideZonelessChangeDetection(),
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
    });

    const fixture = TestBed.createComponent(StageInviteDialog);
    fixture.detectChanges();
    return { fixture, invite, micError, actionError, checkingMic, onAccept, onDecline };
  }

  it('renders inviter identity, accessible heading/description, and invokes Accept/Decline callbacks', () => {
    const { fixture, onAccept, onDecline } = setup();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('#stageInviteTitle')?.textContent?.trim()).toBe(
      "You're invited to the stage",
    );
    expect(el.querySelector('.stage-invite-inviter')?.textContent?.trim()).toBe('Kenji');
    expect(el.querySelector('#stageInviteDesc')?.textContent).toContain('Evening Japanese Lounge');
    expect(el.querySelector('.stage-invite-avatar img')?.getAttribute('src')).toBe(
      'https://cdn.example.com/kenji.png',
    );

    const acceptBtn = el.querySelector('#acceptStageInviteBtn') as HTMLButtonElement;
    const declineBtn = el.querySelector('#declineStageInviteBtn') as HTMLButtonElement;
    expect(acceptBtn.hasAttribute('cdkfocusinitial')).toBe(true);

    acceptBtn.click();
    declineBtn.click();
    expect(onAccept).toHaveBeenCalledTimes(1);
    expect(onDecline).toHaveBeenCalledTimes(1);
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
    expect(acceptBtn.textContent).toContain('Joining stage…');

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

    micError.set('Microphone access is blocked. Allow microphone permission in your browser settings.');
    fixture.detectChanges();

    const alert = el.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('Microphone access is blocked');
  });

  it('omits countdown bar when expiresAt is absent and ticks down accurately when provided', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));

      // Without expiresAt -> no countdown progress bar is rendered
      const noTimer = setup();
      expect(
        (noTimer.fixture.nativeElement as HTMLElement).querySelector('.stage-invite-countdown'),
      ).toBeNull();
      noTimer.fixture.destroy();
      TestBed.resetTestingModule();

      // With expiresAt 30s in the future -> shows countdown and ticks down cleanly
      const expiresAt = '2026-01-01T00:00:30.000Z';
      const timedInvite: ActiveStageInvite = { ...baseInvite, expiresAt };
      const { fixture } = setup({
        initialInvite: timedInvite,
        invite: signal<ActiveStageInvite | null>(timedInvite),
      });
      const el = fixture.nativeElement as HTMLElement;

      expect(el.querySelector('.stage-invite-countdown')).not.toBeNull();
      expect(el.querySelector('.stage-invite-countdown-text')?.textContent?.trim()).toBe(
        'Expires in 30s',
      );
      expect(el.querySelector('mat-progress-bar')).not.toBeNull();

      vi.advanceTimersByTime(10_000);
      fixture.detectChanges();
      expect(el.querySelector('.stage-invite-countdown-text')?.textContent?.trim()).toBe(
        'Expires in 20s',
      );
      expect(fixture.componentInstance.countdownPercent()).toBeCloseTo((20 / 30) * 100, 0);

      vi.advanceTimersByTime(20_500);
      fixture.detectChanges();
      expect(el.querySelector('.stage-invite-countdown-text')?.textContent?.trim()).toBe(
        'Invitation expiring…',
      );
      expect(fixture.componentInstance.countdownPercent()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
