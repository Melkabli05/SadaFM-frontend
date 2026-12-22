import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { DiscussionMessage, RoomSpeaker } from '../../models/live-room.model';
import { RoomStage } from './room-stage';

describe('RoomStage', () => {
  const sampleSpeakers: readonly RoomSpeaker[] = [
    {
      id: 'host-you',
      name: 'Jilali',
      initial: 'J',
      chipClass: 'speaker-avatar-host',
      role: 'host',
      isYou: true,
      muted: true,
      speaking: false,
    },
    {
      id: 'elena',
      name: 'Elena',
      initial: 'E',
      chipClass: 'avatar-chip-lav',
      role: 'speaker',
      muted: false,
      speaking: true,
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RoomStage],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  it('should render speaker tiles, speaking state, muted state, and open seat', () => {
    const fixture = TestBed.createComponent(RoomStage);
    fixture.componentRef.setInput('speakers', sampleSpeakers);
    fixture.componentRef.setInput('maxSeats', 8);
    fixture.componentRef.setInput('hasOpenSeat', true);
    fixture.detectChanges();

    const tiles: NodeListOf<HTMLButtonElement> = fixture.nativeElement.querySelectorAll(
      '.speaker-tile:not(.speaker-tile-open)',
    );
    expect(tiles.length).toBe(2);
    expect(tiles[0]?.classList.contains('is-muted')).toBe(true);
    expect(tiles[1]?.classList.contains('is-speaking')).toBe(true);
    const claim = vi.fn();
    fixture.componentInstance.claimSeat.subscribe(claim);
    fixture.nativeElement.querySelector('#openSeatButton').click();
    expect(claim).toHaveBeenCalledOnce();
  });

  it('renders the full server roster when the stage has no open seat', () => {
    const eightSpeakers: RoomSpeaker[] = Array.from({ length: 8 }, (_, idx) => ({
      id: `sp-${idx}`,
      name: `Speaker ${idx + 1}`,
      initial: `${idx + 1}`,
      chipClass: 'avatar-chip-blue',
      role: idx === 0 ? 'host' : 'speaker',
      muted: false,
      speaking: idx === 0,
    }));

    const fixture = TestBed.createComponent(RoomStage);
    fixture.componentRef.setInput('speakers', eightSpeakers);
    fixture.componentRef.setInput('maxSeats', 8);
    fixture.detectChanges();

    const tiles = fixture.nativeElement.querySelectorAll('.speaker-tile:not(.speaker-tile-open)');
    expect(tiles.length).toBe(8);
    expect(fixture.nativeElement.querySelector('#openSeatButton')).toBeNull();
    expect(fixture.componentInstance.stageColumns()).toBe(4);
  });

  it('renders reconnecting state on speakers and hides self-mute when canUseMic is false', () => {
    const fixture = TestBed.createComponent(RoomStage);
    fixture.componentRef.setInput('speakers', [
      { ...sampleSpeakers[0]!, reconnecting: false },
      { ...sampleSpeakers[1]!, reconnecting: true },
    ]);
    fixture.componentRef.setInput('maxSeats', 8);
    fixture.componentRef.setInput('canUseMic', false);
    fixture.detectChanges();

    const reconnectingTile = fixture.nativeElement.querySelector(
      '[data-speaker-id="elena"]',
    ) as HTMLButtonElement | null;
    expect(reconnectingTile?.classList.contains('is-reconnecting')).toBe(true);
    expect(reconnectingTile?.textContent).toContain('Reconnecting');
    expect(fixture.componentInstance.canMuteSpeaker(sampleSpeakers[0]!)).toBe(false);
  });

  it('renders animated Noto Emoji for live stage reactions and speaker reaction badges', () => {
    const fixture = TestBed.createComponent(RoomStage);
    fixture.componentRef.setInput('speakers', sampleSpeakers);
    fixture.componentRef.setInput('maxSeats', 8);
    fixture.componentRef.setInput('stageReactions', [
      { id: 1, userId: 'elena', emoji: '❤️', reactorName: 'Elena', count: 2, lane: 0 },
      { id: 2, userId: 'omar', emoji: '👏', reactorName: 'Omar', count: 1, lane: 1 },
    ]);
    fixture.componentRef.setInput('speakerReactions', new Map([['elena', '❤️']]));
    fixture.detectChanges();

    const stageEmoji = fixture.nativeElement.querySelector(
      '.stage-reaction-emoji app-animated-emoji',
    );
    const badgeEmoji = fixture.nativeElement.querySelector(
      '.speaker-badge-reaction app-animated-emoji',
    );
    const reactionIds = [...fixture.nativeElement.querySelectorAll('.stage-reaction')].map(
      (el: Element) => el.id,
    );
    expect(reactionIds).toEqual(['stageReaction-1', 'stageReaction-2']);
    expect(stageEmoji?.getAttribute('data-animated')).toBe('true');
    expect(stageEmoji?.querySelector('source')?.getAttribute('srcset')).toContain(
      '/2764_fe0f/512.webp',
    );
    expect(badgeEmoji?.getAttribute('data-animated')).toBe('true');
    expect(badgeEmoji?.querySelector('source')?.getAttribute('srcset')).toContain(
      '/2764_fe0f/512.webp',
    );
  });

  it('distinguishes host-muted speakers, toggles mute/unmute mic and chat, and respects moderator hierarchy', () => {
    const fixture = TestBed.createComponent(RoomStage);
    const speakers: readonly RoomSpeaker[] = [
      {
        ...sampleSpeakers[0]!,
        id: 'host-1',
        isYou: false,
        role: 'host',
        muted: false,
      },
      {
        ...sampleSpeakers[1]!,
        id: 'mod-you',
        name: 'Mod',
        isYou: true,
        role: 'speaker',
        muted: false,
        speaking: false,
      },
      {
        id: 'sp-2',
        name: 'Tariq',
        initial: 'T',
        chipClass: 'avatar-chip-blue',
        role: 'speaker',
        muted: true,
        muteReason: 'host',
        speaking: false,
      },
    ];
    fixture.componentRef.setInput('speakers', speakers);
    fixture.componentRef.setInput('maxSeats', 8);
    fixture.componentRef.setInput('isHost', false);
    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('hostId', 'host-1');
    fixture.componentRef.setInput('moderatorIds', new Set(['mod-you']));
    fixture.componentRef.setInput('chatMutedUsers', new Set(['sp-2']));
    fixture.detectChanges();

    const hostMutedBadge = fixture.nativeElement.querySelector(
      '[data-speaker-id="sp-2"] .speaker-badge-mic',
    ) as HTMLElement | null;
    expect(hostMutedBadge?.classList.contains('is-host-muted')).toBe(true);
    expect(hostMutedBadge?.getAttribute('title')).toBe('Muted by host');
    expect(
      fixture.nativeElement.querySelector('[data-speaker-id="sp-2"]')?.getAttribute('aria-label'),
    ).toContain('muted by host');

    // Non-color cue: an unmuted speaker who is not you still gets a mic badge.
    const micOnBadge = fixture.nativeElement.querySelector(
      '[data-speaker-id="host-1"] .speaker-badge-mic',
    ) as HTMLElement | null;
    expect(micOnBadge?.getAttribute('title')).toBe('Mic on');
    expect(micOnBadge?.textContent).toContain('mic');

    // Moderator can moderate regular speaker, cannot moderate host, and cannot transfer host
    expect(fixture.componentInstance.canModerateTarget(speakers[0]!)).toBe(false);
    expect(fixture.componentInstance.canModerateTarget(speakers[2]!)).toBe(true);
    expect(fixture.componentInstance.canTransferHost(speakers[2]!)).toBe(false);
    expect(fixture.componentInstance.isHostMuted(speakers[2]!)).toBe(true);

    const actionSpy = vi.fn();
    fixture.componentInstance.speakerAction.subscribe(actionSpy);
    const tariqTile = fixture.nativeElement.querySelector(
      '[data-speaker-id="sp-2"]',
    ) as HTMLButtonElement;
    tariqTile.click();
    fixture.detectChanges();

    const menuButtons = Array.from(
      document.querySelectorAll<HTMLButtonElement>('.mat-mdc-menu-panel button[mat-menu-item]'),
    );
    const unmuteBtn = menuButtons.find((b) => b.textContent?.includes('Unmute microphone'));
    const unmuteChatBtn = menuButtons.find((b) => b.textContent?.includes('Unmute comments'));
    expect(unmuteBtn).toBeTruthy();
    expect(unmuteChatBtn).toBeTruthy();
    expect(menuButtons.some((b) => b.textContent?.includes('Move to audience'))).toBe(true);
    expect(menuButtons.some((b) => b.textContent?.includes('Transfer host'))).toBe(false);
    expect(document.querySelectorAll('.mat-mdc-menu-panel mat-divider').length).toBe(2);

    unmuteBtn?.click();
    expect(actionSpy).toHaveBeenCalledWith({ action: 'unmute', speaker: speakers[2] });
  });

  it('flags possible echo speakers for hosts/moderators when another speaker activates while local user speaks', () => {
    const fixture = TestBed.createComponent(RoomStage);
    const speakers: readonly RoomSpeaker[] = [
      {
        id: 'host-you',
        name: 'Jilali',
        initial: 'J',
        chipClass: 'speaker-avatar-host',
        role: 'host',
        isYou: true,
        muted: false,
        speaking: true,
      },
      {
        id: 'echo-user',
        name: 'Tariq',
        initial: 'T',
        chipClass: 'avatar-chip-blue',
        role: 'speaker',
        muted: false,
        speaking: true,
      },
      {
        id: 'quiet-user',
        name: 'Elena',
        initial: 'E',
        chipClass: 'avatar-chip-lav',
        role: 'speaker',
        muted: false,
        speaking: false,
      },
    ];

    fixture.componentRef.setInput('speakers', speakers);
    fixture.componentRef.setInput('maxSeats', 6);
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('hostId', 'host-you');
    fixture.detectChanges();

    expect(fixture.componentInstance.isPossibleEcho(speakers[1]!)).toBe(true);
    expect(fixture.componentInstance.isPossibleEcho(speakers[2]!)).toBe(false);

    const echoTile = fixture.nativeElement.querySelector(
      '[data-speaker-id="echo-user"]',
    ) as HTMLButtonElement;
    expect(echoTile.getAttribute('data-possible-echo')).toBe('true');

    echoTile.click();
    fixture.detectChanges();
    const menuButtons = Array.from(
      document.querySelectorAll<HTMLButtonElement>('.mat-mdc-menu-panel button[mat-menu-item]'),
    );
    expect(menuButtons.some((b) => b.textContent?.includes('Mute microphone'))).toBe(true);
  });

  it('groups host speaker actions and uses the concise Make host label', () => {
    const fixture = TestBed.createComponent(RoomStage);
    fixture.componentRef.setInput('speakers', sampleSpeakers);
    fixture.componentRef.setInput('maxSeats', 8);
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('hostId', 'host-you');
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('[data-speaker-id="elena"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    const menuItems = Array.from(
      document.querySelectorAll<HTMLButtonElement>('.mat-mdc-menu-panel button[mat-menu-item]'),
    );
    expect(menuItems.some((item) => item.textContent?.includes('Mute microphone'))).toBe(true);
    expect(menuItems.some((item) => item.textContent?.includes('Move to audience'))).toBe(true);
    expect(menuItems.some((item) => item.textContent?.includes('View profile'))).toBe(true);
    expect(menuItems.some((item) => item.textContent?.includes('Mute comments'))).toBe(true);
    expect(menuItems.some((item) => item.textContent?.includes('Make host'))).toBe(true);
    expect(menuItems.some((item) => item.textContent?.includes('Remove from room'))).toBe(true);
    expect(document.querySelector('.mat-mdc-menu-panel .ca-chip-inline')).toBeNull();
    expect(document.querySelectorAll('.mat-mdc-menu-panel mat-divider').length).toBe(2);
  });

  it('renders a pinned stage note card with author, long-note toggle, and moderator unpin', () => {
    const fixture = TestBed.createComponent(RoomStage);
    const longPinned: DiscussionMessage = {
      id: 'pin-1',
      author: 'Amira',
      avatarText: 'A',
      avatarClass: 'avatar-chip-blue',
      isHost: true,
      timeLabel: '20:14',
      text: 'Share one idiom you heard in conversation this week, explain the setting where it makes sense, and try using it naturally in a short sentence.',
      reactions: [],
    };
    const unpinSpy = vi.fn();
    fixture.componentInstance.unpinMessage.subscribe(unpinSpy);
    fixture.componentRef.setInput('speakers', sampleSpeakers);
    fixture.componentRef.setInput('maxSeats', 8);
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('pinnedMessage', longPinned);
    fixture.detectChanges();

    const banner = fixture.nativeElement.querySelector(
      '#pinnedMessageBanner',
    ) as HTMLElement | null;
    expect(banner).toBeTruthy();
    expect(banner?.textContent).toContain('Amira');
    expect(banner?.textContent).toContain('Host');
    expect(banner?.textContent).toContain('Share one idiom');

    const textEl = banner?.querySelector('.stage-pinned-text') as HTMLElement | null;
    expect(textEl?.getAttribute('dir')).toBe('auto');
    expect(textEl?.classList.contains('is-expanded')).toBe(false);

    const moreBtn = banner?.querySelector('.stage-pinned-more') as HTMLButtonElement | null;
    expect(moreBtn?.textContent?.trim()).toBe('Show more');
    moreBtn?.click();
    fixture.detectChanges();
    expect(textEl?.classList.contains('is-expanded')).toBe(true);
    expect(moreBtn?.textContent?.trim()).toBe('Show less');

    const unpinBtn = banner?.querySelector(
      '[aria-label="Unpin message"]',
    ) as HTMLButtonElement | null;
    expect(unpinBtn).toBeTruthy();
    unpinBtn?.click();
    expect(unpinSpy).toHaveBeenCalledOnce();

    fixture.componentRef.setInput('isHost', false);
    fixture.componentRef.setInput('canModerate', false);
    fixture.detectChanges();
    expect(banner?.querySelector('[aria-label="Unpin message"]')).toBeNull();
  });

  it('renders pinned language corrections cleanly without cluttered badges', () => {
    const fixture = TestBed.createComponent(RoomStage);
    const pinnedCorrection: DiscussionMessage = {
      id: 'pin-corr',
      author: 'Tariq',
      avatarText: 'T',
      avatarClass: 'avatar-chip-green',
      timeLabel: '20:18',
      text: 'I am agree → I agree',
      correction: {
        originalParts: [
          { text: 'I', changed: false },
          { text: 'am', changed: true },
          { text: 'agree', changed: false },
        ],
        correctedParts: [
          { text: 'I', changed: false },
          { text: 'agree', changed: true },
        ],
        tip: 'Drop "am" before agree.',
        status: 'PENDING',
        canResolve: false,
      },
      reactions: [],
    };
    fixture.componentRef.setInput('speakers', sampleSpeakers);
    fixture.componentRef.setInput('maxSeats', 8);
    fixture.componentRef.setInput('pinnedMessage', pinnedCorrection);
    fixture.detectChanges();

    const banner = fixture.nativeElement.querySelector('#pinnedMessageBanner') as HTMLElement;
    expect(banner.textContent).toContain('Tariq');
    expect(banner.querySelector('.stage-pinned-orig')?.textContent?.trim()).toBe('I am agree');
    expect(banner.querySelector('.stage-pinned-revised')?.textContent?.trim()).toBe('I agree');
    expect(banner.querySelector('.stage-pinned-tip')?.textContent?.trim()).toBe(
      'Drop "am" before agree.',
    );
  });

  it('shows 30s mic badge and Extend Micro-Mic action for MICRO_MIC stage speakers', () => {
    const fixture = TestBed.createComponent(RoomStage);
    const microSpeaker: RoomSpeaker = {
      id: 'micro-1',
      name: 'Nadia',
      initial: 'N',
      chipClass: 'avatar-chip-warm',
      role: 'speaker',
      seatMode: 'MICRO_MIC',
      muted: false,
      speaking: true,
    };
    const actionSpy = vi.fn();
    fixture.componentInstance.speakerAction.subscribe(actionSpy);
    fixture.componentRef.setInput('speakers', [sampleSpeakers[0]!, microSpeaker]);
    fixture.componentRef.setInput('maxSeats', 8);
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('hostId', 'host-you');
    fixture.detectChanges();

    const tile = fixture.nativeElement.querySelector(
      '[data-speaker-id="micro-1"]',
    ) as HTMLButtonElement;
    expect(tile.querySelector('.speaker-role-tag.is-micro-mic')?.textContent?.trim()).toBe(
      '30s mic',
    );
    expect(tile.getAttribute('aria-label')).toContain('30-second Micro-Mic speaker');

    tile.click();
    fixture.detectChanges();
    const menuButtons = Array.from(
      document.querySelectorAll<HTMLButtonElement>('.mat-mdc-menu-panel button[mat-menu-item]'),
    );
    const extendBtn = menuButtons.find((b) =>
      b.textContent?.includes('Extend Micro-Mic (+30 sec)'),
    );
    expect(extendBtn).toBeTruthy();
    extendBtn?.click();
    expect(actionSpy).toHaveBeenCalledWith({ action: 'extend-micro-mic', speaker: microSpeaker });
  });

  it('opens profile directly without a menu when clicking a stage avatar with only View profile available', () => {
    const fixture = TestBed.createComponent(RoomStage);
    const hostSpeaker: RoomSpeaker = {
      id: 'host-1',
      name: 'TaziRiy',
      initial: 'T',
      chipClass: 'speaker-avatar-host',
      role: 'host',
      isYou: false,
      muted: true,
      speaking: false,
    };
    const selfSpeaker: RoomSpeaker = {
      id: 'self-speaker',
      name: 'Nadia',
      initial: 'N',
      chipClass: 'avatar-chip-lav',
      role: 'speaker',
      isYou: true,
      muted: true,
      speaking: false,
    };
    const otherSpeaker: RoomSpeaker = {
      id: 'other-speaker',
      name: 'Elena',
      initial: 'E',
      chipClass: 'avatar-chip-blue',
      role: 'speaker',
      isYou: false,
      muted: false,
      speaking: true,
    };

    const actionSpy = vi.fn();
    fixture.componentInstance.speakerAction.subscribe(actionSpy);
    fixture.componentRef.setInput('speakers', [hostSpeaker, selfSpeaker, otherSpeaker]);
    fixture.componentRef.setInput('maxSeats', 8);
    fixture.componentRef.setInput('isHost', false);
    fixture.componentRef.setInput('canModerate', false);
    fixture.componentRef.setInput('hostId', 'host-1');
    fixture.detectChanges();

    const hostTile = fixture.nativeElement.querySelector(
      '[data-speaker-id="host-1"]',
    ) as HTMLButtonElement;
    const otherTile = fixture.nativeElement.querySelector(
      '[data-speaker-id="other-speaker"]',
    ) as HTMLButtonElement;
    const selfTile = fixture.nativeElement.querySelector(
      '[data-speaker-id="self-speaker"]',
    ) as HTMLButtonElement;

    expect(hostTile.getAttribute('aria-label')).toContain('View profile');
    expect(hostTile.getAttribute('aria-haspopup')).toBeNull();

    hostTile.click();
    fixture.detectChanges();
    expect(document.querySelectorAll('.mat-mdc-menu-panel').length).toBe(0);
    expect(actionSpy).toHaveBeenCalledWith({ action: 'profile', speaker: hostSpeaker });

    otherTile.click();
    fixture.detectChanges();
    expect(document.querySelectorAll('.mat-mdc-menu-panel').length).toBe(0);
    expect(actionSpy).toHaveBeenCalledWith({ action: 'profile', speaker: otherSpeaker });

    selfTile.click();
    fixture.detectChanges();
    const menuButtons = Array.from(
      document.querySelectorAll<HTMLButtonElement>('.mat-mdc-menu-panel button[mat-menu-item]'),
    );
    expect(menuButtons.some((b) => b.textContent?.includes('View profile'))).toBe(true);
    expect(menuButtons.some((b) => b.textContent?.includes('Leave stage'))).toBe(true);
  });
});
