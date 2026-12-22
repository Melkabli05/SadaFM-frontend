import { BreakpointObserver } from '@angular/cdk/layout';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { of } from 'rxjs';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { RoomToolbar } from './room-toolbar';

describe('RoomToolbar', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RoomToolbar],
      providers: [
        provideZonelessChangeDetection(),
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      ],
    }).compileComponents();
  });

  it('leaves directly from the header when the listener is not on stage', () => {
    const fixture = TestBed.createComponent(RoomToolbar);
    fixture.componentRef.setInput('canLeaveQuietly', true);
    const leave = vi.fn();
    fixture.componentInstance.leaveQuietly.subscribe(leave);
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('#leaveRoomBtn') as HTMLButtonElement;
    expect(button?.getAttribute('aria-label')).toBe('Leave room');
    button.click();
    expect(leave).toHaveBeenCalledOnce();
  });

  it('offers both exit actions in the header menu on a narrow phone', () => {
    TestBed.overrideProvider(BreakpointObserver, {
      useValue: { observe: () => of({ matches: true }), isMatched: () => true },
    });
    const fixture = TestBed.createComponent(RoomToolbar);
    fixture.componentRef.setInput('canLeaveStage', true);
    fixture.componentRef.setInput('canLeaveQuietly', true);
    const leaveStage = vi.fn();
    fixture.componentInstance.leaveStage.subscribe(leaveStage);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#leaveRoomBtn, #leaveMenuBtn')).toBeNull();
    fixture.nativeElement.querySelector('#roomMoreBtn').click();
    fixture.detectChanges();
    expect(document.querySelector('#leaveQuietlyMenuItem')?.textContent).toContain('Leave room');
    expect(document.querySelector('#roomEndMenuItem')).toBeNull();
    (document.querySelector('#leaveStageMenuItem') as HTMLButtonElement).click();
    expect(leaveStage).toHaveBeenCalledOnce();
  });

  it('keeps ending the room separate from a host leaving quietly', () => {
    const fixture = TestBed.createComponent(RoomToolbar);
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('canLeaveQuietly', false);
    const end = vi.fn();
    fixture.componentInstance.openEndRoom.subscribe(end);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#leaveRoomBtn')).toBeNull();
    fixture.nativeElement.querySelector('#roomMoreBtn').click();
    fixture.detectChanges();
    expect(document.querySelector('#leaveQuietlyMenuItem,#leaveStageMenuItem')).toBeNull();
    (document.querySelector('#roomEndMenuItem') as HTMLButtonElement).click();
    expect(end).toHaveBeenCalledOnce();
  });

  it('keeps audio status announcements available across connection changes', () => {
    const fixture = TestBed.createComponent(RoomToolbar);
    fixture.componentRef.setInput('roomTitle', 'English practice');
    fixture.componentRef.setInput('practiseLang', 'English');
    fixture.componentRef.setInput('peopleCount', 1);
    fixture.detectChanges();
    const status = fixture.nativeElement.querySelector('#roomAudioAnnouncement') as HTMLElement;
    const back = fixture.nativeElement.querySelector(
      'button[aria-label="Back to rooms"]',
    ) as HTMLButtonElement;
    back.focus();

    for (const [state, message] of [
      ['reconnecting', 'Reconnecting audio'],
      ['connected', 'Audio connected'],
      ['failed', 'Audio connection lost'],
    ] as const) {
      fixture.componentRef.setInput('audioStatus', state);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('#roomAudioAnnouncement')).toBe(status);
      expect(status.textContent).toContain(message);
      expect(fixture.nativeElement.querySelector('.room-live-dot')).toBeNull();
      expect(fixture.nativeElement.querySelector('#inviteRoomBtn')).not.toBeNull();
      expect(document.activeElement).toBe(back);
    }
  });

  it('should render compact room title, metadata, and emit backToRooms', () => {
    const fixture = TestBed.createComponent(RoomToolbar);
    fixture.componentRef.setInput('roomTitle', 'Evening English Café');
    fixture.componentRef.setInput('practiseLang', 'English');
    fixture.componentRef.setInput('peopleCount', 11);
    const spy = vi.fn();
    fixture.componentInstance.backToRooms.subscribe(spy);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#roomTitle')?.textContent).toContain(
      'Evening English Café',
    );
    expect(fixture.nativeElement.querySelector('#peopleStat')?.textContent).toContain('11');

    const backBtn: HTMLButtonElement | null = fixture.nativeElement.querySelector(
      'button[aria-label="Back to rooms"]',
    );
    backBtn?.click();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('hides the moderation queue in the header when no requests are pending', () => {
    const fixture = TestBed.createComponent(RoomToolbar);
    fixture.componentRef.setInput('canModerate', true);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#modQueueBtn')).toBeNull();
  });

  it('should render raised hand requests with profile preview and emit profile, approve, and dismiss events', () => {
    const fixture = TestBed.createComponent(RoomToolbar);
    fixture.componentRef.setInput('roomTitle', 'Evening English Café');
    fixture.componentRef.setInput('practiseLang', 'English');
    fixture.componentRef.setInput('peopleCount', 11);
    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('pendingRequests', [
      {
        id: 'u-2',
        name: 'Amina',
        initial: 'A',
        avatarUrl: 'https://cdn.example.com/amina.png',
        chipClass: 'avatar-chip-green',
        position: 1,
        stageRequest: { kind: 'handRaised', queuePosition: 1 },
      },
    ]);
    const viewSpy = vi.fn();
    const approveSpy = vi.fn();
    const dismissSpy = vi.fn();
    fixture.componentInstance.viewRequestProfile.subscribe(viewSpy);
    fixture.componentInstance.approveRequest.subscribe(approveSpy);
    fixture.componentInstance.dismissRequest.subscribe(dismissSpy);
    fixture.detectChanges();

    const queueBtn = fixture.nativeElement.querySelector('#modQueueBtn') as HTMLButtonElement;
    expect(queueBtn.classList.contains('is-has-requests')).toBe(true);
    expect(fixture.nativeElement.querySelector('#pendingReqBadge')?.textContent?.trim()).toBe('1');

    queueBtn.click();
    fixture.detectChanges();

    const profileBtn = document.querySelector('.mod-req-user') as HTMLButtonElement | null;
    expect(profileBtn?.textContent).toContain('Amina');
    expect(profileBtn?.textContent).toContain('#1 in queue');
    expect(profileBtn?.querySelector('img')?.getAttribute('src')).toBe(
      'https://cdn.example.com/amina.png',
    );

    const approveBtn = document.querySelector('.mod-req-btn.is-approve') as HTMLButtonElement;
    const dismissBtn = document.querySelector('.mod-req-btn.is-reject') as HTMLButtonElement;
    expect(profileBtn?.getAttribute('role')).toBe('menuitem');
    expect(approveBtn.getAttribute('role')).toBe('menuitem');
    expect(dismissBtn.getAttribute('role')).toBe('menuitem');
    expect(approveBtn.getAttribute('aria-label')).toBe('Accept Amina onto stage');
    expect(dismissBtn.getAttribute('aria-label')).toBe("Decline Amina's raised hand");
    expect(approveBtn.textContent).not.toContain('mail');
    approveBtn.click();
    dismissBtn.click();
    profileBtn?.click();

    expect(approveSpy).toHaveBeenCalledWith('u-2');
    expect(dismissSpy).toHaveBeenCalledWith('u-2');
    expect(viewSpy).toHaveBeenCalledWith('u-2');

    fixture.componentRef.setInput('pendingRequests', []);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#modQueueBtn')).toBeNull();
  });

  it('should disable Accept and explain why when stage is full while keeping Decline enabled', () => {
    const fixture = TestBed.createComponent(RoomToolbar);
    fixture.componentRef.setInput('roomTitle', 'Evening English Café');
    fixture.componentRef.setInput('practiseLang', 'English');
    fixture.componentRef.setInput('peopleCount', 11);
    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('isStageFull', true);
    fixture.componentRef.setInput('pendingRequests', [
      {
        id: 'u-2',
        name: 'Amina',
        initial: 'A',
        avatarUrl: null,
        chipClass: 'avatar-chip-green',
        position: 1,
        stageRequest: { kind: 'handRaised', queuePosition: 1 },
      },
    ]);
    fixture.detectChanges();

    const queueBtn = fixture.nativeElement.querySelector('#modQueueBtn') as HTMLButtonElement;
    queueBtn.click();
    fixture.detectChanges();

    expect(document.querySelector('.mod-menu-stage-full')?.textContent).toContain(
      'Stage is full — move a speaker off stage first.',
    );
    const approveBtn = document.querySelector('.mod-req-btn.is-approve') as HTMLButtonElement;
    const rejectBtn = document.querySelector('.mod-req-btn.is-reject') as HTMLButtonElement;
    expect(approveBtn.disabled).toBe(true);
    expect(rejectBtn.disabled).toBe(false);
  });

  it('should allow host to accept a raised hand even when a stage invite is already pending', () => {
    const fixture = TestBed.createComponent(RoomToolbar);
    fixture.componentRef.setInput('roomTitle', 'Evening English Café');
    fixture.componentRef.setInput('practiseLang', 'English');
    fixture.componentRef.setInput('peopleCount', 11);
    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('pendingRequests', [
      {
        id: 'u-2',
        name: 'Amina',
        initial: 'A',
        avatarUrl: null,
        chipClass: 'avatar-chip-green',
        position: 1,
        stageRequest: {
          kind: 'handRaisedAndInvited',
          queuePosition: 1,
          inviteId: 'room-1:u-2:1',
        },
      },
    ]);
    const approveSpy = vi.fn();
    fixture.componentInstance.approveRequest.subscribe(approveSpy);
    fixture.detectChanges();

    const queueBtn = fixture.nativeElement.querySelector('#modQueueBtn') as HTMLButtonElement;
    queueBtn.click();
    fixture.detectChanges();

    expect(document.querySelector('.mod-req-invited-chip')?.textContent?.trim()).toBe(
      'Invite pending',
    );
    const approveBtn = document.querySelector('.mod-req-btn.is-approve') as HTMLButtonElement;
    expect(approveBtn).not.toBeNull();
    expect(approveBtn.disabled).toBe(false);
    approveBtn.click();
    expect(approveSpy).toHaveBeenCalledWith('u-2');
  });

  it('should display audio connection pill states and emit resume, undeafen, and mini-player actions', () => {
    const fixture = TestBed.createComponent(RoomToolbar);
    fixture.componentRef.setInput('audioStatus', 'connected');
    fixture.componentRef.setInput('audioSessionState', { status: 'blocked', reason: 'autoplay' });
    fixture.componentRef.setInput('canUseMiniPlayer', true);
    const resumeSpy = vi.fn();
    const deafenSpy = vi.fn();
    const miniPlayerSpy = vi.fn();
    fixture.componentInstance.resumeAudio.subscribe(resumeSpy);
    fixture.componentInstance.toggleDeafened.subscribe(deafenSpy);
    fixture.componentInstance.toggleMiniPlayer.subscribe(miniPlayerSpy);
    fixture.detectChanges();

    const pill = fixture.nativeElement.querySelector('#roomAudioStatusPill') as HTMLButtonElement;
    expect(pill).not.toBeNull();
    expect(pill.textContent).toContain('Tap to hear');
    pill.click();
    expect(resumeSpy).toHaveBeenCalledTimes(1);

    fixture.componentRef.setInput('deafened', true);
    fixture.detectChanges();
    expect(pill.textContent).toContain('Deafened');
    pill.click();
    expect(deafenSpy).toHaveBeenCalledTimes(1);

    const miniBtn = fixture.nativeElement.querySelector('#roomMoreBtn') as HTMLButtonElement;
    expect(miniBtn).not.toBeNull();
    miniBtn.click();
    fixture.detectChanges();
    const menuItem = document.querySelector<HTMLButtonElement>('#miniPlayerMenuItem');
    expect(menuItem?.textContent).toContain('Pop out mini controls');
    menuItem?.click();
    expect(miniPlayerSpy).toHaveBeenCalledTimes(1);
  });

  it('should emit speaker audio output selection from the settings menu', () => {
    const fixture = TestBed.createComponent(RoomToolbar);
    fixture.componentRef.setInput('audioOutputDevices', [
      { deviceId: 'spk-1', label: 'AirPods Pro' },
    ]);
    fixture.componentRef.setInput('selectedAudioOutputId', 'system-default');
    const outputSpy = vi.fn();
    fixture.componentInstance.selectAudioOutputDevice.subscribe(outputSpy);
    fixture.detectChanges();

    const audioBtn = fixture.nativeElement.querySelector('#audioSettingsBtn') as HTMLButtonElement;
    audioBtn.click();
    fixture.detectChanges();

    const dialog = document.querySelector('[role="dialog"][aria-labelledby="audioSettingsTitle"]');
    const speakerItem = dialog?.querySelector<HTMLInputElement>(
      'input[type="radio"][name="roomAudioOutputDevice"][value="spk-1"]',
    );
    expect(speakerItem?.labels?.[0]?.textContent).toContain('AirPods Pro');
    expect(speakerItem?.checked).toBe(false);
    speakerItem?.click();
    expect(speakerItem?.checked).toBe(true);
    expect(outputSpy).toHaveBeenCalledWith('spk-1');
  });

  it('keeps the room title and audio recovery separate and moves settings into compact overflow', async () => {
    const breakpoints = TestBed.inject(BreakpointObserver);
    vi.spyOn(breakpoints, 'isMatched').mockReturnValue(true);
    vi.spyOn(breakpoints, 'observe').mockReturnValue(of({ matches: true, breakpoints: {} }));
    const fixture = TestBed.createComponent(RoomToolbar);
    fixture.componentRef.setInput('roomTitle', 'English practice');
    fixture.componentRef.setInput('audioStatus', 'connected');
    fixture.componentRef.setInput('audioSessionState', { status: 'blocked', reason: 'autoplay' });
    fixture.componentRef.setInput('canModerate', true);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const recovery = root.querySelector<HTMLButtonElement>('.room-context-actions button');
    expect(recovery?.textContent).toContain('Tap to hear');
    expect(root.querySelector('header #roomAudioStatusPill')).toBeNull();
    expect(root.querySelector('header #roomTitle')?.textContent?.trim()).toBe('English practice');
    expect(root.querySelector('header #audioSettingsBtn')).toBeNull();
    expect(root.querySelectorAll('.room-header-actions button')).toHaveLength(2);

    const more = root.querySelector<HTMLButtonElement>('#roomMoreBtn')!;
    more.focus();
    more.click();
    fixture.detectChanges();
    const audio = document.querySelector<HTMLButtonElement>('#audioSettingsMenuItem');
    expect(audio?.textContent).toContain('Audio settings');
    audio?.click();
    TestBed.tick();

    const sheet = document.querySelector<HTMLElement>(
      'mat-bottom-sheet-container[role="dialog"][aria-label="Audio settings"]',
    );
    expect(sheet?.textContent).toContain('Audio settings');
    expect(document.querySelector('mat-dialog-container')).toBeNull();

    const next = vi.fn(() =>
      expect(document.querySelector('mat-bottom-sheet-container')).toBeNull(),
    );
    fixture.componentInstance.openMicroMicSettings.subscribe(next);
    const micSettings = sheet?.querySelector<HTMLButtonElement>('#openMicroMicSettingsMenuItem');
    expect(micSettings?.textContent).toContain('30-second mic');
    micSettings?.click();
    TestBed.tick();
    await vi.waitFor(() => {
      TestBed.tick();
      expect(next).toHaveBeenCalledOnce();
    });
    expect(document.activeElement).toBe(more);
  });

  it('exposes a directly operable Invite people button', () => {
    const fixture = TestBed.createComponent(RoomToolbar);
    const invite = vi.fn();
    fixture.componentInstance.invitePeople.subscribe(invite);
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('#inviteRoomBtn') as HTMLButtonElement;
    expect(button.getAttribute('aria-label')).toBe('Invite people');
    expect(button.type).toBe('button');
    button.click();
    expect(invite).toHaveBeenCalledTimes(1);
  });

  it('exposes Room settings once, in the host overflow menu', () => {
    const fixture = TestBed.createComponent(RoomToolbar);
    fixture.componentRef.setInput('isHost', true);
    const editSpy = vi.fn();
    fixture.componentInstance.openEditRoom.subscribe(editSpy);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#editRoomBtn')).toBeNull();

    const moreBtn = fixture.nativeElement.querySelector('#roomMoreBtn') as HTMLButtonElement;
    moreBtn.click();
    fixture.detectChanges();

    const editMenuItem = document.querySelector<HTMLButtonElement>('#editRoomMenuItem');
    expect(editMenuItem?.textContent).toContain('Room settings');
    editMenuItem?.click();
    expect(editSpy).toHaveBeenCalledTimes(1);
  });

  it('keeps standings out of the room header overflow menu', () => {
    const fixture = TestBed.createComponent(RoomToolbar);
    fixture.componentRef.setInput('isHost', true);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#openRoomLeaderboardBtn')).toBeNull();

    const moreBtn = fixture.nativeElement.querySelector('#roomMoreBtn') as HTMLButtonElement;
    moreBtn.click();
    fixture.detectChanges();

    expect(document.querySelector('#editRoomMenuItem')).not.toBeNull();
    expect(document.querySelector('#mobileStandingsMenuItem')).toBeNull();
  });
});
