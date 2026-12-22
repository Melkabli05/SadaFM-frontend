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

  it('uses one disclosure and a reachable listener strip for small mobile audiences', () => {
    const fixture = TestBed.createComponent(RoomAudience);
    fixture.componentRef.setInput('listeners', listeners);
    fixture.componentRef.setInput('listenerLabel', '2 listeners');
    fixture.componentRef.setInput('compact', true);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const toggle = root.querySelector<HTMLButtonElement>('#audienceToggle')!;
    expect(root.querySelector('.audience-section.is-compact-strip')).not.toBeNull();
    expect(root.querySelectorAll('#audienceCount')).toHaveLength(1);
    expect(toggle.getAttribute('aria-label')).toBe('Hide 2 listeners');
    expect(root.querySelectorAll('.listener-tile')).toHaveLength(2);
    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-label')).toBe('Show 2 listeners');
    expect(root.querySelector('#audienceList')).toBeNull();

    toggle.click();
    fixture.componentRef.setInput('hasMore', true);
    fixture.detectChanges();
    expect(root.querySelector('.audience-section.is-compact-strip')).toBeNull();
    expect(root.textContent).toContain('Show more');
  });

  it('switches to a non-horizontal listener view without duplicating participants', () => {
    const fixture = TestBed.createComponent(RoomAudience);
    fixture.componentRef.setInput('listeners', [
      ...listeners,
      { ...listeners[0]!, id: 'l3' },
      { ...listeners[0]!, id: 'l4' },
    ]);
    fixture.componentRef.setInput('listenerLabel', '4 listeners');
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const toggle = root.querySelector<HTMLButtonElement>(
      'button[aria-controls="audienceList"][aria-pressed]',
    )!;
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    toggle.click();
    fixture.detectChanges();

    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(root.querySelector('#audienceList')?.classList.contains('is-list-view')).toBe(true);
    expect(root.querySelectorAll('#audienceList [role="listitem"]')).toHaveLength(4);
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

  it('groups request, social, and moderation actions for a raised hand', () => {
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

    const tiles = fixture.nativeElement.querySelectorAll(
      '.listener-tile',
    ) as NodeListOf<HTMLButtonElement>;
    // Open menu for Maya (none) when stage has open seats -> stage and mic invitations are distinct
    tiles[0]?.click();
    fixture.detectChanges();
    let items = Array.from(document.querySelectorAll('.mat-mdc-menu-item')) as HTMLButtonElement[];
    expect(items.some((el) => el.textContent?.includes('Invite to stage') && !el.disabled)).toBe(
      true,
    );
    expect(items.some((el) => el.textContent?.includes('Invite to mic') && !el.disabled)).toBe(
      true,
    );

    // Close menu and open menu for Sofia (handRaised) -> request actions, never invitations
    document.querySelector<HTMLElement>('.cdk-overlay-backdrop')?.click();
    tiles[1]?.click();
    fixture.detectChanges();
    items = Array.from(document.querySelectorAll('.mat-mdc-menu-item')) as HTMLButtonElement[];
    expect(items.some((el) => el.textContent?.includes('Invite to stage'))).toBe(false);
    expect(items.some((el) => el.textContent?.includes('Invite to mic'))).toBe(false);
    const acceptBtn = items.find((el) => el.textContent?.includes('Accept request'));
    expect(acceptBtn).toBeDefined();
    expect(acceptBtn?.disabled).toBe(false);
    expect(items.some((el) => el.textContent?.includes('Decline request'))).toBe(true);
    expect(items.some((el) => el.textContent?.includes('View profile'))).toBe(true);
    expect(items.some((el) => el.textContent?.includes('Mute comments'))).toBe(true);
    expect(items.some((el) => el.textContent?.includes('Remove from room'))).toBe(true);
    expect(document.querySelectorAll('.mat-mdc-menu-panel mat-divider').length).toBe(2);
    expect(document.querySelector('.mat-mdc-menu-panel .menu-item-primary')).not.toBeNull();
    acceptBtn?.click();
    expect(emitted).toEqual([{ action: 'approve', listenerId: 'l2' }]);
  });

  it('keeps request labels concise and exposes the stage-full reason accessibly', () => {
    const fixture = TestBed.createComponent(RoomAudience);
    fixture.componentRef.setInput('listeners', listeners);
    fixture.componentRef.setInput('listenerLabel', '2 listeners');
    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('isStageFull', true);
    fixture.detectChanges();

    const tiles = fixture.nativeElement.querySelectorAll(
      '.listener-tile',
    ) as NodeListOf<HTMLButtonElement>;
    tiles[0]?.click();
    fixture.detectChanges();
    let items = Array.from(document.querySelectorAll('.mat-mdc-menu-item')) as HTMLButtonElement[];
    const disabledInvite = items.find((el) => el.textContent?.includes('Invite to stage'));
    expect(disabledInvite?.disabled).toBe(true);
    expect(disabledInvite?.getAttribute('aria-label')).toContain('stage is full');

    document.querySelector<HTMLElement>('.cdk-overlay-backdrop')?.click();
    tiles[1]?.click();
    fixture.detectChanges();
    items = Array.from(document.querySelectorAll('.mat-mdc-menu-item')) as HTMLButtonElement[];
    const disabledAccept = items.find((el) => el.textContent?.includes('Accept request'));
    const declineBtn = items.find((el) => el.textContent?.includes('Decline request'));
    expect(disabledAccept?.disabled).toBe(true);
    expect(disabledAccept?.getAttribute('aria-label')).toContain('stage is full');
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

    const tiles = fixture.nativeElement.querySelectorAll(
      '.listener-tile',
    ) as NodeListOf<HTMLButtonElement>;
    expect(tiles[0]?.classList.contains('is-invited')).toBe(true);
    expect(tiles[0]?.querySelector('.listener-badge-invited')).not.toBeNull();
    expect(tiles[0]?.getAttribute('aria-label')).toContain('stage invite pending');

    expect(tiles[1]?.classList.contains('is-hand-raised')).toBe(true);
    expect(tiles[1]?.classList.contains('is-invited')).toBe(true);
    expect(tiles[1]?.getAttribute('aria-label')).toContain('hand raised, stage invite pending');

    tiles[0]?.click();
    fixture.detectChanges();
    let items = Array.from(document.querySelectorAll('.mat-mdc-menu-item')) as HTMLButtonElement[];
    expect(items.some((el) => el.textContent?.includes('Invite to stage'))).toBe(false);
    const cancelBtn = items.find((el) => el.textContent?.includes('Cancel invite'));
    expect(cancelBtn).toBeDefined();
    cancelBtn?.click();

    tiles[1]?.click();
    fixture.detectChanges();
    items = Array.from(document.querySelectorAll('.mat-mdc-menu-item')) as HTMLButtonElement[];
    const acceptBothBtn = items.find((el) => el.textContent?.includes('Accept request'));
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

  it('does not expose moderation or stage actions for the current listener', () => {
    const fixture = TestBed.createComponent(RoomAudience);
    const emitted: { action: string; listenerId: string }[] = [];
    fixture.componentInstance.listenerAction.subscribe((ev) =>
      emitted.push({ action: ev.action, listenerId: ev.listener.id }),
    );
    fixture.componentRef.setInput('listeners', [listeners[0]!]);
    fixture.componentRef.setInput('listenerLabel', '1 listener');
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('currentUserId', 'l1');
    fixture.detectChanges();

    expect(fixture.componentInstance.hasListenerMenuActions(listeners[0]!)).toBe(false);
    expect(fixture.componentInstance.canModerateTarget(listeners[0]!)).toBe(false);

    (fixture.nativeElement.querySelector('.listener-tile') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(document.querySelector('.mat-mdc-menu-panel')).toBeNull();
    expect(emitted).toEqual([{ action: 'profile', listenerId: 'l1' }]);
  });

  it('offers host handoff and moderation actions without the redundant Host badge', () => {
    const fixture = TestBed.createComponent(RoomAudience);
    fixture.componentRef.setInput('listeners', [listeners[0]!]);
    fixture.componentRef.setInput('listenerLabel', '1 listener');
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('currentUserId', 'host-id');
    fixture.componentRef.setInput('hostId', 'host-id');
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('.listener-tile') as HTMLButtonElement).click();
    fixture.detectChanges();

    const items = Array.from(
      document.querySelectorAll<HTMLButtonElement>('.mat-mdc-menu-panel button[mat-menu-item]'),
    );
    expect(items.some((item) => item.textContent?.includes('Make host'))).toBe(true);
    expect(items.some((item) => item.textContent?.includes('Remove from room'))).toBe(true);
    expect(document.querySelector('.mat-mdc-menu-panel .ca-chip-inline')).toBeNull();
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
    expect(tile?.querySelector('.user-identity-name')?.textContent?.trim()).toBe('Guest');
    expect(tile?.querySelector('.user-identity-avatar img')).toBeNull();
    expect(tile?.querySelector('.user-identity-avatar')?.textContent?.trim()).toBe('G');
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

  it('offers distinct stage, mic, and 30-second Micro-Mic actions to moderators', () => {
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

    const items = Array.from(
      document.querySelectorAll('.mat-mdc-menu-item'),
    ) as HTMLButtonElement[];
    const passBtn = items.find((el) => el.textContent?.includes('Invite to mic'));
    const stageInviteBtn = items.find((el) => el.textContent?.includes('Invite to stage'));
    const microBtn = items.find((el) => el.textContent?.includes('Micro-Mic · 30 sec'));
    expect(passBtn).toBeDefined();
    expect(stageInviteBtn).toBeDefined();
    expect(microBtn).toBeDefined();
    expect(microBtn?.disabled).toBe(false);

    passBtn?.click();
    expect(emitted).toEqual([{ action: 'invite-mic', listenerId: 'l1' }]);
  });
});
