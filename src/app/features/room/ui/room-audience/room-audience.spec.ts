import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RoomListener } from '../../models/live-room.model';
import { RoomAudience } from './room-audience';

describe('RoomAudience', () => {
  const listeners: RoomListener[] = [
    {
      id: 'l1',
      name: 'Maya',
      initial: 'M',
      chipClass: 'avatar-chip-warm',
      handRaised: false,
    },
    {
      id: 'l2',
      name: 'Sofia',
      initial: 'S',
      chipClass: 'avatar-chip-blue',
      handRaised: true,
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RoomAudience],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  it('hides the entire audience section when there are no listeners', () => {
    const fixture = TestBed.createComponent(RoomAudience);
    fixture.componentRef.setInput('listeners', []);
    fixture.componentRef.setInput('listenerLabel', '0 listening');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.audience-section')).toBeNull();
  });

  it('can hide the listener rail without reporting an empty audience', () => {
    const fixture = TestBed.createComponent(RoomAudience);
    fixture.componentRef.setInput('listeners', listeners);
    fixture.componentRef.setInput('listenerLabel', '2 listeners');
    fixture.detectChanges();

    const tiles = fixture.nativeElement.querySelectorAll('.listener-tile');
    expect(tiles.length).toBe(2);
    expect(fixture.nativeElement.querySelector('#audienceEmpty')).toBeNull();

    const toggleBtn: HTMLButtonElement | null =
      fixture.nativeElement.querySelector('#audienceToggle');
    toggleBtn?.click();
    fixture.detectChanges();
    expect(toggleBtn?.getAttribute('aria-expanded')).toBe('false');
    expect(fixture.nativeElement.querySelector('#audienceList')).toBeNull();
  });

  it('shows Invite to stage for listeners and hides it when stage is full while keeping Lower raised hand visible', () => {
    const fixture = TestBed.createComponent(RoomAudience);
    fixture.componentRef.setInput('listeners', listeners);
    fixture.componentRef.setInput('listenerLabel', '2 listeners');
    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('isStageFull', false);
    fixture.detectChanges();

    const tiles = fixture.nativeElement.querySelectorAll('.listener-tile') as NodeListOf<HTMLButtonElement>;
    // Open menu for Maya (no raised hand) when stage has open seats
    tiles[0]?.click();
    fixture.detectChanges();
    let menuText = Array.from(document.querySelectorAll('.mat-mdc-menu-item')).map((el) =>
      el.textContent?.trim(),
    );
    expect(menuText.some((text) => text?.includes('Invite to stage'))).toBe(true);

    // Close menu and set stage full
    document.querySelector<HTMLElement>('.cdk-overlay-backdrop')?.click();
    fixture.componentRef.setInput('isStageFull', true);
    fixture.detectChanges();

    // Open menu for Maya when stage is full -> Invite to stage is hidden
    tiles[0]?.click();
    fixture.detectChanges();
    menuText = Array.from(document.querySelectorAll('.mat-mdc-menu-item')).map((el) =>
      el.textContent?.trim(),
    );
    expect(menuText.some((text) => text?.includes('Invite to stage'))).toBe(false);
    expect(menuText.some((text) => text?.includes('View profile'))).toBe(true);

    // Close menu and open menu for Sofia (hand raised) when stage is full -> Invite hidden, Lower raised hand visible
    document.querySelector<HTMLElement>('.cdk-overlay-backdrop')?.click();
    tiles[1]?.click();
    fixture.detectChanges();
    menuText = Array.from(document.querySelectorAll('.mat-mdc-menu-item')).map((el) =>
      el.textContent?.trim(),
    );
    expect(menuText.some((text) => text?.includes('Invite to stage'))).toBe(false);
    expect(menuText.some((text) => text?.includes('Lower raised hand'))).toBe(true);
  });

  it('renders pending invite badge and switches Invite to stage to Cancel stage invite when listener is invited', () => {
    const invitedListeners: RoomListener[] = [
      {
        id: 'l1',
        name: 'Maya',
        initial: 'M',
        chipClass: 'avatar-chip-warm',
        handRaised: false,
        invited: true,
      },
      {
        id: 'l2',
        name: 'Sofia',
        initial: 'S',
        chipClass: 'avatar-chip-blue',
        handRaised: true,
        invited: false,
      },
    ];
    const fixture = TestBed.createComponent(RoomAudience);
    const emitted: { action: string; listenerId: string }[] = [];
    fixture.componentInstance.listenerAction.subscribe((ev) =>
      emitted.push({ action: ev.action, listenerId: ev.listener.id }),
    );
    fixture.componentRef.setInput('listeners', invitedListeners);
    fixture.componentRef.setInput('listenerLabel', '2 listeners');
    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('isStageFull', false);
    fixture.detectChanges();

    const tiles = fixture.nativeElement.querySelectorAll('.listener-tile') as NodeListOf<HTMLButtonElement>;
    expect(tiles[0]?.classList.contains('is-invited')).toBe(true);
    expect(tiles[0]?.querySelector('.listener-badge-invited')).not.toBeNull();
    expect(tiles[0]?.getAttribute('aria-label')).toContain('stage invite pending');

    tiles[0]?.click();
    fixture.detectChanges();
    const items = Array.from(document.querySelectorAll('.mat-mdc-menu-item')) as HTMLButtonElement[];
    expect(items.some((el) => el.textContent?.includes('Invite to stage'))).toBe(false);
    const cancelBtn = items.find((el) => el.textContent?.includes('Cancel stage invite'));
    expect(cancelBtn).toBeDefined();
    cancelBtn?.click();
    expect(emitted).toEqual([{ action: 'cancel-invite', listenerId: 'l1' }]);
  });
});
