import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import type { EngagementSnapshot } from '../../../../shared/models/voice-room.model';
import type { RoomListener, RoomSpeaker } from '../../models/live-room.model';
import { RoomEngagementPanel } from './room-engagement-panel';

describe('RoomEngagementPanel', () => {
  const speakers: readonly RoomSpeaker[] = [
    {
      id: 'host-1',
      name: 'Nadia',
      initial: 'N',
      chipClass: 'avatar-chip-blue',
      role: 'host',
      isYou: true,
      muted: false,
      speaking: false,
    },
    {
      id: 'sp-2',
      name: 'Tariq',
      initial: 'T',
      chipClass: 'avatar-chip-warm',
      role: 'speaker',
      muted: false,
      speaking: false,
    },
  ];

  const listeners: readonly RoomListener[] = [
    {
      id: 'l-1',
      name: 'Maya',
      initial: 'M',
      chipClass: 'avatar-chip-green',
      stageRequest: { kind: 'none' },
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RoomEngagementPanel],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  it('renders nothing intrusive for passive listeners when no activities, polls, or bridges are active', () => {
    const fixture = TestBed.createComponent(RoomEngagementPanel);
    fixture.componentRef.setInput('canModerate', false);
    fixture.componentRef.setInput('currentUserId', 'l-1');
    fixture.componentRef.setInput('speakers', speakers);
    fixture.componentRef.setInput('listeners', listeners);
    fixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: Date.now(),
      microMicEnabled: false,
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.engagement-bar')).toBeNull();
    expect(fixture.nativeElement.querySelector('.engage-card')).toBeNull();
    expect(fixture.nativeElement.querySelector('.engagement-floating-banner')).toBeNull();
  });

  it('opens the Engagement Studio modal, applies a Hot Seat starter preset, and emits startActivity', () => {
    const fixture = TestBed.createComponent(RoomEngagementPanel);
    const started: unknown[] = [];
    fixture.componentInstance.startActivity.subscribe((payload) => started.push(payload));

    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('currentUserId', 'host-1');
    fixture.componentRef.setInput('speakers', speakers);
    fixture.componentRef.setInput('listeners', listeners);
    fixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: Date.now(),
      microMicEnabled: false,
    });
    fixture.detectChanges();

    const openBtn = fixture.nativeElement.querySelector(
      '#openActivitiesStudioBtn',
    ) as HTMLButtonElement | null;
    expect(openBtn).not.toBeNull();
    openBtn?.click();
    fixture.detectChanges();

    const presetBtn = document.querySelector('.studio-preset-chip') as HTMLButtonElement | null;
    expect(presetBtn).not.toBeNull();
    presetBtn?.click();
    fixture.detectChanges();

    const launchBtn = document.querySelector('#launchEngagementBtn') as HTMLButtonElement | null;
    expect(launchBtn?.disabled).toBe(false);
    launchBtn?.click();
    fixture.detectChanges();

    expect(started.length).toBe(1);
    expect(started[0]).toMatchObject({
      type: 'HOT_SEAT',
      durationSeconds: 120,
    });

    TestBed.inject(MatDialog).closeAll();
  });

  it('highlights selected Two Truths guess, supports collapsing active cards, and displays reveal outcome', () => {
    const now = Date.now();
    const baseSnapshot: EngagementSnapshot = {
      revision: 2,
      serverNow: now,
      microMicEnabled: true,
      myGuess: 1,
      activity: {
        id: 'act-1',
        type: 'TWO_TRUTHS',
        authorId: 'sp-2',
        startedAt: now - 5_000,
        statements: ['I speak four languages', 'I have never had coffee', 'I once lived in Kyoto'],
        counts: [1, 3, 2],
        oddIndex: null,
      },
      poll: {
        id: 'poll-1',
        question: 'Morning vs evening practice?',
        optionA: 'Morning',
        optionB: 'Evening',
        status: 'OPEN',
        countA: 4,
        countB: 2,
      },
    };

    const fixture = TestBed.createComponent(RoomEngagementPanel);
    const guesses: { activityId: string; choice: number }[] = [];
    fixture.componentInstance.guess.subscribe((g) => guesses.push(g));

    fixture.componentRef.setInput('canModerate', false);
    fixture.componentRef.setInput('currentUserId', 'l-1');
    fixture.componentRef.setInput('canJoinMicroMic', true);
    fixture.componentRef.setInput('speakers', speakers);
    fixture.componentRef.setInput('listeners', listeners);
    fixture.componentRef.setInput('snapshot', baseSnapshot);
    fixture.detectChanges();

    const options = fixture.nativeElement.querySelectorAll(
      '.truth-option.is-interactive',
    ) as NodeListOf<HTMLButtonElement>;
    expect(options.length).toBe(3);
    expect(options[1]?.classList.contains('is-selected')).toBe(true);

    options[2]?.click();
    expect(guesses).toEqual([{ activityId: 'act-1', choice: 2 }]);

    const collapseBtn = fixture.nativeElement.querySelector(
      '.engage-collapse-btn',
    ) as HTMLButtonElement | null;
    collapseBtn?.click();
    fixture.detectChanges();
    const collapsedBar = fixture.nativeElement.querySelector('.engagement-collapsed-bar');
    expect(collapsedBar?.textContent).toContain('Two truths');
    expect(collapsedBar?.textContent).toContain('Poll');

    (collapsedBar as HTMLButtonElement | null)?.click();
    fixture.componentRef.setInput('snapshot', {
      ...baseSnapshot,
      activity: { ...baseSnapshot.activity!, oddIndex: 1 },
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.truth-feedback')?.textContent).toContain(
      'You spotted the odd one!',
    );
  });

  it('shows non-blocking floating banners for Mic Invite and expired 30s Micro-Mic turns', () => {
    const now = Date.now();
    const fixture = TestBed.createComponent(RoomEngagementPanel);
    const responses: { inviteId: string; accept: boolean }[] = [];
    const extensions: string[] = [];
    fixture.componentInstance.respondToMicInvite.subscribe((r) => responses.push(r));
    fixture.componentInstance.extendMicroMic.subscribe((id) => extensions.push(id));

    fixture.componentRef.setInput('currentUserId', 'micro-you');
    fixture.componentRef.setInput('speakers', [
      ...speakers,
      {
        id: 'micro-you',
        name: 'Maya',
        initial: 'M',
        chipClass: 'avatar-chip-green',
        role: 'speaker',
        isYou: true,
        muted: false,
        speaking: false,
        seatMode: 'MICRO_MIC',
        softExpiresAt: now - 1_000,
      },
    ]);
    fixture.componentRef.setInput('micInvite', {
      id: 'inv-1',
      inviterId: 'host-1',
      expiresAt: now + 30_000,
      note: 'Share your coffee opinion!',
    });
    fixture.componentRef.setInput('snapshot', {
      revision: 3,
      serverNow: now,
      microMicEnabled: true,
    });
    fixture.detectChanges();

    const inviteBanner = fixture.nativeElement.querySelector('.mic-invite-banner');
    expect(inviteBanner?.textContent).toContain('Nadia invited you to speak');
    expect(inviteBanner?.textContent).toContain('Share your coffee opinion!');
    (inviteBanner?.querySelectorAll('button')[1] as HTMLButtonElement | undefined)?.click();
    expect(responses).toEqual([{ inviteId: 'inv-1', accept: true }]);

    const microBanner = fixture.nativeElement.querySelector('.micro-mic-banner');
    expect(microBanner?.classList.contains('is-expired')).toBe(true);
    expect(microBanner?.textContent).toContain('Your 30s quick turn is up');
    (microBanner?.querySelectorAll('button')[1] as HTMLButtonElement | undefined)?.click();
    expect(extensions).toEqual(['micro-you']);
  });
});
