import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { VoiceRoomDto } from '../../../../shared/models/voice-room.model';
import { RoomCard, type RoomCardActivity } from './room-card';

describe('RoomCard', () => {
  const sampleRoom: VoiceRoomDto = {
    id: 'r1',
    hostId: 'host',
    targetLanguage: 'fr',
    nativeLanguage: 'en',
    title: 'Coffee in Paris',
    topic: 'Relaxed everyday conversation.',
    maxStageSeats: 8,
    speakers: ['host', 'speaker'],
    participantCount: 6,
    handRaiseCount: 0,
    host: { id: 'host', displayName: 'Camille', username: 'camille', avatarUrl: null },
    speakerProfiles: [
      { id: 'host', displayName: 'Camille', username: 'camille', avatarUrl: null },
      { id: 'speaker', displayName: 'Nadia', username: 'nadia', avatarUrl: '/avatars/nadia.jpg' },
    ],
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RoomCard],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  it('renders room info, host and participant avatars, and joins from the Join action', () => {
    const fixture = TestBed.createComponent(RoomCard);
    fixture.componentRef.setInput('room', sampleRoom);
    const spy = vi.fn();
    fixture.componentInstance.join.subscribe(spy);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Coffee in Paris');
    expect(fixture.nativeElement.querySelector('.room-distinct-status')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('French');
    expect(fixture.nativeElement.textContent).toContain('6 people');
    expect(fixture.componentInstance.hostAvatar()?.displayName).toBe('Camille');
    expect(fixture.componentInstance.avatars().map((a) => a.displayName)).toEqual(['Nadia']);
    expect(
      fixture.nativeElement.querySelector('img[src="/avatars/nadia.jpg"][alt=""]'),
    ).toBeTruthy();

    const joinBtn: HTMLButtonElement | null =
      fixture.nativeElement.querySelector('.join-btn button');
    joinBtn?.click();
    expect(spy).toHaveBeenCalledWith(sampleRoom);
  });

  it('caps known participant profiles at three, without inventing or repeating people', () => {
    const fixture = TestBed.createComponent(RoomCard);
    fixture.componentRef.setInput('room', {
      ...sampleRoom,
      speakers: ['host', 'missing-profile', 'speaker', 'speaker'],
      participantProfiles: ['host', 'speaker', 'x', 'y', 'z'].map((id) => ({
        id,
        displayName: id,
        username: id,
        avatarUrl: null,
      })),
    });
    fixture.detectChanges();
    expect(fixture.componentInstance.avatars().map(({ userId }) => userId)).toEqual([
      'speaker',
      'x',
      'y',
    ]);
    expect(fixture.nativeElement.querySelectorAll('.room-participants button')).toHaveLength(3);
    fixture.componentRef.setInput('availabilityUnknown', true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.room-participants')).toBeNull();
  });

  it('should emit openProfile when clicking speaker or host avatars without triggering join', () => {
    const fixture = TestBed.createComponent(RoomCard);
    fixture.componentRef.setInput('room', sampleRoom);
    const joinSpy = vi.fn();
    const profileSpy = vi.fn();
    fixture.componentInstance.join.subscribe(joinSpy);
    fixture.componentInstance.openProfile.subscribe(profileSpy);
    fixture.detectChanges();

    const speakerBtn: HTMLButtonElement | null = fixture.nativeElement.querySelector(
      '.room-participants button.room-avatar',
    );
    const hostBtn: HTMLButtonElement | null =
      fixture.nativeElement.querySelector('button.room-host-avatar');

    expect(speakerBtn).toBeTruthy();
    expect(hostBtn).toBeTruthy();

    speakerBtn?.click();
    hostBtn?.click();

    expect(profileSpy.mock.calls).toEqual([['speaker'], ['host']]);
    expect(joinSpy).not.toHaveBeenCalled();
  });

  it('keeps joining as a separate action from the card surface', () => {
    const fixture = TestBed.createComponent(RoomCard);
    fixture.componentRef.setInput('room', sampleRoom);
    const joinSpy = vi.fn();
    fixture.componentInstance.join.subscribe(joinSpy);
    fixture.detectChanges();

    fixture.nativeElement.querySelector('.room-card')?.click();

    expect(joinSpy).not.toHaveBeenCalled();
  });

  it('shows current activity only while room availability is known', () => {
    const fixture = TestBed.createComponent(RoomCard);
    const activity: RoomCardActivity = {
      label: 'Hot Seat',
      icon: 'local_fire_department',
      colorClass: 'activity-hot-seat',
    };
    fixture.componentRef.setInput('room', sampleRoom);
    fixture.componentRef.setInput('currentActivity', activity);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.room-activity')?.textContent).toContain(
      'Hot Seat',
    );
    expect(fixture.nativeElement.querySelector('.room-status .room-activity')?.classList).toContain(
      'activity-hot-seat',
    );

    fixture.componentRef.setInput('availabilityUnknown', true);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.room-activity')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Try again');
  });

  it('returns to the current room instead of joining it again', () => {
    const fixture = TestBed.createComponent(RoomCard);
    fixture.componentRef.setInput('room', sampleRoom);
    fixture.componentRef.setInput('currentRoomId', sampleRoom.id);
    const joinSpy = vi.fn();
    fixture.componentInstance.join.subscribe(joinSpy);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.room-distinct-status')).toBeNull();
    expect(
      fixture.nativeElement
        .querySelector('.room-people .join-btn button')
        ?.getAttribute('aria-label'),
    ).toBe('Return: Coffee in Paris');
    fixture.nativeElement.querySelector('.join-btn button')?.click();

    expect(joinSpy).toHaveBeenCalledWith(sampleRoom);
  });

  it('visually quiets the solo count without removing it from assistive technology', () => {
    const fixture = TestBed.createComponent(RoomCard);
    fixture.componentRef.setInput('room', {
      ...sampleRoom,
      speakers: ['host'],
      participantCount: 1,
    });
    fixture.detectChanges();

    const host = fixture.nativeElement.querySelector('.room-host-copy');
    const count = host?.querySelector('.sr-only');
    expect(count?.textContent).toContain('1 person');
    expect(count?.getAttribute('aria-hidden')).toBeNull();
    expect(fixture.nativeElement.querySelector('.room-participants')).toBeNull();

    fixture.componentRef.setInput('room', sampleRoom);
    fixture.detectChanges();
    expect(host?.querySelector('.sr-only')).toBeNull();
    expect(host?.textContent).toContain('6 people');
  });

  it('does not attempt a join or retry while offline, but keeps Return for the current room', () => {
    const fixture = TestBed.createComponent(RoomCard);
    fixture.componentRef.setInput('room', sampleRoom);
    fixture.componentRef.setInput('availabilityUnknown', true);
    fixture.componentRef.setInput('canRetry', false);
    const join = vi.fn();
    const retry = vi.fn();
    fixture.componentInstance.join.subscribe(join);
    fixture.componentInstance.retry.subscribe(retry);
    fixture.detectChanges();
    const action: HTMLButtonElement = fixture.nativeElement.querySelector('.join-btn button');
    expect(action.textContent).toContain('Unavailable');
    expect(action.disabled).toBe(true);
    fixture.componentInstance.onPrimaryAction();
    expect(retry).not.toHaveBeenCalled();
    expect(join).not.toHaveBeenCalled();

    fixture.componentRef.setInput('currentRoomId', sampleRoom.id);
    fixture.detectChanges();
    expect(action.textContent).toContain('Return');
    expect(action.disabled).toBe(false);
    action.click();
    expect(join).toHaveBeenCalledWith(sampleRoom);
  });
});
