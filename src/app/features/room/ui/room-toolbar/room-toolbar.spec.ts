import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { RoomToolbar } from './room-toolbar';

describe('RoomToolbar', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RoomToolbar],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  it('should render compact room title, metadata, and emit backToRooms', () => {
    const fixture = TestBed.createComponent(RoomToolbar);
    fixture.componentRef.setInput('roomTitle', 'Evening English Café');
    fixture.componentRef.setInput('practiseLang', 'English');
    fixture.componentRef.setInput('hostName', 'Jilali');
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
    fixture.componentRef.setInput('hostName', 'Jilali');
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
    fixture.componentRef.setInput('hostName', 'Jilali');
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
    fixture.componentRef.setInput('hostName', 'Jilali');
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

    const miniBtn = fixture.nativeElement.querySelector('#roomMiniPlayerBtn') as HTMLButtonElement;
    expect(miniBtn).not.toBeNull();
    miniBtn.click();
    expect(miniPlayerSpy).toHaveBeenCalledTimes(1);
  });

  it('should emit speaker audio output selection and share action from toolbar menus', () => {
    const fixture = TestBed.createComponent(RoomToolbar);
    fixture.componentRef.setInput('audioOutputDevices', [
      { deviceId: 'spk-1', label: 'AirPods Pro' },
    ]);
    fixture.componentRef.setInput('selectedAudioOutputId', 'spk-1');
    const outputSpy = vi.fn();
    const shareSpy = vi.fn();
    fixture.componentInstance.selectAudioOutputDevice.subscribe(outputSpy);
    fixture.componentInstance.shareRoomLink.subscribe(shareSpy);
    fixture.detectChanges();

    const audioBtn = fixture.nativeElement.querySelector('#audioSettingsBtn') as HTMLButtonElement;
    audioBtn.click();
    fixture.detectChanges();

    const speakerItem = Array.from(document.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('AirPods Pro'),
    );
    expect(speakerItem).toBeDefined();
    speakerItem?.click();
    expect(outputSpy).toHaveBeenCalledWith('spk-1');

    const mobileMoreBtn = fixture.nativeElement.querySelector('#roomMoreBtn') as HTMLButtonElement;
    mobileMoreBtn.click();
    fixture.detectChanges();

    const shareItem = document.querySelector('#mobileShareRoomMenuItem') as HTMLButtonElement | null;
    expect(shareItem).not.toBeNull();
    shareItem?.click();
    expect(shareSpy).toHaveBeenCalledTimes(1);
  });

  it('should emit copy, share, and findPeople from desktop #shareRoomBtn without duplicating mobile overflow inside desktop actions', () => {
    const fixture = TestBed.createComponent(RoomToolbar);
    const copySpy = vi.fn();
    const shareSpy = vi.fn();
    const findSpy = vi.fn();
    fixture.componentInstance.copyRoomLink.subscribe(copySpy);
    fixture.componentInstance.shareRoomLink.subscribe(shareSpy);
    fixture.componentInstance.findPeople.subscribe(findSpy);
    fixture.detectChanges();

    const desktopActions = fixture.nativeElement.querySelector(
      '.room-header-desktop-actions',
    ) as HTMLElement;
    const shareBtn = desktopActions.querySelector('#shareRoomBtn') as HTMLButtonElement | null;
    expect(shareBtn).not.toBeNull();
    expect(desktopActions.querySelector('#roomMoreBtn')).toBeNull();

    shareBtn!.click();
    fixture.detectChanges();

    const items = Array.from(document.querySelectorAll('.cdk-overlay-pane button[mat-menu-item]'));
    const copyItem = items.find((b) => b.textContent?.includes('Copy room link')) as
      | HTMLButtonElement
      | undefined;
    const shareItem = items.find((b) => b.textContent?.includes('Share room')) as
      | HTMLButtonElement
      | undefined;
    const findItem = items.find((b) => b.textContent?.includes('Find people')) as
      | HTMLButtonElement
      | undefined;

    expect(copyItem).toBeDefined();
    expect(shareItem).toBeDefined();
    expect(findItem).toBeDefined();

    copyItem?.click();
    shareItem?.click();
    findItem?.click();

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(shareSpy).toHaveBeenCalledTimes(1);
    expect(findSpy).toHaveBeenCalledTimes(1);
  });

  it('should show Edit room button and mobile menu action when isHost is true and emit openEditRoom', () => {
    const fixture = TestBed.createComponent(RoomToolbar);
    fixture.componentRef.setInput('isHost', true);
    const editSpy = vi.fn();
    fixture.componentInstance.openEditRoom.subscribe(editSpy);
    fixture.detectChanges();

    const editBtn = fixture.nativeElement.querySelector('#editRoomBtn') as HTMLButtonElement | null;
    expect(editBtn).not.toBeNull();
    editBtn?.click();
    expect(editSpy).toHaveBeenCalledTimes(1);

    const moreBtn = fixture.nativeElement.querySelector('#roomMoreBtn') as HTMLButtonElement;
    moreBtn.click();
    fixture.detectChanges();

    const editMenuItem = Array.from(
      document.querySelectorAll<HTMLButtonElement>('.cdk-overlay-pane button[mat-menu-item]'),
    ).find((b) => b.textContent?.includes('Edit room'));
    expect(editMenuItem).toBeDefined();
    editMenuItem?.click();
    expect(editSpy).toHaveBeenCalledTimes(2);
  });

  it('keeps game history available in the room menu when a recap exists', () => {
    const fixture = TestBed.createComponent(RoomToolbar);
    fixture.componentRef.setInput('recapCount', 2);
    const historySpy = vi.fn();
    fixture.componentInstance.openGameHistory.subscribe(historySpy);
    fixture.detectChanges();

    fixture.nativeElement.querySelector('#roomMoreBtn').click();
    fixture.detectChanges();
    const item = document.querySelector<HTMLButtonElement>('#roomGameHistoryMenuItem');
    expect(item?.textContent).toContain('Game history (2)');
    item?.click();
    expect(historySpy).toHaveBeenCalledTimes(1);
  });

  it('keeps standings out of the room header overflow menu', () => {
    const fixture = TestBed.createComponent(RoomToolbar);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#openRoomLeaderboardBtn')).toBeNull();

    const moreBtn = fixture.nativeElement.querySelector('#roomMoreBtn') as HTMLButtonElement;
    moreBtn.click();
    fixture.detectChanges();

    expect(document.querySelector('#mobileStandingsMenuItem')).toBeNull();
  });
});
