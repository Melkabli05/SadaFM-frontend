import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatTooltip } from '@angular/material/tooltip';
import { By } from '@angular/platform-browser';
import { vi } from 'vitest';
import { RoomControls } from './room-controls';

describe('RoomControls', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RoomControls],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  it('opens Activities directly and lets listeners access a live activity', () => {
    const fixture = TestBed.createComponent(RoomControls);
    fixture.componentRef.setInput('muted', true);
    fixture.componentRef.setInput('handRaised', false);
    fixture.componentRef.setInput('canModerate', true);
    const openSpy = vi.fn();
    fixture.componentInstance.openActivities.subscribe(openSpy);
    fixture.detectChanges();

    const games = fixture.nativeElement.querySelector('#roomActivitiesBtn') as HTMLButtonElement;
    expect(games.getAttribute('aria-label')).toBe('Games');
    expect(games.querySelector('mat-icon')?.textContent?.trim()).toBe('sports_esports');
    expect(games.closest('app-button')?.classList.contains('is-compact')).toBe(true);
    games.click();
    expect(openSpy).toHaveBeenCalledTimes(1);

    fixture.componentRef.setInput('canModerate', false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#roomActivitiesBtn')).toBeNull();

    fixture.componentRef.setInput('hasLiveActivity', true);
    fixture.detectChanges();
    fixture.nativeElement.querySelector('#roomActivitiesBtn').click();
    expect(openSpy).toHaveBeenCalledTimes(2);
  });

  it('keeps the mic button in place and exposes each mic state', () => {
    const fixture = TestBed.createComponent(RoomControls);
    fixture.componentRef.setInput('canUseMic', true);
    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('muted', true);
    fixture.componentRef.setInput('handRaised', false);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const mic = root.querySelector<HTMLButtonElement>('#muteBtn');
    const games = root.querySelector<HTMLButtonElement>('#roomActivitiesBtn');
    expect(mic?.getAttribute('aria-label')).toBe('Muted. Unmute mic');
    expect(mic?.classList.contains('is-tonal')).toBe(true);
    expect(mic!.compareDocumentPosition(games!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    fixture.componentRef.setInput('muted', false);
    fixture.detectChanges();
    expect(root.querySelector('#muteBtn')).toBe(mic);
    expect(mic?.getAttribute('aria-label')).toBe('Mic on. Mute mic');
    expect(mic?.classList.contains('is-primary')).toBe(true);
  });

  it('should emit toggleMute when on stage and toggleHand when audience can raise hand', () => {
    const fixture = TestBed.createComponent(RoomControls);
    fixture.componentRef.setInput('muted', false);
    fixture.componentRef.setInput('handRaised', false);
    fixture.componentRef.setInput('canUseMic', true);
    fixture.componentRef.setInput('canRaiseHand', true);
    const muteSpy = vi.fn();
    const handSpy = vi.fn();
    fixture.componentInstance.toggleMute.subscribe(muteSpy);
    fixture.componentInstance.toggleHand.subscribe(handSpy);
    fixture.detectChanges();

    const muteBtn: HTMLButtonElement | null = fixture.nativeElement.querySelector('#muteBtn');
    const handBtn: HTMLButtonElement | null = fixture.nativeElement.querySelector('#raiseHandBtn');
    muteBtn?.click();
    handBtn?.click();

    expect(muteSpy).toHaveBeenCalledTimes(1);
    expect(handSpy).toHaveBeenCalledTimes(1);
  });

  it('explains that a listener can keep listening before and after asking to speak', () => {
    const fixture = TestBed.createComponent(RoomControls);
    fixture.componentRef.setInput('muted', true);
    fixture.componentRef.setInput('handRaised', false);
    fixture.componentRef.setInput('canRaiseHand', true);
    fixture.detectChanges();

    const handButton = fixture.debugElement.query(By.css('#raiseHandBtn'));
    expect(handButton.injector.get(MatTooltip).message).toBe(
      'Ask to speak when you are ready. You can keep listening first.',
    );

    fixture.componentRef.setInput('handRaised', true);
    fixture.detectChanges();
    expect(handButton.nativeElement.getAttribute('aria-label')).toBe('Hand raised. Lower hand');
    expect(handButton.nativeElement.getAttribute('aria-pressed')).toBe('true');
    expect(handButton.injector.get(MatTooltip).message).toBe(
      'Your request is sent. You can keep listening until the host invites you.',
    );
  });

  it('should display Join stage CTA when canClaimStageSeat is true and never render an Enable audio button', () => {
    const fixture = TestBed.createComponent(RoomControls);
    fixture.componentRef.setInput('muted', true);
    fixture.componentRef.setInput('handRaised', false);
    fixture.componentRef.setInput('canUseMic', false);
    fixture.componentRef.setInput('canClaimStageSeat', true);

    const claimSpy = vi.fn();
    fixture.componentInstance.claimStageSeat.subscribe(claimSpy);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#muteBtn')).toBeNull();
    expect(fixture.nativeElement.querySelector('#enableAudioBtn')).toBeNull();
    const joinStageBtn: HTMLButtonElement | null =
      fixture.nativeElement.querySelector('#joinStageBtn');

    expect(joinStageBtn).toBeTruthy();
    joinStageBtn?.click();
    expect(claimSpy).toHaveBeenCalledTimes(1);
  });

  it('shows Muted by host when host-muted and Retry audio when audio failed', () => {
    const fixture = TestBed.createComponent(RoomControls);
    fixture.componentRef.setInput('muted', true);
    fixture.componentRef.setInput('handRaised', false);
    fixture.componentRef.setInput('canUseMic', false);
    fixture.componentRef.setInput('mutedByHost', true);
    fixture.componentRef.setInput('audioFailed', true);
    const retrySpy = vi.fn();
    fixture.componentInstance.reconnectAudio.subscribe(retrySpy);
    fixture.detectChanges();

    const hostMutedBtn = fixture.nativeElement.querySelector(
      '#hostMutedBtn',
    ) as HTMLButtonElement | null;
    expect(hostMutedBtn?.disabled).toBe(true);
    expect(hostMutedBtn?.textContent).toContain('Muted by host');

    const retryBtn = fixture.nativeElement.querySelector(
      '#retryAudioBtn',
    ) as HTMLButtonElement | null;
    expect(retryBtn).toBeTruthy();
    retryBtn?.click();
    expect(retrySpy).toHaveBeenCalledOnce();
  });

  it('shows a disabled turn-lock control instead of an unmute action', () => {
    const fixture = TestBed.createComponent(RoomControls);
    fixture.componentRef.setInput('muted', true);
    fixture.componentRef.setInput('canUseMic', false);
    fixture.componentRef.setInput('micLockedByTurn', true);
    fixture.detectChanges();

    const lockedButton = fixture.nativeElement.querySelector(
      '#hotSeatMicLockedBtn',
    ) as HTMLButtonElement | null;
    expect(lockedButton?.disabled).toBe(true);
    expect(lockedButton?.getAttribute('aria-label')).toBe('Mic locked until your turn');
    expect(fixture.nativeElement.querySelector('#muteBtn')).toBeNull();
  });

  it('activates animated Noto emoji on picker hover and shows a launch burst on pick', () => {
    const fixture = TestBed.createComponent(RoomControls);
    fixture.componentRef.setInput('muted', false);
    fixture.componentRef.setInput('handRaised', false);
    const pickedSpy = vi.fn();
    fixture.componentInstance.reactionPicked.subscribe(pickedSpy);
    fixture.detectChanges();

    fixture.componentInstance.setActivePickerReaction('FIRE');
    expect(fixture.componentInstance.activePickerReaction()).toBe('FIRE');

    const fireItem = fixture.componentInstance.reactionEmojis.find((item) => item.code === 'FIRE')!;
    fixture.componentInstance.onPickReaction(fireItem);
    fixture.detectChanges();

    expect(pickedSpy).toHaveBeenCalledWith('FIRE');
    expect(fixture.componentInstance.activePickerReaction()).toBeNull();
    const burst = fixture.nativeElement.querySelector('.ctrl-react-burst app-animated-emoji');
    expect(burst?.getAttribute('data-animated')).toBe('true');
    expect(burst?.querySelector('source')?.getAttribute('srcset')).toContain('/1f525/512.webp');
  });

  it('keeps End room out of the voice dock when the host is alone', () => {
    const fixture = TestBed.createComponent(RoomControls);
    fixture.componentRef.setInput('muted', false);
    fixture.componentRef.setInput('handRaised', false);
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('canLeaveQuietly', false);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#endRoomControlBtn')).toBeNull();
    expect(fixture.nativeElement.querySelector('#leaveMenuBtn')).toBeNull();
    expect(fixture.nativeElement.querySelector('#leaveRoomBtn')).toBeNull();
  });

  it('keeps only the leave action in the host voice dock when others are present', () => {
    const fixture = TestBed.createComponent(RoomControls);
    fixture.componentRef.setInput('muted', false);
    fixture.componentRef.setInput('handRaised', false);
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('canLeaveQuietly', true);

    const leaveSpy = vi.fn();
    fixture.componentInstance.leaveQuietly.subscribe(leaveSpy);
    fixture.detectChanges();

    const leaveBtn = fixture.nativeElement.querySelector(
      '#leaveRoomBtn',
    ) as HTMLButtonElement | null;
    expect(fixture.nativeElement.querySelector('#endRoomControlBtn')).toBeNull();
    expect(leaveBtn).toBeTruthy();
    expect(fixture.nativeElement.querySelector('#leaveMenuBtn')).toBeNull();

    leaveBtn?.click();
    expect(leaveSpy).toHaveBeenCalledTimes(1);
  });

  it('shows Leave menu for non-host speakers on stage and direct Leave button for listeners', () => {
    const fixture = TestBed.createComponent(RoomControls);
    fixture.componentRef.setInput('muted', true);
    fixture.componentRef.setInput('handRaised', false);
    fixture.componentRef.setInput('canLeaveStage', true);
    fixture.componentRef.setInput('canLeaveQuietly', true);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#endRoomControlBtn')).toBeNull();
    expect(fixture.nativeElement.querySelector('#leaveMenuBtn')).toBeTruthy();

    fixture.componentRef.setInput('canLeaveStage', false);
    const leaveSpy = vi.fn();
    fixture.componentInstance.leaveQuietly.subscribe(leaveSpy);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#leaveMenuBtn')).toBeNull();
    const leaveBtn = fixture.nativeElement.querySelector(
      '#leaveRoomBtn',
    ) as HTMLButtonElement | null;
    expect(leaveBtn?.getAttribute('aria-label')).toBe('Leave room');
    leaveBtn?.click();
    expect(leaveSpy).toHaveBeenCalledTimes(1);
  });
});
