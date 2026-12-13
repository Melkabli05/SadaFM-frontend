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
      stageRequest: { kind: 'none' },
    },
    {
      id: 'l2',
      name: 'Sofia',
      initial: 'S',
      chipClass: 'avatar-chip-blue',
      stageRequest: { kind: 'handRaised', queuePosition: 1 },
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

  it('shows Accept and Decline for raised hand (never Invite)', () => {
    const fixture = TestBed.createComponent(RoomAudience);
    const emitted: { action: string; listenerId: string }[] = [];
    fixture.componentInstance.listenerAction.subscribe((ev) =>
      emitted.push({ action: ev.action, listenerId: ev.listener.id }),
    );
    fixture.componentRef.setInput('listeners', listeners);
    fixture.componentRef.setInput('listenerLabel', '2 listeners');
    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('isStageFull', false);
    fixture.detectChanges();

    const tiles = fixture.nativeElement.querySelectorAll('.listener-tile') as NodeListOf<HTMLButtonElement>;
    // Open menu for Maya (none) when stage has open seats -> Invite to speak enabled
    tiles[0]?.click();
    fixture.detectChanges();
    let items = Array.from(document.querySelectorAll('.mat-mdc-menu-item')) as HTMLButtonElement[];
    expect(items.some((el) => el.textContent?.includes('Invite to speak') && !el.disabled)).toBe(true);

    // Close menu and open menu for Sofia (handRaised) -> Accept onto stage + Decline raised hand, NEVER Invite
    document.querySelector<HTMLElement>('.cdk-overlay-backdrop')?.click();
    tiles[1]?.click();
    fixture.detectChanges();
    items = Array.from(document.querySelectorAll('.mat-mdc-menu-item')) as HTMLButtonElement[];
    expect(items.some((el) => el.textContent?.includes('Invite to speak'))).toBe(false);
    const acceptBtn = items.find((el) => el.textContent?.includes('Accept onto stage'));
    expect(acceptBtn).toBeDefined();
    expect(acceptBtn?.disabled).toBe(false);
    acceptBtn?.click();
    expect(emitted).toEqual([{ action: 'approve', listenerId: 'l2' }]);
  });

  it('disables Accept and Invite with stage-full explanation while keeping Decline enabled', () => {
    const fixture = TestBed.createComponent(RoomAudience);
    fixture.componentRef.setInput('listeners', listeners);
    fixture.componentRef.setInput('listenerLabel', '2 listeners');
    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('isStageFull', true);
    fixture.detectChanges();

    const tiles = fixture.nativeElement.querySelectorAll('.listener-tile') as NodeListOf<HTMLButtonElement>;
    tiles[0]?.click();
    fixture.detectChanges();
    let items = Array.from(document.querySelectorAll('.mat-mdc-menu-item')) as HTMLButtonElement[];
    const disabledInvite = items.find((el) =>
      el.textContent?.includes('Stage is full — move a speaker off stage first'),
    );
    expect(disabledInvite?.disabled).toBe(true);

    document.querySelector<HTMLElement>('.cdk-overlay-backdrop')?.click();
    tiles[1]?.click();
    fixture.detectChanges();
    items = Array.from(document.querySelectorAll('.mat-mdc-menu-item')) as HTMLButtonElement[];
    const disabledAccept = items.find((el) =>
      el.textContent?.includes('Stage is full — move a speaker off stage first'),
    );
    const declineBtn = items.find((el) => el.textContent?.includes('Decline hand'));
    expect(disabledAccept?.disabled).toBe(true);
    expect(declineBtn?.disabled).toBe(false);
  });

  it('renders invite & dual handRaisedAndInvited states accurately and allows accepting even when invited', () => {
    const invitedListeners: RoomListener[] = [
      {
        id: 'l1',
        name: 'Maya',
        initial: 'M',
        chipClass: 'avatar-chip-warm',
        stageRequest: { kind: 'invited', inviteId: 'room-1:l1:1' },
      },
      {
        id: 'l2',
        name: 'Sofia',
        initial: 'S',
        chipClass: 'avatar-chip-blue',
        stageRequest: { kind: 'handRaisedAndInvited', queuePosition: 1, inviteId: 'room-1:l2:2' },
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

    expect(tiles[1]?.classList.contains('is-hand-raised')).toBe(true);
    expect(tiles[1]?.classList.contains('is-invited')).toBe(true);
    expect(tiles[1]?.getAttribute('aria-label')).toContain('hand raised, stage invite pending');

    tiles[0]?.click();
    fixture.detectChanges();
    let items = Array.from(document.querySelectorAll('.mat-mdc-menu-item')) as HTMLButtonElement[];
    expect(items.some((el) => el.textContent?.includes('Invite to speak'))).toBe(false);
    const cancelBtn = items.find((el) => el.textContent?.includes('Cancel invite'));
    expect(cancelBtn).toBeDefined();
    cancelBtn?.click();

    tiles[1]?.click();
    fixture.detectChanges();
    items = Array.from(document.querySelectorAll('.mat-mdc-menu-item')) as HTMLButtonElement[];
    const acceptBothBtn = items.find((el) => el.textContent?.includes('Accept onto stage'));
    expect(acceptBothBtn).toBeDefined();
    expect(acceptBothBtn?.disabled).toBe(false);
    acceptBothBtn?.click();

    expect(emitted).toEqual([
      { action: 'cancel-invite', listenerId: 'l1' },
      { action: 'approve', listenerId: 'l2' },
    ]);
  });

  it('shows Host badge and opens profile directly without stage-invite or transfer-host menu when host is in audience', () => {
    const fixture = TestBed.createComponent(RoomAudience);
    const emitted: { action: string; listenerId: string }[] = [];
    fixture.componentInstance.listenerAction.subscribe((ev) =>
      emitted.push({ action: ev.action, listenerId: ev.listener.id }),
    );
    fixture.componentRef.setInput('listeners', [
      {
        id: 'host-in-audience',
        name: 'Amina',
        initial: 'A',
        chipClass: 'avatar-chip-blue',
        stageRequest: { kind: 'none' },
      },
    ]);
    fixture.componentRef.setInput('listenerLabel', '1 listener');
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('hostId', 'host-in-audience');
    fixture.detectChanges();

    const tile = fixture.nativeElement.querySelector('.listener-tile') as HTMLButtonElement;
    expect(tile.getAttribute('aria-label')).toContain('Host and listener');
    tile.click();
    fixture.detectChanges();

    expect(document.querySelectorAll('.mat-mdc-menu-panel').length).toBe(0);
    expect(emitted).toEqual([{ action: 'profile', listenerId: 'host-in-audience' }]);
  });

  it('opens profile directly without a menu when a non-host listener clicks an audience avatar', () => {
    const fixture = TestBed.createComponent(RoomAudience);
    const emitted: { action: string; listenerId: string }[] = [];
    fixture.componentInstance.listenerAction.subscribe((ev) =>
      emitted.push({ action: ev.action, listenerId: ev.listener.id }),
    );
    fixture.componentRef.setInput('listeners', [listeners[0]!]);
    fixture.componentRef.setInput('listenerLabel', '1 listener');
    fixture.componentRef.setInput('isHost', false);
    fixture.componentRef.setInput('canModerate', false);
    fixture.detectChanges();

    const tile = fixture.nativeElement.querySelector('.listener-tile') as HTMLButtonElement;
    tile.click();
    fixture.detectChanges();

    expect(document.querySelectorAll('.mat-mdc-menu-panel').length).toBe(0);
    expect(emitted).toEqual([{ action: 'profile', listenerId: 'l1' }]);
  });

  it('renders Guest listeners without avatarUrl using fallback initial with zero silent drops', () => {
    const fixture = TestBed.createComponent(RoomAudience);
    fixture.componentRef.setInput('listeners', [
      {
        id: 'guest-no-profile',
        name: 'Guest',
        initial: 'G',
        chipClass: 'avatar-chip-warm',
        avatarUrl: null,
        stageRequest: { kind: 'none' },
      },
    ]);
    fixture.componentRef.setInput('listenerLabel', '1 listener');
    fixture.detectChanges();

    const tile = fixture.nativeElement.querySelector('.listener-tile') as HTMLButtonElement | null;
    expect(tile).not.toBeNull();
    expect(tile?.querySelector('.listener-name')?.textContent?.trim()).toBe('Guest');
    expect(tile?.querySelector('.listener-avatar img')).toBeNull();
    expect(tile?.querySelector('.listener-avatar')?.textContent?.trim()).toBe('G');
  });

  it('renders reconnecting indicator badge and aria-label when listener connection quality is lost', () => {
    const fixture = TestBed.createComponent(RoomAudience);
    fixture.componentRef.setInput('listeners', [
      {
        id: 'l-unstable',
        name: 'Kenji',
        initial: 'K',
        chipClass: 'avatar-chip-blue',
        reconnecting: true,
        stageRequest: { kind: 'none' },
      },
    ]);
    fixture.componentRef.setInput('listenerLabel', '1 listener');
    fixture.detectChanges();

    const tile = fixture.nativeElement.querySelector('.listener-tile') as HTMLButtonElement | null;
    expect(tile?.classList.contains('is-reconnecting')).toBe(true);
    expect(tile?.querySelector('.listener-badge-reconnecting')).not.toBeNull();
    expect(tile?.getAttribute('aria-label')).toContain('reconnecting');
  });

  it('offers Pass the mic and 30s Micro-Mic turn for idle listeners when moderating', () => {
    const fixture = TestBed.createComponent(RoomAudience);
    const emitted: { action: string; listenerId: string }[] = [];
    fixture.componentInstance.listenerAction.subscribe((ev) =>
      emitted.push({ action: ev.action, listenerId: ev.listener.id }),
    );
    fixture.componentRef.setInput('listeners', [listeners[0]!]);
    fixture.componentRef.setInput('listenerLabel', '1 listener');
    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('isStageFull', false);
    fixture.detectChanges();

    const tile = fixture.nativeElement.querySelector('.listener-tile') as HTMLButtonElement;
    tile.click();
    fixture.detectChanges();

    const items = Array.from(document.querySelectorAll('.mat-mdc-menu-item')) as HTMLButtonElement[];
    const passBtn = items.find((el) => el.textContent?.includes('Invite to speak'));
    const microBtn = items.find((el) => el.textContent?.includes('Micro-Mic · 30 sec'));
    expect(passBtn).toBeDefined();
    expect(microBtn).toBeDefined();
    expect(microBtn?.disabled).toBe(false);

    passBtn?.click();
    expect(emitted).toEqual([{ action: 'invite-mic', listenerId: 'l1' }]);
  });
});
