import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { RoomControls } from './room-controls';

describe('RoomControls', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RoomControls],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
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

  it('shows inline End room button directly for host when alone without a leave menu', () => {
    const fixture = TestBed.createComponent(RoomControls);
    fixture.componentRef.setInput('muted', false);
    fixture.componentRef.setInput('handRaised', false);
    fixture.componentRef.setInput('canEndRoom', true);
    fixture.componentRef.setInput('canLeaveQuietly', false);
    fixture.componentRef.setInput('hasOtherParticipants', false);

    const endSpy = vi.fn();
    fixture.componentInstance.openEndRoom.subscribe(endSpy);
    fixture.detectChanges();

    const endBtn = fixture.nativeElement.querySelector(
      '#endRoomControlBtn',
    ) as HTMLButtonElement | null;
    expect(endBtn).toBeTruthy();
    expect(endBtn?.textContent).toContain('End room');
    expect(fixture.nativeElement.querySelector('#leaveMenuBtn')).toBeNull();
    expect(fixture.nativeElement.querySelector('#leaveRoomBtn')).toBeNull();

    endBtn?.click();
    expect(endSpy).toHaveBeenCalledTimes(1);
  });

  it('shows inline End room alongside Leave button when host has other participants', () => {
    const fixture = TestBed.createComponent(RoomControls);
    fixture.componentRef.setInput('muted', false);
    fixture.componentRef.setInput('handRaised', false);
    fixture.componentRef.setInput('canEndRoom', true);
    fixture.componentRef.setInput('canLeaveQuietly', true);
    fixture.componentRef.setInput('hasOtherParticipants', true);

    const endSpy = vi.fn();
    const leaveSpy = vi.fn();
    fixture.componentInstance.openEndRoom.subscribe(endSpy);
    fixture.componentInstance.leaveQuietly.subscribe(leaveSpy);
    fixture.detectChanges();

    const endBtn = fixture.nativeElement.querySelector(
      '#endRoomControlBtn',
    ) as HTMLButtonElement | null;
    const leaveBtn = fixture.nativeElement.querySelector(
      '#leaveRoomBtn',
    ) as HTMLButtonElement | null;
    expect(endBtn).toBeTruthy();
    expect(leaveBtn).toBeTruthy();
    expect(fixture.nativeElement.querySelector('#leaveMenuBtn')).toBeNull();

    endBtn?.click();
    leaveBtn?.click();
    expect(endSpy).toHaveBeenCalledTimes(1);
    expect(leaveSpy).toHaveBeenCalledTimes(1);
  });

  it('shows Leave menu for non-host speakers on stage and direct Leave button for listeners', () => {
    const fixture = TestBed.createComponent(RoomControls);
    fixture.componentRef.setInput('muted', true);
    fixture.componentRef.setInput('handRaised', false);
    fixture.componentRef.setInput('canEndRoom', false);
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
    expect(leaveBtn?.textContent).toContain('Leave');
    leaveBtn?.click();
    expect(leaveSpy).toHaveBeenCalledTimes(1);
  });
});
