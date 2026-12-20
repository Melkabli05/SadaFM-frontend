import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { Subject } from 'rxjs';
import { PreferencesStore } from '../../../../core/preferences/preferences.store';
import type { EngagementSnapshot } from '../../../../shared/models/voice-room.model';
import type { RoomListener, RoomSpeaker } from '../../models/live-room.model';
import type { EngagementSuggestion } from '../../models/engagement-suggestion.model';
import { RoomEngagementPanel } from './room-engagement-panel';

const TEST_ENGAGEMENT_CONTENT: readonly EngagementSuggestion[] = [
  {
    id: 'test-hot-seat-science',
    mode: 'HOT_SEAT',
    text: 'Should cities make public transport free?',
    categoryId: 'science',
    categoryLabel: 'Science & Nature',
  },
  {
    id: 'test-quiz-science-neutron',
    mode: 'QUIZ_ROUND',
    text: 'What particle has zero electric charge?',
    options: ['Neutron', 'Proton', 'Electron', 'Positron'],
    answerIndex: 0,
    categoryId: 'science',
    categoryLabel: 'Science & Nature',
  },
  {
    id: 'test-quiz-science-atom',
    mode: 'QUIZ_ROUND',
    text: 'Which particle is found in an atomic nucleus?',
    options: ['Proton', 'Electron', 'Photon', 'Neutrino'],
    answerIndex: 0,
    categoryId: 'science',
    categoryLabel: 'Science & Nature',
  },
  {
    id: 'test-quiz-science-gravity',
    mode: 'QUIZ_ROUND',
    text: 'Which force keeps planets in orbit?',
    options: ['Gravity', 'Friction', 'Magnetism', 'Pressure'],
    answerIndex: 0,
    categoryId: 'science',
    categoryLabel: 'Science & Nature',
  },
  {
    id: 'test-quiz-geography-river',
    mode: 'QUIZ_ROUND',
    text: 'Which river flows through Cairo?',
    options: ['Nile', 'Amazon', 'Danube', 'Thames'],
    answerIndex: 0,
    categoryId: 'geography',
    categoryLabel: 'Geography & Travel',
  },
  {
    id: 'test-word-science',
    mode: 'WORD_CHALLENGE',
    text: 'A vehicle that runs on rails.',
    answerText: 'train',
    categoryId: 'geography',
    categoryLabel: 'Geography & Travel',
  },
  {
    id: 'test-word-compass',
    mode: 'WORD_CHALLENGE',
    text: 'An instrument that always points north.',
    answerText: 'compass',
    categoryId: 'geography',
    categoryLabel: 'Geography & Travel',
  },
  {
    id: 'test-word-telescope',
    mode: 'WORD_CHALLENGE',
    text: 'Optical tool used to observe distant stars.',
    answerText: 'telescope',
    categoryId: 'science',
    categoryLabel: 'Science & Nature',
  },
  {
    id: 'test-story-science',
    mode: 'FINISH_SENTENCE',
    text: 'The lab was quiet until one small light began to blink…',
    categoryId: 'science',
    categoryLabel: 'Science & Nature',
  },
];

function createPanelFixture() {
  const fixture = TestBed.createComponent(RoomEngagementPanel);
  fixture.componentRef.setInput('contentSuggestions', TEST_ENGAGEMENT_CONTENT);
  return fixture;
}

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
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: PreferencesStore,
          useValue: { preferences: () => undefined },
        },
      ],
    }).compileComponents();
  });

  it('keeps the Word Clue guess field during typing and shows numbers only at the end', () => {
    const fixture = createPanelFixture();
    const now = Date.now();
    const host = fixture.nativeElement as HTMLElement;
    const wordRound = (seconds: number): EngagementSnapshot => ({
      revision: 1,
      serverNow: now,
      microMicEnabled: false,
      activity: {
        id: 'word-typing',
        authorId: 'host-1',
        type: 'WORD_CHALLENGE',
        startedAt: now,
        endsAt: now + seconds * 1000,
        prompt: 'A vehicle that runs on rails.',
        wordMask: '_ _ _ _ _',
      },
    });
    fixture.componentRef.setInput('currentUserId', 'sp-2');
    fixture.componentRef.setInput('canSendChat', true);
    fixture.componentRef.setInput('snapshot', wordRound(30));
    fixture.detectChanges();
    const guess = host.querySelector<HTMLInputElement>('#wordGuessInput');
    expect(guess).not.toBeNull();
    guess?.focus();
    fixture.componentRef.setInput('keyboardOpen', true);
    fixture.detectChanges();
    expect(host.querySelector('#wordGuessInput')).toBe(guess);
    expect(document.activeElement).toBe(guess);
    expect(host.querySelector('.engage-word-countdown')).toBeNull();

    fixture.componentRef.setInput('snapshot', wordRound(8));
    fixture.componentInstance.now.set(now);
    fixture.detectChanges();
    expect(fixture.componentInstance.activitySeconds()).toBeLessThanOrEqual(10);
    expect(host.querySelector('.engage-word-countdown')?.textContent?.trim()).toBe(
      `${fixture.componentInstance.activitySeconds()}s`,
    );
    expect(host.querySelector('.engage-word-countdown')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('reveals a Word Clue answer only after confirmation for the same round', () => {
    let decision = new Subject<boolean>();
    const open = vi.fn(() => {
      const result = (decision = new Subject<boolean>());
      return { afterClosed: () => result };
    });
    const close = (confirmed: boolean) => {
      decision.next(confirmed);
      decision.complete();
    };
    TestBed.overrideProvider(MatDialog, { useValue: { getDialogById: () => undefined, open } });
    const fixture = createPanelFixture();
    const now = Date.now();
    const host = fixture.nativeElement as HTMLElement;
    const revealed: string[] = [];
    fixture.componentInstance.revealActivity.subscribe((id) => revealed.push(id));
    const update = (startedAt: number) => {
      fixture.componentRef.setInput('snapshot', {
        revision: 1,
        serverNow: now,
        microMicEnabled: false,
        activity: {
          id: 'word-reveal',
          authorId: 'host-1',
          type: 'WORD_CHALLENGE',
          startedAt,
          prompt: 'A vehicle that runs on rails.',
          wordMask: '_ _ _ _ _',
          canRevealWordHint: true,
        },
      } satisfies EngagementSnapshot);
      fixture.detectChanges();
    };
    fixture.componentRef.setInput('canModerate', true);
    update(now);
    host.querySelector<HTMLButtonElement>('#revealActivityBtn')?.click();
    expect(revealed).toEqual([]);
    expect(open).toHaveBeenCalledTimes(1);
    update(now + 1000);
    close(true);
    expect(revealed).toEqual([]);

    host.querySelector<HTMLButtonElement>('#revealActivityBtn')?.click();
    close(false);
    expect(revealed).toEqual([]);

    host.querySelector<HTMLButtonElement>('#revealActivityBtn')?.click();
    close(true);
    expect(revealed).toEqual(['word-reveal']);
  });

  it('shows the full first activity and only minimizes it when asked', () => {
    const fixture = createPanelFixture();
    const now = Date.now();
    fixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: now,
      microMicEnabled: false,
      activity: {
        id: 'round-one',
        authorId: 'host',
        type: 'QUIZ_ROUND',
        startedAt: now,
        prompt: 'Which country does this flag belong to?',
        options: ['Belgium', 'Senegal', 'China', 'Philippines'],
      },
    } satisfies EngagementSnapshot);
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelectorAll('#activityEngagementCard .truth-option'),
    ).toHaveLength(4);
    const minimize = fixture.nativeElement.querySelector('[aria-label="Minimize activity card"]');
    minimize.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#activityEngagementCard')).toBeNull();
    expect(fixture.nativeElement.querySelector('.engagement-collapsed-bar')).not.toBeNull();
    fixture.componentInstance.expandCards();
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelectorAll('#activityEngagementCard .truth-option'),
    ).toHaveLength(4);
  });

  it('renders nothing intrusive for passive listeners when no activities, polls, or bridges are active', () => {
    const fixture = createPanelFixture();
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

  it('exposes the mic countdown separately from the one-time turn announcement', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    const fixture = createPanelFixture();
    try {
      fixture.componentRef.setInput('canModerate', false);
      fixture.componentRef.setInput('currentUserId', 'l-1');
      fixture.componentRef.setInput('speakers', [
        {
          ...speakers[0]!,
          seatMode: 'MICRO_MIC',
          isYou: false,
          softExpiresAt: Date.now() + 20000,
        },
      ]);
      fixture.detectChanges();

      const timer = fixture.nativeElement.querySelector(
        '.micro-mic-turn-strip [role="timer"]',
      ) as HTMLElement;
      const live = fixture.nativeElement.querySelector(
        '.engagement-shell [aria-live="polite"]',
      ) as HTMLElement;
      expect(timer.closest('[role="status"], [aria-live="polite"]')).toBeNull();
      expect(live.textContent).toContain(speakers[0]!.name + ' has the mic');
      const initialAnnouncement = live.textContent;
      const initialTime = timer.textContent;

      vi.advanceTimersByTime(1000);
      fixture.detectChanges();

      expect(timer.textContent).not.toBe(initialTime);
      expect(live.textContent).toBe(initialAnnouncement);
    } finally {
      fixture.destroy();
      vi.useRealTimers();
    }
  });

  it('offers an optional, low-pressure 30-second speaking turn when the host enables Micro-Mic', () => {
    const fixture = createPanelFixture();
    const joins: unknown[] = [];
    fixture.componentInstance.joinMicroMic.subscribe((payload) => joins.push(payload));
    fixture.componentRef.setInput('canModerate', false);
    fixture.componentRef.setInput('currentUserId', 'l-1');
    fixture.componentRef.setInput('canJoinMicroMic', true);
    fixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: Date.now(),
      microMicEnabled: true,
    });
    fixture.detectChanges();

    const bridge = fixture.nativeElement.querySelector('.micro-mic-bridge');
    expect(bridge?.textContent).toContain(
      "Choose an idea if it helps. You can listen first and speak when you're ready.",
    );
    const tryTurn = fixture.nativeElement.querySelector('#joinMicroMicBtn') as HTMLButtonElement;
    expect(tryTurn.textContent).toContain('Try a 30-second turn');
    tryTurn.click();
    expect(joins).toEqual([{ intent: null, requestedMode: 'MICRO_MIC', shareIntent: false }]);

    fixture.componentRef.setInput('isStageFull', true);
    fixture.detectChanges();
    expect(tryTurn.textContent).toContain('Join the 30-second mic queue');
  });

  it('lets participants dismiss a closed poll locally and shows the next poll', () => {
    const fixture = createPanelFixture();
    const closedPoll = {
      id: 'poll-ended',
      question: 'Tea or coffee?',
      optionA: 'Tea',
      optionB: 'Coffee',
      status: 'CLOSED' as const,
      countA: 3,
      countB: 2,
    };

    fixture.componentRef.setInput('canModerate', false);
    fixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: Date.now(),
      microMicEnabled: false,
      poll: closedPoll,
    });
    fixture.detectChanges();

    const dismissButton = fixture.nativeElement.querySelector(
      '#dismissClosedPollBtn',
    ) as HTMLButtonElement | null;
    expect(dismissButton?.getAttribute('aria-label')).toBe('Dismiss poll');
    dismissButton?.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#pollEngagementCard')).toBeNull();
    expect(fixture.componentInstance.poll()?.id).toBe('poll-ended');
    expect(fixture.nativeElement.querySelector('.engagement-shell')).toBe(document.activeElement);
    expect(fixture.nativeElement.querySelector('[aria-live="polite"]')?.textContent).toContain(
      'Poll dismissed.',
    );

    fixture.componentRef.setInput('snapshot', {
      revision: 2,
      serverNow: Date.now(),
      microMicEnabled: false,
      poll: { ...closedPoll, id: 'poll-next', status: 'OPEN' },
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#pollEngagementCard')).not.toBeNull();
  });

  it('lets only the current Hot Seat speaker end their turn early', () => {
    const fixture = createPanelFixture();
    const nextTurns: { activityId: string; speakerUserId?: string }[] = [];
    const stageSpeakers = speakers.map((speaker) => ({
      ...speaker,
      isYou: speaker.id === 'sp-2',
    }));

    fixture.componentInstance.nextTurn.subscribe((turn) => nextTurns.push(turn));
    fixture.componentRef.setInput('canModerate', false);
    fixture.componentRef.setInput('currentUserId', 'sp-2');
    fixture.componentRef.setInput('speakers', stageSpeakers);
    fixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: Date.now(),
      microMicEnabled: false,
      activity: {
        id: 'hot-seat-turn',
        turn: 2,
        type: 'HOT_SEAT',
        authorId: 'host-1',
        speakerUserId: 'sp-2',
        prompt: 'Quick take',
        startedAt: Date.now(),
      },
    });
    fixture.detectChanges();

    const finishButton = fixture.nativeElement.querySelector(
      '#finishHotSeatTurnBtn',
    ) as HTMLButtonElement | null;
    expect(finishButton).not.toBeNull();
    finishButton?.click();
    expect(nextTurns).toEqual([{ activityId: 'hot-seat-turn', expectedTurn: 2 }]);

    fixture.componentRef.setInput('currentUserId', 'l-1');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#finishHotSeatTurnBtn')).toBeNull();
  });

  it('opens the Engagement Studio modal pre-filled with room-tailored ideas and emits startActivity in 1 tap', () => {
    const fixture = createPanelFixture();
    const started: unknown[] = [];
    fixture.componentInstance.startActivity.subscribe((payload) => started.push(payload));

    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('currentUserId', 'host-1');
    fixture.componentRef.setInput('roomTitle', 'Tokyo Travel Stories');
    fixture.componentRef.setInput('practiseLang', 'Japanese');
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
    (
      document.querySelector('.studio-game-catalog-row[data-mode="HOT_SEAT"]') as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    expect(document.querySelector('.studio-context-badge')?.textContent).toContain(
      'Tokyo Travel Stories',
    );

    const shuffleBtn = Array.from(
      document.querySelectorAll<HTMLButtonElement>('[data-mode="HOT_SEAT"] button'),
    ).find((button) => button.textContent?.includes('Shuffle prompt'));
    expect(shuffleBtn).not.toBeNull();
    shuffleBtn?.click();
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

  it('lets a host preview and launch a quiz suggestion', () => {
    const fixture = createPanelFixture();
    const launchedChains: unknown[] = [];
    fixture.componentInstance.startQuizChain.subscribe((payload) => launchedChains.push(payload));

    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('currentUserId', 'host-1');
    fixture.componentRef.setInput('contentSuggestions', [
      {
        id: 'quiz-suggestion-1',
        mode: 'QUIZ_ROUND',
        text: 'Which answer is right?',
        options: ['A', 'B', 'C', 'D'],
        answerIndex: 2,
        categoryId: 'science',
        categoryLabel: 'Science & Nature',
      },
    ]);
    fixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: Date.now(),
      microMicEnabled: false,
    });
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('#openActivitiesStudioBtn') as HTMLButtonElement).click();
    fixture.detectChanges();
    const quizMode = Array.from(document.querySelectorAll('.studio-game-catalog-row')).find(
      (button) => button.textContent?.includes('Quick quiz'),
    ) as HTMLButtonElement | undefined;
    quizMode?.click();
    fixture.detectChanges();
    Array.from(document.querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent?.includes('Find a question'))
      ?.click();
    fixture.detectChanges();
    expect(document.querySelector('.studio-suggestion-list a')).toBeNull();
    const suggestion = Array.from(
      document.querySelectorAll<HTMLButtonElement>('.studio-suggestion-list .studio-preset-chip'),
    ).find((button) => button.textContent?.includes('Which answer is right?'));
    expect(suggestion).toBeDefined();
    suggestion?.click();
    fixture.detectChanges();
    (document.querySelector('#launchEngagementBtn') as HTMLButtonElement).click();

    expect(launchedChains).toHaveLength(1);
    expect(launchedChains[0]).toMatchObject({
      items: expect.arrayContaining([
        expect.objectContaining({
          prompt: 'Which answer is right?',
          options: ['A', 'B', 'C', 'D'],
          answerIndex: 2,
        }),
      ]),
    });
    expect((launchedChains[0] as { items: unknown[] }).items).toHaveLength(5);
    TestBed.inject(MatDialog).closeAll();
  });

  it('lets a host launch a localized word clue and keeps its answer hidden until reveal', () => {
    const fixture = createPanelFixture();
    const started: unknown[] = [];
    fixture.componentInstance.startActivity.subscribe((payload) => started.push(payload));

    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('currentUserId', 'host-1');
    fixture.componentRef.setInput('contentSuggestions', [
      {
        id: 'word-suggestion-1',
        mode: 'WORD_CHALLENGE',
        text: 'A vehicle that runs on rails.',
        answerText: 'train',
        categoryId: 'geography',
        categoryLabel: 'Geography & Travel',
      },
    ]);
    fixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: Date.now(),
      microMicEnabled: false,
    });
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('#openActivitiesStudioBtn') as HTMLButtonElement).click();
    fixture.detectChanges();
    const wordMode = Array.from(document.querySelectorAll('.studio-game-catalog-row')).find(
      (button) => button.textContent?.includes('Word clue'),
    ) as HTMLButtonElement | undefined;
    wordMode?.click();
    fixture.detectChanges();
    Array.from(document.querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent?.includes('Browse clues'))
      ?.click();
    fixture.detectChanges();
    expect(document.querySelector('.studio-suggestion-list a')).toBeNull();
    const suggestion = Array.from(
      document.querySelectorAll<HTMLButtonElement>('.studio-suggestion-list .studio-preset-chip'),
    ).find((button) => button.textContent?.includes('A vehicle that runs on rails.'));
    expect(suggestion).toBeDefined();
    suggestion?.click();
    fixture.detectChanges();
    (document.querySelector('#launchEngagementBtn') as HTMLButtonElement).click();

    expect(started[0]).toMatchObject({
      type: 'WORD_CHALLENGE',
      prompt: 'A vehicle that runs on rails.',
      answerText: 'train',
    });
    fixture.componentRef.setInput('snapshot', {
      revision: 2,
      serverNow: Date.now(),
      microMicEnabled: false,
      activity: {
        id: 'word-1',
        type: 'WORD_CHALLENGE',
        authorId: 'host-1',
        startedAt: Date.now(),
        prompt: 'A vehicle that runs on rails.',
        wordMask: '_ _ _ _ _',
      },
    } satisfies EngagementSnapshot);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.engage-word-tile').length).toBe(5);
    expect(fixture.nativeElement.textContent).not.toContain('5 letters');
    expect(
      fixture.nativeElement.querySelector('.engage-word-board')?.getAttribute('aria-label'),
    ).toBe('5-letter word puzzle');
    expect(fixture.nativeElement.textContent).not.toContain('Answer: train');
    expect(fixture.nativeElement.textContent).not.toContain('train');

    fixture.componentRef.setInput('snapshot', {
      revision: 3,
      serverNow: Date.now(),
      microMicEnabled: false,
      activity: {
        id: 'word-1',
        type: 'WORD_CHALLENGE',
        authorId: 'host-1',
        startedAt: Date.now(),
        prompt: 'A vehicle that runs on rails.',
        answerText: 'train',
      },
    } satisfies EngagementSnapshot);
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('.engage-word-board')?.getAttribute('aria-label'),
    ).toBe('Revealed word: train');
    expect(fixture.nativeElement.textContent).not.toContain('Answer: train');
    TestBed.inject(MatDialog).closeAll();
  });

  it('uses a non-spamming screen-reader live region, shows a quiet inline summary on mobile keyboardOpen, and previews next chain speaker', () => {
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

    const fixture = createPanelFixture();
    const guesses: { activityId: string; choice: number }[] = [];
    fixture.componentInstance.guess.subscribe((g) => guesses.push(g));

    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('currentUserId', 'host-1');
    fixture.componentRef.setInput('speakers', speakers);
    fixture.componentRef.setInput('listeners', listeners);
    fixture.componentRef.setInput('snapshot', baseSnapshot);
    fixture.detectChanges();

    // Cards must NOT carry aria-live directly (prevents 1s timer tick speech spam).
    const card = fixture.nativeElement.querySelector('.engage-card') as HTMLElement | null;
    expect(card?.getAttribute('aria-live')).toBeNull();

    // Dedicated sr-only live region announces meaningful transitions.
    const srRegion = fixture.nativeElement.querySelector('.sr-only[aria-live="polite"]');
    expect(srRegion?.textContent).toContain('Three statements are ready to guess.');

    const options = fixture.nativeElement.querySelectorAll(
      '.truth-option.is-interactive',
    ) as NodeListOf<HTMLButtonElement>;
    expect(options.length).toBe(3);
    options[2]?.click();
    expect(guesses).toEqual([{ activityId: 'act-1', choice: 2 }]);

    expect(fixture.nativeElement.querySelector('.engage-quick-reacts')).toBeNull();
    // Moderators get header menu with reveal-aware end wording while Reveal remains primary CTA.
    const moreBtn = fixture.nativeElement.querySelector(
      '#activityMoreMenuBtn',
    ) as HTMLButtonElement | null;
    expect(moreBtn).not.toBeNull();
    moreBtn?.click();
    fixture.detectChanges();
    expect(document.body.textContent).toContain('End without revealing');
    (document.querySelector('.cdk-overlay-backdrop') as HTMLElement | null)?.click();
    fixture.detectChanges();

    // A soft keyboard temporarily replaces the card with a quiet inline summary.
    fixture.componentRef.setInput('keyboardOpen', true);
    fixture.detectChanges();
    const collapsedBar = fixture.nativeElement.querySelector('.engagement-collapsed-bar');
    expect(collapsedBar?.textContent).toContain('Two truths');
    expect(collapsedBar?.querySelector('.live-peek-choice-btn')).toBeNull();
    expect(fixture.componentInstance.cardsCollapsed()).toBe(false);

    // Closing keyboard restores cards unless chat is scrolled away.
    fixture.componentRef.setInput('keyboardOpen', false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#activityEngagementCard')).not.toBeNull();

    fixture.componentRef.setInput('chatScrolled', true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.engagement-collapsed-bar')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#activityEngagementCard')).toBeNull();
    fixture.componentRef.setInput('chatScrolled', false);
    fixture.detectChanges();

    fixture.componentRef.setInput('snapshot', {
      ...baseSnapshot,
      activity: { ...baseSnapshot.activity!, oddIndex: 1 },
    });
    fixture.detectChanges();
    expect(srRegion?.textContent).toContain('The lie was statement 2.');

    // Finish the sentence previews the next speaker name on the pass button.
    fixture.componentRef.setInput('snapshot', {
      revision: 3,
      serverNow: now,
      microMicEnabled: false,
      activity: {
        id: 'act-chain',
        type: 'FINISH_SENTENCE',
        authorId: 'host-1',
        speakerUserId: 'host-1',
        turn: 1,
        prompt: 'I arrived five minutes late when…',
        startedAt: now,
      },
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Pass to Tariq');
  });

  it('keeps the quiz answer hidden until reveal and marks the correct choice without percentages', () => {
    const fixture = createPanelFixture();
    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('currentUserId', 'host-1');
    fixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: Date.now(),
      microMicEnabled: false,
      myGuess: 2,
      activity: {
        id: 'quiz-1',
        type: 'QUIZ_ROUND',
        authorId: 'host-1',
        startedAt: Date.now(),
        prompt: 'Which answer is right?',
        options: ['A', 'B', 'C', 'D'],
        counts: [0, 0, 1, 0],
        answerIndex: null,
      },
    } satisfies EngagementSnapshot);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.truth-option.is-interactive')).toHaveLength(4);
    expect(
      fixture.nativeElement.querySelector('.truth-option[aria-pressed="true"] .truth-picked-mark'),
    ).not.toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Correct answer');
    expect(fixture.nativeElement.textContent).not.toContain('Answer ·');
    expect(fixture.nativeElement.textContent).not.toContain('1 vote');
    expect(fixture.nativeElement.querySelector('.engage-content-source')).toBeNull();

    fixture.componentRef.setInput('snapshot', {
      revision: 2,
      serverNow: Date.now(),
      microMicEnabled: false,
      myGuess: 2,
      activity: {
        id: 'quiz-1',
        type: 'QUIZ_ROUND',
        authorId: 'host-1',
        startedAt: Date.now(),
        prompt: 'Which answer is right?',
        options: ['A', 'B', 'C', 'D'],
        answerIndex: 2,
        counts: [0, 1, 2, 0],
      },
    } satisfies EngagementSnapshot);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.truth-option.is-interactive')).toHaveLength(0);
    expect(fixture.nativeElement.querySelectorAll('.truth-option.is-revealed')).toHaveLength(4);
    const correct = fixture.nativeElement.querySelector('.truth-option.quiz-is-correct');
    expect(correct?.querySelector('.truth-text')?.textContent).toBe('C');
    expect(correct?.querySelector('.quiz-result-icon')?.textContent.trim()).toBe('check');
    expect(correct?.querySelector('.sr-only')?.textContent).toBe('Your answer, correct');
    expect(fixture.nativeElement.querySelector('.truth-option.quiz-is-incorrect')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toMatch(/\d+%/);
    expect(fixture.nativeElement.querySelector('.truth-feedback')).toBeNull();
    expect(
      fixture.nativeElement.querySelector('.sr-only[aria-live="polite"]')?.textContent,
    ).toContain('correct answer is C');
  });

  it('shows a dismissible 1-tap Smart Spark when the stage is quiet and launches immediately', () => {
    const fixture = createPanelFixture();
    const started: unknown[] = [];
    fixture.componentInstance.startActivity.subscribe((payload) => started.push(payload));

    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('currentUserId', 'host-1');
    fixture.componentRef.setInput('roomTopic', 'Coffee habits');
    fixture.componentRef.setInput('quietSparkDelayMs', 0);
    fixture.componentRef.setInput('speakers', speakers);
    fixture.componentRef.setInput('listeners', listeners);
    fixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: Date.now(),
      microMicEnabled: false,
    });
    fixture.detectChanges();

    const sparkLaunch = fixture.nativeElement.querySelector(
      '#launchSmartSparkBtn',
    ) as HTMLButtonElement | null;
    expect(sparkLaunch).not.toBeNull();
    sparkLaunch?.click();
    fixture.detectChanges();

    expect(started.length).toBe(1);
    expect(started[0]).toMatchObject({ type: 'HOT_SEAT' });
    expect(fixture.nativeElement.querySelector('.smart-spark-bar')).toBeNull();
  });

  it('shows non-blocking floating banners for Mic Invite and expired 30s Micro-Mic turns', () => {
    const now = Date.now();
    const fixture = createPanelFixture();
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
    expect(microBanner?.textContent).toContain("Time's up");
    (microBanner?.querySelectorAll('button')[1] as HTMLButtonElement | undefined)?.click();
    expect(extensions).toEqual(['micro-you']);
  });

  it('supports Smart Spark reroll, mobile card switcher, story strip submission, and Micro-Mic intents', () => {
    const now = Date.now();
    const fixture = createPanelFixture();
    const storyLines: string[] = [];
    const storyTwists: string[] = [];
    const intents: (string | null)[] = [];
    fixture.componentInstance.appendStoryLine.subscribe((line) => storyLines.push(line));
    fixture.componentInstance.suggestStoryTwist.subscribe((twist) => storyTwists.push(twist));
    fixture.componentInstance.microMicIntentChange.subscribe((i) => intents.push(i));

    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('currentUserId', 'host-1');
    fixture.componentRef.setInput('quietSparkDelayMs', 0);
    fixture.componentRef.setInput('speakers', speakers);
    fixture.componentRef.setInput('listeners', listeners);
    fixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: now,
      microMicEnabled: false,
    });
    fixture.detectChanges();

    const initialSparkText = fixture.nativeElement.querySelector('.smart-spark-copy')?.textContent;
    const rerollBtn = fixture.nativeElement.querySelector(
      '#rerollSmartSparkBtn',
    ) as HTMLButtonElement | null;
    expect(rerollBtn).not.toBeNull();
    rerollBtn?.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.smart-spark-copy')?.textContent).not.toBe(
      initialSparkText,
    );

    // Finish the sentence renders story chain from messages and submits new story lines.
    fixture.componentRef.setInput('messages', [
      {
        id: 'm1',
        authorId: 'sp-2',
        author: 'Tariq',
        avatarText: 'T',
        avatarClass: 'grad',
        timeLabel: 'Now',
        text: 'Story: the train doors opened just as I sprinted.',
        isHost: false,
        isYou: false,
        reactions: [],
      },
    ]);
    fixture.componentRef.setInput('snapshot', {
      revision: 2,
      serverNow: now,
      microMicEnabled: true,
      activity: {
        id: 'act-story',
        type: 'FINISH_SENTENCE',
        authorId: 'host-1',
        speakerUserId: 'host-1',
        turn: 1,
        prompt: 'I arrived five minutes late when…',
        startedAt: now,
        storyLines: [
          {
            id: 'm1',
            userId: 'sp-2',
            text: 'the train doors opened just as I sprinted.',
            points: 20,
            usedTwist: false,
            createdAt: now,
          },
        ],
      },
      poll: {
        id: 'poll-1',
        question: 'Tea or coffee?',
        optionA: 'Tea',
        optionB: 'Coffee',
        status: 'OPEN',
        countA: 1,
        countB: 2,
      },
    });
    fixture.detectChanges();

    const storyLine = fixture.nativeElement.querySelector('.engage-story-chain li');
    expect(storyLine?.querySelector('bdi')?.textContent).toBe('Tariq');
    expect(storyLine?.querySelector('[dir="auto"]')?.textContent).toBe(
      'the train doors opened just as I sprinted.',
    );

    const storyTwist = fixture.nativeElement.querySelector(
      '.engage-twist-chip',
    ) as HTMLButtonElement | null;
    expect(storyTwist?.textContent?.trim()).toBe('Plot twist:');
    storyTwist?.click();
    fixture.detectChanges();
    expect(storyTwists).toEqual(['Plot twist:']);

    const quickLine = fixture.nativeElement.querySelector(
      '.engage-story-quick-btn',
    ) as HTMLButtonElement | null;
    expect(quickLine).not.toBeNull();
    quickLine?.click();
    fixture.detectChanges();
    expect(storyLines).toEqual([quickLine?.textContent?.trim()]);

    // Mobile switcher toggles between Activity and Poll and highlights unvoted Poll cue.
    const pollTab = fixture.nativeElement.querySelector(
      '#mobileSwitchPollTab',
    ) as HTMLButtonElement;
    expect(pollTab.getAttribute('aria-controls')).toBe('pollEngagementCard');
    expect(pollTab.getAttribute('aria-pressed')).toBe('false');
    expect(pollTab.textContent).toContain('Vote');
    pollTab.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.effectiveMobileCardFocus()).toBe('poll');
    expect(pollTab.getAttribute('aria-pressed')).toBe('true');

    // Listener can tag Micro-Mic intent.
    fixture.componentRef.setInput('canModerate', false);
    fixture.componentRef.setInput('currentUserId', 'l-1');
    fixture.componentRef.setInput('canJoinMicroMic', true);
    fixture.detectChanges();
    const intentBtn = fixture.nativeElement.querySelector(
      '.micro-mic-intent-btn',
    ) as HTMLButtonElement;
    intentBtn.click();
    expect(intents).toEqual(['question']);
  });

  it('launches built-in Quick quiz and Word clue packs without external data and shows countdown progressbar', () => {
    const now = Date.now();
    const fixture = createPanelFixture();
    const started: unknown[] = [];
    const launchedChains: unknown[] = [];
    fixture.componentInstance.startActivity.subscribe((payload) => started.push(payload));
    fixture.componentInstance.startQuizChain.subscribe((payload) => launchedChains.push(payload));

    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('currentUserId', 'host-1');
    fixture.componentRef.setInput('roomTitle', 'Tokyo Travel Stories');
    fixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: now,
      microMicEnabled: false,
      activity: {
        id: 'hot-1',
        type: 'HOT_SEAT',
        authorId: 'host-1',
        prompt: 'Tell us a story',
        startedAt: now - 30_000,
        endsAt: now + 90_000,
      },
    });
    fixture.detectChanges();

    const progress = fixture.nativeElement.querySelector(
      '.engage-card-progress[role="progressbar"]',
    );
    expect(progress).not.toBeNull();

    (fixture.nativeElement.querySelector('#openActivitiesStudioBtn') as HTMLButtonElement).click();
    fixture.detectChanges();

    const quizMode = Array.from(document.querySelectorAll('.studio-game-catalog-row')).find(
      (button) => button.textContent?.includes('Quick quiz'),
    ) as HTMLButtonElement;
    quizMode.click();
    fixture.detectChanges();
    Array.from(document.querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent?.includes('Find a question'))
      ?.click();
    fixture.detectChanges();

    expect(
      document.querySelectorAll('.studio-suggestion-list .studio-preset-chip').length,
    ).toBeGreaterThan(0);
    (
      document.querySelector('.studio-suggestion-list .studio-preset-chip') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    (document.querySelector('#launchEngagementBtn') as HTMLButtonElement).click();

    expect(launchedChains).toHaveLength(1);
    expect((launchedChains[0] as { items: unknown[] }).items).toHaveLength(5);
    expect(
      (
        launchedChains[0] as {
          items: { options: unknown[]; answerIndex: number }[];
        }
      ).items[0],
    ).toMatchObject({ options: expect.any(Array), answerIndex: 0 });

    TestBed.inject(MatDialog).closeAll();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('#openActivitiesStudioBtn') as HTMLButtonElement).click();
    fixture.detectChanges();
    const wordMode = Array.from(document.querySelectorAll('.studio-game-catalog-row')).find(
      (button) => button.textContent?.includes('Word clue'),
    ) as HTMLButtonElement;
    wordMode.click();
    fixture.detectChanges();

    expect(
      document.querySelector('.studio-word-preview .studio-feature-prompt')?.textContent?.trim()
        .length,
    ).toBeGreaterThan(0);
    const launchButtons = document.querySelectorAll<HTMLButtonElement>('#launchEngagementBtn');
    launchButtons[launchButtons.length - 1]!.click();

    expect(started[0]).toMatchObject({
      type: 'WORD_CHALLENGE',
      answerText: expect.any(String),
    });

    TestBed.inject(MatDialog).closeAll();
  });

  it('filters trivia & word clues by category and topic search, and launches multi-quiz chains via select', () => {
    const now = Date.now();
    const fixture = createPanelFixture();
    const suggestionRequests: unknown[] = [];
    const launchedChains: unknown[] = [];

    fixture.componentInstance.requestContent.subscribe((opts) => suggestionRequests.push(opts));
    fixture.componentInstance.startQuizChain.subscribe((chain) => launchedChains.push(chain));

    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('currentUserId', 'host-1');
    fixture.componentRef.setInput('speakers', speakers);
    fixture.componentRef.setInput('listeners', listeners);
    fixture.componentRef.setInput('contentSuggestions', [
      {
        id: 'sci-q1',
        mode: 'QUIZ_ROUND',
        text: 'What particle has zero electric charge?',
        options: ['Neutron', 'Proton', 'Electron', 'Positron'],
        answerIndex: 0,
        categoryId: 'science',
        categoryLabel: 'Science & Nature',
      },
      {
        id: 'geo-q1',
        mode: 'QUIZ_ROUND',
        text: 'Which river flows through Cairo?',
        options: ['Nile', 'Amazon', 'Danube', 'Thames'],
        answerIndex: 0,
        categoryId: 'geography',
        categoryLabel: 'Geography & Travel',
      },
      {
        id: 'sci-q2',
        mode: 'QUIZ_ROUND',
        text: 'What is the chemical symbol for water?',
        options: ['H2O', 'CO2', 'O2', 'NaCl'],
        answerIndex: 0,
        categoryId: 'science',
        categoryLabel: 'Science & Nature',
      },
      {
        id: 'sci-q3',
        mode: 'QUIZ_ROUND',
        text: 'Which planet is known as the Red Planet?',
        options: ['Mars', 'Venus', 'Jupiter', 'Saturn'],
        answerIndex: 0,
        categoryId: 'science',
        categoryLabel: 'Science & Nature',
      },
      ...TEST_ENGAGEMENT_CONTENT.filter(
        (suggestion) => suggestion.mode === 'QUIZ_ROUND' && suggestion.categoryId === 'science',
      ),
    ]);
    fixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: now,
      microMicEnabled: false,
    });
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('#openActivitiesStudioBtn') as HTMLButtonElement).click();
    fixture.detectChanges();

    const quizMode = Array.from(document.querySelectorAll('.studio-game-catalog-row')).find(
      (button) => button.textContent?.includes('Quick quiz'),
    ) as HTMLButtonElement;
    quizMode.click();
    fixture.detectChanges();
    Array.from(document.querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent?.includes('Find a question'))
      ?.click();
    fixture.detectChanges();

    const scienceChip = Array.from(
      document.querySelectorAll<HTMLButtonElement>('.studio-topic-filter'),
    ).find((chip) => chip.textContent?.trim() === 'Science');
    expect(scienceChip).toBeDefined();
    scienceChip?.click();
    fixture.detectChanges();

    expect(suggestionRequests).toContainEqual(
      expect.objectContaining({ categoryId: 'science', refresh: false }),
    );
    expect(
      document.querySelectorAll('.studio-suggestion-list .studio-preset-chip').length,
    ).toBeGreaterThan(0);
    expect(document.querySelector('.studio-quiz-category-title')?.textContent).toContain(
      'Science & Nature',
    );
    expect(
      document.querySelector('.studio-suggestion-list .studio-preset-chip')?.textContent,
    ).toContain('What particle has zero electric charge?');

    const searchInput = document.querySelector('#studioPromptSearchInput') as HTMLInputElement;
    searchInput.value = 'electric';
    searchInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    searchInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();

    expect(suggestionRequests).toContainEqual(
      expect.objectContaining({
        categoryId: 'science',
        query: 'electric',
        refresh: true,
      }),
    );

    (document.querySelector('[aria-label="Clear search"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    Array.from(
      document.querySelectorAll<HTMLButtonElement>('.studio-suggestion-list .studio-preset-chip'),
    )
      .find((chip) => chip.textContent?.includes('zero electric charge'))
      ?.click();
    fixture.detectChanges();

    (document.querySelector('#browseQuizTimerDisclosure summary') as HTMLElement).click();
    fixture.detectChanges();
    const countOptions = Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        '[aria-labelledby="browseQuizRoundLengthLabel"] button',
      ),
    );
    expect(countOptions.map((option) => option.textContent?.trim())).toEqual([
      '5',
      '10',
      '15',
      '20',
    ]);
    countOptions.find((option) => option.textContent?.trim() === '5')?.click();
    fixture.detectChanges();

    const launchBtn = document.querySelector('#launchEngagementBtn') as HTMLButtonElement;
    expect(launchBtn.textContent).toContain('Start 5-question chain');
    launchBtn.click();
    fixture.detectChanges();

    expect(launchedChains.length).toBe(1);
    expect(launchedChains[0]).toMatchObject({
      categoryLabel: 'Science & Nature',
      durationSeconds: 15,
    });
    expect((launchedChains[0] as { items: unknown[] }).items.length).toBe(5);

    // Render live card with quizChainProgress active
    fixture.componentRef.setInput('quizChainProgress', {
      currentNumber: 1,
      totalCount: 3,
      remainingCount: 2,
      categoryLabel: 'Science & Nature',
    });
    fixture.componentRef.setInput('snapshot', {
      revision: 2,
      serverNow: now,
      microMicEnabled: false,
      activity: {
        id: 'quiz-chain-1',
        type: 'QUIZ_ROUND',
        authorId: 'host-1',
        startedAt: now,
        prompt: 'What particle has zero electric charge?',
        options: ['Neutron', 'Proton', 'Electron', 'Positron'],
        answerIndex: null,
      },
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.engage-chain-pill')?.textContent).toContain(
      'Quiz 1 of 3',
    );
    const nextChainBtn = fixture.nativeElement.querySelector(
      '#nextChainQuizBtn',
    ) as HTMLButtonElement | null;
    expect(nextChainBtn).toBeNull();
    expect(fixture.nativeElement.querySelector('#revealActivityBtn')).toBeNull();

    fixture.componentRef.setInput('snapshot', {
      revision: 3,
      serverNow: now + 4_000,
      microMicEnabled: false,
      activity: {
        id: 'quiz-chain-1',
        type: 'QUIZ_ROUND',
        authorId: 'host-1',
        startedAt: now,
        prompt: 'What particle has zero electric charge?',
        options: ['Neutron', 'Proton', 'Electron', 'Positron'],
        answerIndex: 0,
      },
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#nextChainQuizBtn')).toBeNull();
    expect(fixture.nativeElement.querySelector('#activityInlineCancelChainBtn')).toBeNull();
    (fixture.nativeElement.querySelector('#activityMoreMenuBtn') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(
      Array.from(document.querySelectorAll('[mat-menu-item]')).some((item) =>
        item.textContent?.includes('Cancel remaining chain'),
      ),
    ).toBe(false);

    // Live Peek Strip shows Quiz 1/3 when collapsed
    fixture.componentRef.setInput('keyboardOpen', true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.live-peek-meta')?.textContent).toContain(
      'Quiz 1/3',
    );

    TestBed.inject(MatDialog).closeAll();
  });

  it('exposes launcher switch, overflow end, and inline poll close actions', () => {
    const now = Date.now();
    const fixture = createPanelFixture();
    let clearedCount = 0;
    const closedPolls: string[] = [];

    fixture.componentInstance.clearActivity.subscribe(() => (clearedCount += 1));
    fixture.componentInstance.closePoll.subscribe((id) => closedPolls.push(id));

    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('currentUserId', 'host-1');
    fixture.componentRef.setInput('quizChainProgress', {
      currentNumber: 1,
      totalCount: 4,
      remainingCount: 3,
      categoryLabel: 'Science & Nature',
    });
    fixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: now,
      microMicEnabled: false,
      activity: {
        id: 'quiz-inline-1',
        type: 'QUIZ_ROUND',
        authorId: 'host-1',
        startedAt: now,
        prompt: 'Which gas is lightest?',
        options: ['Hydrogen', 'Helium', 'Nitrogen', 'Oxygen'],
        answerIndex: null,
      },
      poll: {
        id: 'poll-inline-1',
        question: 'Another round?',
        optionA: 'Yes',
        optionB: 'Switch game',
        status: 'OPEN',
        countA: 2,
        countB: 1,
      },
    });
    fixture.detectChanges();

    const switchBtn = fixture.nativeElement.querySelector(
      '#openActivitiesStudioBtn',
    ) as HTMLButtonElement | null;
    const closePollBtn = fixture.nativeElement.querySelector(
      '#pollInlineCloseBtn',
    ) as HTMLButtonElement | null;

    expect(switchBtn?.getAttribute('aria-label')).toBe('Choose another activity');
    expect(switchBtn?.textContent).toContain('Activities');
    expect(closePollBtn?.textContent).toContain('Close poll');

    (fixture.nativeElement.querySelector('#activityMoreMenuBtn') as HTMLButtonElement).click();
    fixture.detectChanges();

    const menuItems = Array.from(document.querySelectorAll('[mat-menu-item]'));
    const endBtn = menuItems.find((item) => item.textContent?.includes('End without revealing')) as
      HTMLButtonElement | undefined;
    expect(endBtn).toBeDefined();
    expect(menuItems.some((item) => item.textContent?.includes('Cancel remaining chain'))).toBe(
      false,
    );

    endBtn?.click();
    closePollBtn?.click();
    expect(clearedCount).toBe(1);
    expect(closedPolls).toEqual(['poll-inline-1']);

    switchBtn?.click();
    fixture.detectChanges();
    expect(document.querySelector('#engagementStudioTitle')).not.toBeNull();
    TestBed.inject(MatDialog).closeAll();
  });

  it('renders user avatars and updates 30s mic studio dialog in realtime when room signals change', () => {
    const now = Date.now();
    const fixture = createPanelFixture();
    const invited: { readonly userId: string; readonly note: string }[] = [];
    const promoted: string[] = [];
    fixture.componentInstance.inviteToMic.subscribe((p) => invited.push(p));
    fixture.componentInstance.promoteMicroMic.subscribe((id) => promoted.push(id));

    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('currentUserId', 'host-1');
    fixture.componentRef.setInput('speakers', [
      ...speakers,
      {
        id: 'sp-micro-1',
        name: 'Salma',
        initial: 'S',
        avatarUrl: 'https://cdn.example.com/salma.jpg',
        chipClass: 'avatar-chip-blue',
        role: 'speaker',
        muted: false,
        speaking: false,
        seatMode: 'MICRO_MIC',
        softExpiresAt: now + 22_000,
      },
    ]);
    fixture.componentRef.setInput('listeners', [
      {
        id: 'l-jilali',
        name: 'Jilali 2',
        initial: 'J',
        avatarUrl: 'https://cdn.example.com/jilali.jpg',
        chipClass: 'avatar-chip-warm',
        stageRequest: { kind: 'none' },
      },
    ]);
    fixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: now,
      microMicEnabled: false,
      activity: {
        id: 'hot-avatar-1',
        type: 'HOT_SEAT',
        authorId: 'host-1',
        speakerUserId: 'sp-micro-1',
        prompt: 'What is your favorite tea?',
        startedAt: now,
      },
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#activityStatusBar')?.textContent).toContain(
      'Salma is speaking',
    );
    expect(fixture.nativeElement.querySelector('#hotSeatQueueStat')?.textContent?.trim()).toBe(
      '3 of 3',
    );

    (fixture.nativeElement.querySelector('#openActivitiesStudioBtn') as HTMLButtonElement).click();
    fixture.detectChanges();
    (document.querySelector('.studio-mic-manage button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const personAvatars = Array.from(
      document.querySelectorAll('.studio-person-avatar img'),
    ) as HTMLImageElement[];
    expect(personAvatars.map((img) => img.getAttribute('src'))).toEqual([
      'https://cdn.example.com/salma.jpg',
      'https://cdn.example.com/jilali.jpg',
    ]);

    // Click Invite keeps modal open and shows Invited optimistically
    const inviteBtn = Array.from(document.querySelectorAll('.studio-person-actions button')).find(
      (btn) => btn.textContent?.trim() === 'Invite',
    ) as HTMLButtonElement | undefined;
    expect(inviteBtn).toBeDefined();
    inviteBtn?.click();
    fixture.detectChanges();
    expect(invited.length).toBe(1);
    expect(invited[0]?.userId).toBe('l-jilali');
    expect(document.querySelector('.studio-person-actions button')?.textContent?.trim()).toBe(
      'Invited',
    );

    // Realtime signal updates (microMicEnabled, new listener with no avatar, avatar update, stage full) reflect immediately
    fixture.componentRef.setInput('snapshot', {
      revision: 2,
      serverNow: now,
      microMicEnabled: true,
    });
    fixture.componentRef.setInput('isStageFull', true);
    fixture.componentRef.setInput('listeners', [
      {
        id: 'l-jilali',
        name: 'Jilali 2',
        initial: 'J',
        avatarUrl: 'https://cdn.example.com/jilali-v2.jpg',
        chipClass: 'avatar-chip-warm',
        stageRequest: { kind: 'handRaised', queuePosition: 1 },
      },
      {
        id: 'l-new',
        name: 'Amine',
        initial: 'A',
        avatarUrl: null,
        chipClass: 'avatar-chip-green',
        stageRequest: { kind: 'none' },
      },
    ]);
    fixture.detectChanges();

    const rows = Array.from(document.querySelectorAll('.studio-people-list .studio-person-row'));
    expect(rows.length).toBe(2);
    expect(rows[0]?.querySelector('.studio-person-avatar img')?.getAttribute('src')).toBe(
      'https://cdn.example.com/jilali-v2.jpg',
    );
    expect(rows[0]?.querySelector('.studio-person-status')?.textContent?.trim()).toBe(
      'Invitation pending',
    );
    expect(rows[1]?.querySelector('.studio-person-avatar')?.textContent?.trim()).toBe('A');

    expect(document.querySelector('[aria-label="More actions for Jilali 2"]')).toBeNull();
    expect(document.body.textContent).toContain('The stage is full.');

    // Broken image falls back gracefully to user initial
    const jilaliImg = rows[0]?.querySelector('.studio-person-avatar img') as HTMLImageElement;
    jilaliImg.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(rows[0]?.querySelector('.studio-person-avatar img')).toBeNull();
    expect(rows[0]?.querySelector('.studio-person-avatar')?.textContent?.trim()).toBe('J');

    // When stage frees up, 30s turn promotes without closing the live panel
    fixture.componentRef.setInput('isStageFull', false);
    fixture.detectChanges();
    (
      document.querySelector('[aria-label="More actions for Jilali 2"]') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    const giveTurn = Array.from(document.querySelectorAll('[mat-menu-item]')).find((btn) =>
      btn.textContent?.includes('Give a 30-second turn'),
    ) as HTMLButtonElement;
    expect(giveTurn.disabled).toBe(false);
    giveTurn.click();
    fixture.detectChanges();
    expect(promoted).toEqual(['l-jilali']);
    expect(document.querySelector('#engagementStudioTitle')).not.toBeNull();

    TestBed.inject(MatDialog).closeAll();
  });

  it('launches 1-tap smart Auto-pick right from the bar while keeping Studio secondary under Activities', () => {
    const fixture = createPanelFixture();
    const quizChains: unknown[] = [];
    const micToggles: boolean[] = [];
    fixture.componentInstance.startQuizChain.subscribe((payload) => quizChains.push(payload));
    fixture.componentInstance.toggleMicroMic.subscribe((enabled) => micToggles.push(enabled));

    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('currentUserId', 'host-1');
    fixture.componentRef.setInput('roomTitle', 'Tokyo Travel Stories');
    fixture.componentRef.setInput('speakers', speakers);
    fixture.componentRef.setInput('listeners', [
      ...listeners,
      {
        id: 'l-2',
        name: 'Omar',
        initial: 'O',
        chipClass: 'avatar-chip-blue',
        stageRequest: { kind: 'none' },
      },
      {
        id: 'l-3',
        name: 'Lina',
        initial: 'L',
        chipClass: 'avatar-chip-warm',
        stageRequest: { kind: 'none' },
      },
      {
        id: 'l-4',
        name: 'Zayd',
        initial: 'Z',
        chipClass: 'avatar-chip-green',
        stageRequest: { kind: 'none' },
      },
    ]);
    fixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: Date.now(),
      microMicEnabled: false,
    });
    fixture.detectChanges();

    const autoPickBtn = fixture.nativeElement.querySelector(
      '#autoPickEngagementBtn',
    ) as HTMLButtonElement | null;
    const customizeBtn = fixture.nativeElement.querySelector(
      '#openActivitiesStudioBtn',
    ) as HTMLButtonElement | null;
    expect(autoPickBtn?.textContent?.trim()).toBe('Play 3-question Tokyo quiz');
    expect(customizeBtn?.textContent?.trim()).toBe('Activities');
    expect(customizeBtn?.getAttribute('aria-label')).toBe('Choose an activity');

    autoPickBtn?.click();
    expect(quizChains.length).toBe(1);
    expect((quizChains[0] as { items: unknown[] }).items.length).toBe(3);

    // Quiet single-speaker stage suggests 1-tap Open 30s mic
    fixture.componentRef.setInput('speakers', [speakers[0]!]);
    fixture.componentRef.setInput('listeners', listeners);
    fixture.detectChanges();
    const quietAutoPick = fixture.nativeElement.querySelector(
      '#autoPickEngagementBtn',
    ) as HTMLButtonElement | null;
    expect(quietAutoPick?.textContent?.trim()).toBe('Open 30s mic');
    quietAutoPick?.click();
    expect(micToggles).toEqual([true]);
  });

  it('pre-fills Two Truths ready to launch without typing and offers 1-tap complete story lines', () => {
    const now = Date.now();
    const fixture = createPanelFixture();
    const submittedTruths: unknown[] = [];
    const storyLines: string[] = [];
    fixture.componentInstance.submitStatements.subscribe((payload) =>
      submittedTruths.push(payload),
    );
    fixture.componentInstance.appendStoryLine.subscribe((line) => storyLines.push(line));

    fixture.componentRef.setInput('canModerate', false);
    fixture.componentRef.setInput('currentUserId', 'sp-2');
    fixture.componentRef.setInput('roomTitle', 'Tokyo Travel Stories');
    fixture.componentRef.setInput('speakers', speakers);
    fixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: now,
      microMicEnabled: false,
      activity: {
        id: 'truths-draft-1',
        type: 'TWO_TRUTHS',
        authorId: 'sp-2',
        startedAt: now,
      },
    });
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('#submitTruthsTriggerBtn') as HTMLButtonElement).click();
    fixture.detectChanges();
    const launchBtn = document.querySelector('#launchEngagementBtn') as HTMLButtonElement | null;
    expect(launchBtn?.disabled).toBe(false);
    launchBtn?.click();
    expect(submittedTruths.length).toBe(1);

    // Story Chain renders complete 1-tap lines alongside twist starters
    fixture.componentRef.setInput('snapshot', {
      revision: 2,
      serverNow: now,
      microMicEnabled: false,
      activity: {
        id: 'story-quick-1',
        type: 'FINISH_SENTENCE',
        authorId: 'host-1',
        speakerUserId: 'sp-2',
        prompt: 'The boarding call came three minutes early…',
        startedAt: now,
      },
    });
    fixture.detectChanges();

    const quickBtns = fixture.nativeElement.querySelectorAll(
      '.engage-story-quick-btn',
    ) as NodeListOf<HTMLButtonElement>;
    expect(quickBtns.length).toBe(3);
    const chosenLine = quickBtns[0]!.textContent!.trim();
    quickBtns[0]?.click();
    expect(storyLines).toEqual([chosenLine]);

    TestBed.inject(MatDialog).closeAll();
  });

  it('keeps host engagement controls visible during lively conversation while gating Smart Spark on quiet delay', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-12-04T12:00:00Z'));
      const fixture = createPanelFixture();
      fixture.componentRef.setInput('canModerate', true);
      fixture.componentRef.setInput('isHost', true);
      fixture.componentRef.setInput('currentUserId', 'host-1');
      fixture.componentRef.setInput('quietSparkDelayMs', 15_000);
      fixture.componentRef.setInput('speakers', [
        { ...speakers[0]!, speaking: true },
        speakers[1]!,
      ]);
      fixture.componentRef.setInput('listeners', listeners);
      fixture.componentRef.setInput('snapshot', {
        revision: 1,
        serverNow: Date.now(),
        microMicEnabled: false,
      });
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('.engagement-bar')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('#openActivitiesStudioBtn')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('.smart-spark-bar')).toBeNull();

      // Speaker stops talking; Smart Spark stays hidden until quietSparkDelayMs elapses while host bar stays available
      fixture.componentRef.setInput('speakers', speakers);
      fixture.detectChanges();
      vi.advanceTimersByTime(10_000);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.engagement-bar')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('.smart-spark-bar')).toBeNull();

      vi.advanceTimersByTime(6_000);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.engagement-bar')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('.smart-spark-bar')).not.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps completed activity and closed poll visible until dismissed', () => {
    vi.useFakeTimers();
    try {
      const startMs = Date.now();
      const fixture = createPanelFixture();
      const nextTurns: { activityId: string; speakerUserId?: string }[] = [];
      const cleared: boolean[] = [];
      const revealRequests: string[] = [];
      const closedPolls: string[] = [];
      const dismissedPolls: string[] = [];

      fixture.componentInstance.nextTurn.subscribe((turn) => nextTurns.push(turn));
      fixture.componentInstance.clearActivity.subscribe(() => cleared.push(true));
      fixture.componentInstance.revealActivity.subscribe((id) => revealRequests.push(id));
      fixture.componentInstance.closePoll.subscribe((id) => closedPolls.push(id));
      fixture.componentInstance.pollDismissed.subscribe((id) => dismissedPolls.push(id));

      fixture.componentRef.setInput('canModerate', true);
      fixture.componentRef.setInput('isHost', true);
      fixture.componentRef.setInput('currentUserId', 'host-1');
      fixture.componentRef.setInput('speakers', speakers);
      fixture.componentRef.setInput('listeners', listeners);

      // 1. Hot Seat auto-rotation on timer end + Skip label
      fixture.componentRef.setInput('snapshot', {
        revision: 1,
        serverNow: startMs,
        microMicEnabled: false,
        activity: {
          id: 'hot-auto-1',
          turn: 3,
          type: 'HOT_SEAT',
          authorId: 'host-1',
          speakerUserId: 'host-1',
          prompt: 'Quick take',
          startedAt: startMs,
          endsAt: startMs + 5_000,
        },
      });
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('#passHotSeatTurnBtn')?.textContent).toContain(
        'Skip to Tariq',
      );

      vi.advanceTimersByTime(6_600);
      expect(nextTurns[0]).toEqual({
        activityId: 'hot-auto-1',
        expectedTurn: 3,
        speakerUserId: 'sp-2',
      });

      // 2. Story Chain idle rotation
      fixture.componentRef.setInput('storyTurnAutoAdvanceMs', 6_000);
      fixture.componentRef.setInput('snapshot', {
        revision: 2,
        serverNow: Date.now(),
        microMicEnabled: false,
        activity: {
          id: 'story-auto-1',
          type: 'FINISH_SENTENCE',
          authorId: 'host-1',
          speakerUserId: 'host-1',
          turn: 1,
          prompt: 'Once upon a time…',
          startedAt: Date.now(),
        },
      });
      fixture.detectChanges();
      vi.advanceTimersByTime(6_100);
      expect(nextTurns).toContainEqual({
        activityId: 'story-auto-1',
        expectedTurn: 1,
      });

      // 3. Quiz progression is server-owned; the room autopilot still closes the poll.
      fixture.componentRef.setInput('quizChainProgress', {
        currentNumber: 1,
        totalCount: 2,
        remainingCount: 1,
        categoryLabel: 'Travel',
      });
      fixture.componentRef.setInput('snapshot', {
        revision: 3,
        serverNow: Date.now(),
        microMicEnabled: false,
        activity: {
          id: 'quiz-auto-1',
          type: 'QUIZ_ROUND',
          authorId: 'host-1',
          startedAt: Date.now(),
          prompt: 'Question 1',
          options: ['A', 'B', 'C', 'D'],
          counts: [2, 1, 0, 0], // 3 votes == 3 people in room
          answerIndex: null,
        },
      });
      fixture.detectChanges();
      expect(fixture.componentInstance.effectiveMobileCardFocus()).toBe('activity');

      fixture.componentRef.setInput('snapshot', {
        revision: 3.5,
        serverNow: Date.now(),
        microMicEnabled: false,
        activity: {
          id: 'quiz-auto-1',
          type: 'QUIZ_ROUND',
          authorId: 'host-1',
          startedAt: Date.now(),
          prompt: 'Question 1',
          options: ['A', 'B', 'C', 'D'],
          counts: [2, 1, 0, 0], // 3 votes == 3 people in room
          answerIndex: null,
        },
        poll: {
          id: 'poll-auto-1',
          question: 'Enjoying trivia?',
          optionA: 'Yes',
          optionB: 'Switch',
          status: 'OPEN',
          countA: 2,
          countB: 1, // 3 votes == 3 people in room
        },
      });
      fixture.detectChanges();
      // Opening a poll while an activity already existed auto-focuses the poll card on mobile
      expect(fixture.componentInstance.effectiveMobileCardFocus()).toBe('poll');

      vi.advanceTimersByTime(1_600);
      expect(closedPolls).toEqual(['poll-auto-1']);

      // Server reflects revealed Q1 & closed Poll
      fixture.componentRef.setInput('snapshot', {
        revision: 4,
        serverNow: Date.now(),
        microMicEnabled: false,
        activity: {
          id: 'quiz-auto-1',
          type: 'QUIZ_ROUND',
          authorId: 'host-1',
          startedAt: Date.now(),
          prompt: 'Question 1',
          options: ['A', 'B', 'C', 'D'],
          counts: [2, 1, 0, 0],
          answerIndex: 0,
        },
        poll: {
          id: 'poll-auto-1',
          question: 'Enjoying trivia?',
          optionA: 'Yes',
          optionB: 'Switch',
          status: 'CLOSED',
          countA: 2,
          countB: 1,
        },
      });
      fixture.detectChanges();

      vi.advanceTimersByTime(4_100);

      // A server update advances or clears the quiz; this tab does not issue the transition.
      fixture.componentRef.setInput('quizChainProgress', {
        currentNumber: 2,
        totalCount: 2,
        remainingCount: 0,
        categoryLabel: 'Travel',
      });
      fixture.componentRef.setInput('snapshot', {
        revision: 5,
        serverNow: Date.now(),
        microMicEnabled: false,
        activity: {
          id: 'quiz-auto-2',
          type: 'QUIZ_ROUND',
          authorId: 'host-1',
          startedAt: Date.now(),
          prompt: 'Question 2',
          options: ['A', 'B', 'C', 'D'],
          counts: [1, 0, 0, 0],
          answerIndex: 0,
          quizReviewEndsAt: Date.now() + 4_000,
        },
        poll: {
          id: 'poll-auto-1',
          question: 'Enjoying trivia?',
          optionA: 'Yes',
          optionB: 'Switch',
          status: 'CLOSED',
          countA: 2,
          countB: 1,
        },
      });
      fixture.detectChanges();

      vi.advanceTimersByTime(8_100);
      fixture.detectChanges();
      expect(dismissedPolls).toEqual([]);
      expect(cleared).toEqual([]);
      expect(fixture.nativeElement.querySelector('#activityEngagementCard')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('#pollEngagementCard')).not.toBeNull();

      (fixture.nativeElement.querySelector('#dismissClosedPollBtn') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(dismissedPolls).toEqual(['poll-auto-1']);
      expect(fixture.nativeElement.querySelector('#activityEngagementCard')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('#pollEngagementCard')).toBeNull();

      // Quiz reveal remains server-owned when client auto-pacing is paused.
      fixture.componentRef.setInput('autopilotDefault', false);
      fixture.componentRef.setInput('snapshot', {
        revision: 6,
        serverNow: Date.now(),
        microMicEnabled: false,
        activity: {
          id: 'quiz-paused-1',
          type: 'QUIZ_ROUND',
          authorId: 'host-1',
          startedAt: Date.now(),
          prompt: 'Paused question',
          options: ['A', 'B', 'C', 'D'],
          counts: [2, 1, 0, 0],
          answerIndex: null,
        },
      });
      fixture.detectChanges();
      (fixture.nativeElement.querySelector('#activityMoreMenuBtn') as HTMLButtonElement).click();
      fixture.detectChanges();
      const autoPacingToggle = document.querySelector(
        '#toggleActivityAutopilotBtn',
      ) as HTMLButtonElement | null;
      expect(autoPacingToggle).toBeNull();

      vi.advanceTimersByTime(1_600);
      expect(revealRequests).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('renders Word Clue tiles, backend hints, close/solve feedback, speed podium, leaderboard streaks, chains, and Practice Aloud', () => {
    const now = Date.now();
    const hostFixture = createPanelFixture();
    const revealedHints: string[] = [];
    const practicedWords: string[] = [];
    const startedWordChains: unknown[] = [];
    const advancedWordChains: boolean[] = [];

    hostFixture.componentInstance.revealWordHint.subscribe((id) => revealedHints.push(id));
    hostFixture.componentInstance.practiceWord.subscribe((w) => practicedWords.push(w));
    hostFixture.componentInstance.startWordChain.subscribe((c) => startedWordChains.push(c));
    hostFixture.componentInstance.advanceWordChain.subscribe(() => advancedWordChains.push(true));

    hostFixture.componentRef.setInput('canModerate', true);
    hostFixture.componentRef.setInput('isHost', true);
    hostFixture.componentRef.setInput('currentUserId', 'host-1');
    hostFixture.componentRef.setInput('speakers', speakers);
    hostFixture.componentRef.setInput('listeners', listeners);
    hostFixture.componentRef.setInput('autopilotDefault', false);

    // 1. Studio launches a 3-word chain
    hostFixture.detectChanges();
    (
      hostFixture.nativeElement.querySelector('#openActivitiesStudioBtn') as HTMLButtonElement
    ).click();
    hostFixture.detectChanges();
    const wordMode = Array.from(document.querySelectorAll('.studio-game-catalog-row')).find(
      (button) => button.textContent?.includes('Word clue'),
    ) as HTMLButtonElement;
    wordMode.click();
    hostFixture.detectChanges();

    (document.querySelector('#wordTimerDisclosure summary') as HTMLElement).click();
    hostFixture.detectChanges();
    const threeWordsOpt = Array.from(
      document.querySelectorAll<HTMLButtonElement>('#wordChainCountSelect button'),
    ).find((option) => option.textContent?.trim() === '3')!;
    threeWordsOpt.click();
    hostFixture.detectChanges();

    expect(document.querySelector('#launchEngagementBtn')?.textContent).toContain(
      'Start 3-word chain',
    );
    (document.querySelector('#launchEngagementBtn') as HTMLButtonElement).click();
    expect(startedWordChains.length).toBe(1);
    TestBed.inject(MatDialog).closeAll();

    // 2. Active Word Clue with backend wordMask, hint button, and live solvers
    const firstWordChain = startedWordChains[0] as {
      readonly items: readonly {
        readonly prompt: string;
        readonly answerText: string;
      }[];
    };
    const round1Prompt = firstWordChain.items[0]!.prompt;
    const round1Answer = firstWordChain.items[0]!.answerText;

    hostFixture.componentRef.setInput('wordChainProgress', {
      currentNumber: 1,
      totalCount: 3,
      remainingCount: 2,
      categoryLabel: 'All topics',
    });
    hostFixture.componentRef.setInput('snapshot', {
      revision: 2,
      serverNow: now,
      microMicEnabled: false,
      activity: {
        id: 'wc-1',
        type: 'WORD_CHALLENGE',
        authorId: 'host-1',
        startedAt: now,
        prompt: round1Prompt,
        wordMask: 't _ _ _ _',
        revealedLettersCount: 1,
        canRevealWordHint: true,
      },
    });
    hostFixture.detectChanges();

    expect(hostFixture.nativeElement.textContent).toContain('Word 1 of 3');
    expect(
      hostFixture.nativeElement.querySelectorAll('.engage-word-tile').length,
    ).toBeGreaterThanOrEqual(4);
    expect(hostFixture.nativeElement.querySelectorAll('.engage-word-tile.is-revealed').length).toBe(
      1,
    );

    // 3. Host clicks Hint letter -> emits revealWordHint with activity id
    (hostFixture.nativeElement.querySelector('#revealWordLetterBtn') as HTMLButtonElement).click();
    expect(revealedHints).toEqual(['wc-1']);

    // 4. Backend delivers solved guess & gamification leaderboard
    hostFixture.componentRef.setInput('snapshot', {
      revision: 3,
      serverNow: now + 4_000,
      microMicEnabled: false,
      activity: {
        id: 'wc-1',
        type: 'WORD_CHALLENGE',
        authorId: 'host-1',
        startedAt: now,
        prompt: round1Prompt,
        wordMask: 't r _ _ n',
        revealedLettersCount: 2,
        canRevealWordHint: true,
        wordGuesses: [
          {
            id: 'wg-1',
            userId: 'sp-2',
            author: 'Tariq',
            text: round1Answer,
            result: 'solved',
            rank: 1,
            points: 90,
            elapsedSeconds: 4,
            createdAt: now + 4_000,
          },
        ],
      },
      gamification: {
        players: [
          {
            userId: 'sp-2',
            points: 90,
            quizPoints: 0,
            quizCorrectCount: 0,
            quizStreak: 0,
            quizBestStreak: 0,
            truthsPoints: 0,
            truthsSpottedCount: 0,
            truthsStreak: 0,
            truthsBluffWinsCount: 0,
            pollsVotedCount: 0,
            storyPoints: 0,
            storyLinesCount: 0,
            hotSeatTurnsCount: 0,
            wordPoints: 90,
            wordSolvesCount: 1,
            wordStreak: 2,
            wordBestStreak: 2,
            wordFastestSolveSec: 4,
          },
        ],
      },
    });
    hostFixture.detectChanges();

    expect(hostFixture.nativeElement.querySelector('.engage-word-podium')).toBeNull();
    expect(hostFixture.nativeElement.querySelector('#openRoomLeaderboardBtn')).not.toBeNull();

    // 5. Reveal answer shows solved tiles, Practice aloud CTA, and unlocked Next word button
    hostFixture.componentRef.setInput('snapshot', {
      revision: 4,
      serverNow: now + 5_000,
      microMicEnabled: false,
      activity: {
        id: 'wc-1',
        type: 'WORD_CHALLENGE',
        authorId: 'host-1',
        startedAt: now,
        prompt: round1Prompt,
        answerText: round1Answer,
      },
    });
    hostFixture.detectChanges();

    expect(
      hostFixture.nativeElement.querySelectorAll('.engage-word-tile.is-solved').length,
    ).toBeGreaterThanOrEqual(4);

    (
      hostFixture.nativeElement.querySelector('#practiceRevealedWordBtn') as HTMLButtonElement
    ).click();
    expect(practicedWords).toEqual([round1Answer]);

    (hostFixture.nativeElement.querySelector('#nextChainWordBtn') as HTMLButtonElement).click();
    expect(advancedWordChains).toEqual([true]);

    // 6. Listener perspective: submits guess inside card input, sees miss then solved feedback
    const listenerFixture = createPanelFixture();
    const submittedGuesses: string[] = [];
    listenerFixture.componentInstance.submitWordGuess.subscribe((g) => submittedGuesses.push(g));
    listenerFixture.componentRef.setInput('canModerate', false);
    listenerFixture.componentRef.setInput('currentUserId', 'l-1');
    listenerFixture.componentRef.setInput('speakers', speakers);
    listenerFixture.componentRef.setInput('listeners', listeners);
    listenerFixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: now,
      microMicEnabled: false,
      activity: {
        id: 'wc-listener-1',
        type: 'WORD_CHALLENGE',
        authorId: 'host-1',
        startedAt: now,
        prompt: 'Bold tiny shot of coffee brewed under pressure.',
        wordMask: 'e _ p _ _ _ _ o',
      },
    });
    listenerFixture.detectChanges();

    expect(listenerFixture.nativeElement.querySelectorAll('.engage-word-tile').length).toBe(8);
    const guessInput = listenerFixture.nativeElement.querySelector(
      '#wordGuessInput',
    ) as HTMLInputElement;
    guessInput.value = 'espresso';
    guessInput.dispatchEvent(new Event('input'));
    listenerFixture.detectChanges();
    (
      listenerFixture.nativeElement.querySelector('#submitWordGuessBtn') as HTMLButtonElement
    ).click();
    expect(submittedGuesses).toEqual(['espresso']);

    listenerFixture.componentRef.setInput('snapshot', {
      revision: 2,
      serverNow: now + 2_000,
      microMicEnabled: false,
      activity: {
        id: 'wc-listener-1',
        type: 'WORD_CHALLENGE',
        authorId: 'host-1',
        startedAt: now,
        prompt: 'Bold tiny shot of coffee brewed under pressure.',
        wordMask: 'e _ p _ _ _ _ o',
        wordGuesses: [
          {
            id: 'wg-miss',
            userId: 'l-1',
            author: 'Maya',
            text: 'latte',
            result: 'miss',
            createdAt: now + 1_500,
          },
        ],
      },
    });
    listenerFixture.detectChanges();
    expect(
      listenerFixture.nativeElement.querySelector('.engage-word-feedback')?.textContent,
    ).toContain('Not quite — try again.');

    listenerFixture.componentRef.setInput('snapshot', {
      revision: 3,
      serverNow: now + 3_000,
      microMicEnabled: false,
      activity: {
        id: 'wc-listener-1',
        type: 'WORD_CHALLENGE',
        authorId: 'host-1',
        startedAt: now,
        prompt: 'Bold tiny shot of coffee brewed under pressure.',
        wordMask: 'e _ p _ _ _ _ o',
        wordGuesses: [
          {
            id: 'wg-solved',
            userId: 'l-1',
            author: 'Maya',
            text: 'espresso',
            result: 'solved',
            rank: 1,
            points: 95,
            elapsedSeconds: 3,
            createdAt: now + 3_000,
          },
        ],
      },
    });
    listenerFixture.detectChanges();

    const feedbackText =
      listenerFixture.nativeElement.querySelector('.engage-word-feedback')?.textContent ?? '';
    expect(feedbackText).toContain('Solved');
    expect(/\p{Extended_Pictographic}/u.test(feedbackText)).toBe(false);
  });

  it('displays Quick Quiz outcomes, streak HUD, Standings button, and quiz-end leaderboard', async () => {
    const fixture = createPanelFixture();
    const guesses: { readonly activityId: string; readonly choice: number }[] = [];

    fixture.componentInstance.guess.subscribe((g) => guesses.push(g));

    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('currentUserId', 'u-1');
    fixture.componentRef.setInput('speakers', [
      {
        id: 'u-1',
        name: 'Me',
        initial: 'M',
        chipClass: 'c1',
        role: 'host',
        muted: false,
        speaking: false,
        isYou: true,
      },
    ]);
    fixture.componentRef.setInput('quizChainProgress', {
      currentNumber: 1,
      totalCount: 2,
      remainingCount: 1,
      categoryLabel: 'Science',
    });

    const t0 = Date.now();
    fixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: t0,
      microMicEnabled: false,
      activity: {
        id: 'quiz-g-1',
        type: 'QUIZ_ROUND',
        authorId: 'u-1',
        startedAt: t0,
        prompt: 'What keeps planets in orbit?',
        options: ['Gravity', 'Magnetism', 'Wind'],
        counts: [1, 0, 0],
      },
    });
    fixture.detectChanges();

    const nextBeforeReveal = fixture.nativeElement.querySelector(
      '#nextChainQuizBtn',
    ) as HTMLButtonElement | null;
    expect(nextBeforeReveal).toBeNull();
    expect(fixture.nativeElement.querySelector('#revealActivityBtn')).toBeNull();
    const firstOption = fixture.nativeElement.querySelector(
      '.truth-option.is-interactive',
    ) as HTMLButtonElement;
    firstOption.click();
    fixture.detectChanges();
    expect(guesses).toEqual([{ activityId: 'quiz-g-1', choice: 0 }]);

    fixture.componentRef.setInput('snapshot', {
      revision: 2,
      serverNow: t0 + 2_000,
      microMicEnabled: false,
      myGuess: 0,
      activity: {
        id: 'quiz-g-1',
        type: 'QUIZ_ROUND',
        authorId: 'u-1',
        startedAt: t0,
        prompt: 'What keeps planets in orbit?',
        options: ['Gravity', 'Magnetism', 'Wind'],
        answerIndex: 0,
        quizReviewEndsAt: t0 + 6_000,
        counts: [3, 1, 0],
        outcomes: [
          {
            userId: 'u-1',
            activityId: 'quiz-g-1',
            type: 'QUIZ_ROUND',
            role: 'GUESSER',
            correct: true,
            bluffWin: false,
            points: 95,
            totalPoints: 95,
            basePoints: 95,
            streakBonus: 0,
            streak: 1,
            bestStreak: 1,
            totalVotes: 4,
            correctCount: 3,
            wrongCount: 1,
            accuracyPercent: 75,
            elapsedSeconds: 2,
          },
        ],
        roundSummary: {
          totalVotes: 4,
          correctCount: 3,
          wrongCount: 1,
          accuracyPercent: 75,
        },
      },
      gamification: {
        players: [
          {
            userId: 'u-1',
            points: 95,
            quizPoints: 95,
            quizCorrectCount: 1,
            quizStreak: 1,
            quizBestStreak: 1,
            truthsPoints: 0,
            truthsSpottedCount: 0,
            truthsStreak: 0,
            truthsBluffWinsCount: 0,
            pollsVotedCount: 0,
            storyPoints: 0,
            storyLinesCount: 0,
            hotSeatTurnsCount: 0,
            wordPoints: 0,
            wordSolvesCount: 0,
            wordStreak: 0,
            wordBestStreak: 0,
          },
        ],
      },
    });
    fixture.detectChanges();

    const hud = fixture.nativeElement.querySelector('#quizHudStat')?.textContent ?? '';
    const summary = fixture.nativeElement.querySelector('#quizRoundSummary')?.textContent ?? '';
    expect(hud).toContain('Score 95');
    expect(hud).toContain('1 streak');
    expect(summary.trim()).toBe('3 of 4 right');
    expect(fixture.nativeElement.querySelector('.truth-feedback')).toBeNull();
    expect(/\p{Extended_Pictographic}/u.test(fixture.nativeElement.textContent ?? '')).toBe(false);

    // Standings button opens the leaderboard on demand
    const standingsBtn = fixture.nativeElement.querySelector(
      '#openRoomLeaderboardBtn',
    ) as HTMLButtonElement | null;
    expect(standingsBtn).not.toBeNull();
    standingsBtn?.click();
    fixture.detectChanges();
    expect(document.querySelector('#roomLeaderboardHeading')?.textContent).toContain(
      'Room standings',
    );
    TestBed.inject(MatDialog).closeAll();
    TestBed.tick();
    await vi.waitFor(() => expect(document.querySelector('#roomLeaderboardHeading')).toBeNull());

    // Quiz results open after the game is ended automatically.
    fixture.componentRef.setInput('quizChainProgress', {
      currentNumber: 2,
      totalCount: 2,
      remainingCount: 0,
      categoryLabel: 'Science',
    });
    fixture.componentRef.setInput('snapshot', {
      revision: 3,
      serverNow: t0 + 8_000,
      microMicEnabled: false,
      myGuess: 0,
      activity: {
        id: 'quiz-g-2',
        type: 'QUIZ_ROUND',
        authorId: 'u-1',
        startedAt: t0 + 5_000,
        prompt: 'Final question?',
        options: ['Yes', 'No'],
        answerIndex: 0,
        quizReviewEndsAt: t0 + 12_000,
        counts: [1, 0],
        roundSummary: {
          totalVotes: 1,
          correctCount: 1,
          wrongCount: 0,
          accuracyPercent: 100,
        },
      },
      gamification: {
        players: [
          {
            userId: 'u-1',
            points: 185,
            quizPoints: 185,
            quizCorrectCount: 2,
            quizStreak: 2,
            quizBestStreak: 2,
            truthsPoints: 0,
            truthsSpottedCount: 0,
            truthsStreak: 0,
            truthsBluffWinsCount: 0,
            pollsVotedCount: 0,
            storyPoints: 0,
            storyLinesCount: 0,
            hotSeatTurnsCount: 0,
            wordPoints: 0,
            wordSolvesCount: 0,
            wordStreak: 0,
            wordBestStreak: 0,
          },
        ],
      },
    });
    fixture.detectChanges();
    expect(document.querySelector('#roomLeaderboardHeading')).toBeNull();
    fixture.componentRef.setInput('snapshot', {
      ...fixture.componentInstance.snapshot()!,
      revision: 4,
      serverNow: t0 + 12_000,
      activity: null,
    });
    fixture.detectChanges();
    expect(document.querySelector('#roomLeaderboardHeading')?.textContent).toContain(
      'Quiz standings',
    );
    TestBed.inject(MatDialog).closeAll();
  });

  it('shows Two Truths author bluff wins, guesser outcomes, and round summary from backend snapshot', () => {
    const authorFixture = createPanelFixture();
    authorFixture.componentRef.setInput('canModerate', true);
    authorFixture.componentRef.setInput('currentUserId', 'host-1');

    const now = Date.now();
    authorFixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: now,
      microMicEnabled: false,
      activity: {
        id: 'tt-author-1',
        type: 'TWO_TRUTHS',
        authorId: 'host-1',
        startedAt: now,
        statements: ['I speak 3 languages', 'I climbed Fuji', 'I dislike coffee'],
        oddIndex: 2,
        counts: [2, 1, 1],
        outcomes: [
          {
            userId: 'host-1',
            activityId: 'tt-author-1',
            type: 'TWO_TRUTHS',
            role: 'AUTHOR',
            correct: false,
            bluffWin: true,
            points: 45,
            totalPoints: 45,
            basePoints: 45,
            streakBonus: 0,
            streak: 0,
            bestStreak: 0,
            totalVotes: 4,
            correctCount: 1,
            wrongCount: 3,
            accuracyPercent: 25,
          },
        ],
        roundSummary: {
          totalVotes: 4,
          correctCount: 1,
          wrongCount: 3,
          accuracyPercent: 25,
        },
      },
      gamification: {
        players: [
          {
            userId: 'host-1',
            points: 45,
            quizPoints: 0,
            quizCorrectCount: 0,
            quizStreak: 0,
            quizBestStreak: 0,
            truthsPoints: 45,
            truthsSpottedCount: 0,
            truthsStreak: 0,
            truthsBluffWinsCount: 1,
            pollsVotedCount: 0,
            storyPoints: 0,
            storyLinesCount: 0,
            hotSeatTurnsCount: 0,
            wordPoints: 0,
            wordSolvesCount: 0,
            wordStreak: 0,
            wordBestStreak: 0,
          },
        ],
      },
    });
    authorFixture.detectChanges();

    const authorFeedback =
      authorFixture.nativeElement.querySelector('.truth-feedback')?.textContent ?? '';
    expect(authorFeedback).toContain('Fooled 3 of 4');
    expect(authorFeedback).toContain('+45');
    expect(authorFeedback).toContain('bluff pts');
    expect(authorFixture.nativeElement.querySelector('#truthsHudStat')?.textContent).toContain(
      'Score 45',
    );

    // Guesser perspective
    const guesserFixture = createPanelFixture();
    guesserFixture.componentRef.setInput('canModerate', false);
    guesserFixture.componentRef.setInput('currentUserId', 'l-2');

    guesserFixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: now,
      microMicEnabled: false,
      activity: {
        id: 'tt-guess-1',
        type: 'TWO_TRUTHS',
        authorId: 'host-1',
        startedAt: now,
        statements: ['One', 'Two', 'Three'],
      },
    });
    guesserFixture.detectChanges();
    (
      guesserFixture.nativeElement.querySelectorAll(
        '.truth-option.is-interactive',
      )[1] as HTMLButtonElement
    ).click();

    guesserFixture.componentRef.setInput('snapshot', {
      revision: 2,
      serverNow: now + 1_500,
      microMicEnabled: false,
      myGuess: 1,
      activity: {
        id: 'tt-guess-1',
        type: 'TWO_TRUTHS',
        authorId: 'host-1',
        startedAt: now,
        statements: ['One', 'Two', 'Three'],
        oddIndex: 1,
        counts: [1, 2, 1],
        outcomes: [
          {
            userId: 'l-2',
            activityId: 'tt-guess-1',
            type: 'TWO_TRUTHS',
            role: 'GUESSER',
            correct: true,
            bluffWin: false,
            points: 80,
            totalPoints: 80,
            basePoints: 80,
            streakBonus: 0,
            streak: 1,
            bestStreak: 1,
            totalVotes: 4,
            correctCount: 2,
            wrongCount: 2,
            accuracyPercent: 50,
            elapsedSeconds: 2,
          },
        ],
        roundSummary: {
          totalVotes: 4,
          correctCount: 2,
          wrongCount: 2,
          accuracyPercent: 50,
        },
      },
    });
    guesserFixture.detectChanges();

    expect(guesserFixture.nativeElement.querySelector('.truth-feedback')?.textContent).toContain(
      'Nailed it — you spotted the lie!',
    );
    expect(
      guesserFixture.nativeElement.querySelector('#truthsRoundSummary')?.textContent,
    ).toContain('2 of 4 spotted the lie');
    expect(/\p{Extended_Pictographic}/u.test(guesserFixture.nativeElement.textContent ?? '')).toBe(
      false,
    );
  });

  it('tracks Story Chain beat progress, equal line points, contributor leaderboard, and continuations', () => {
    const fixture = createPanelFixture();
    const appendedLines: string[] = [];
    fixture.componentInstance.appendStoryLine.subscribe((line) => appendedLines.push(line));
    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('currentUserId', 'host-1');
    fixture.componentRef.setInput('speakers', speakers);

    const startedAt = Date.now();
    fixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: startedAt,
      microMicEnabled: false,
      activity: {
        id: 'story-g-1',
        type: 'FINISH_SENTENCE',
        authorId: 'host-1',
        speakerUserId: 'host-1',
        startedAt,
        prompt: 'The train stopped right before...',
        turn: 5,
        storyLines: [
          {
            id: 's1',
            userId: 'host-1',
            author: 'Nadia',
            text: 'Suddenly, the lights went out.',
            points: 20,
            usedTwist: true,
            createdAt: startedAt + 100,
          },
          {
            id: 's2',
            userId: 'sp-2',
            author: 'Tariq',
            text: 'Nobody checked the last car.',
            points: 20,
            usedTwist: false,
            createdAt: startedAt + 200,
          },
          {
            id: 's3',
            userId: 'host-1',
            author: 'Nadia',
            text: 'Plot twist: a suitcase began ringing.',
            points: 20,
            usedTwist: true,
            createdAt: startedAt + 300,
          },
          {
            id: 's4',
            userId: 'l-1',
            author: 'Maya',
            text: 'The conductor smiled calmly.',
            points: 20,
            usedTwist: false,
            createdAt: startedAt + 400,
          },
          {
            id: 's5',
            userId: 'host-1',
            author: 'Nadia',
            text: 'And the station appeared ahead.',
            points: 20,
            usedTwist: false,
            createdAt: startedAt + 500,
          },
        ],
        storySummary: {
          lineCount: 5,
          targetBeats: 5,
          progressPercent: 100,
          goalReached: true,
          contributorCount: 3,
          totalPoints: 100,
          contributors: [
            { userId: 'host-1', lineCount: 3, twistCount: 2, points: 60 },
            { userId: 'sp-2', lineCount: 1, twistCount: 0, points: 20 },
            { userId: 'l-1', lineCount: 1, twistCount: 0, points: 20 },
          ],
        },
      },
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#storyProgressLabel')?.textContent).toContain(
      'Goal reached · 5 lines · 3 contributors',
    );
    expect(fixture.nativeElement.querySelector('.engage-story-meter.is-complete')).not.toBeNull();

    const contributorsToggle = fixture.nativeElement.querySelector(
      '#toggleStoryContributorsBtn',
    ) as HTMLButtonElement;
    expect(contributorsToggle.getAttribute('aria-expanded')).toBe('false');
    expect(fixture.nativeElement.querySelectorAll('.engage-word-lb-row').length).toBe(0);
    expect(fixture.nativeElement.querySelector('#storyTotalPointsStat')).toBeNull();
    contributorsToggle.click();
    fixture.detectChanges();
    expect(contributorsToggle.getAttribute('aria-expanded')).toBe('true');
    expect(fixture.nativeElement.querySelectorAll('.engage-word-lb-row').length).toBe(3);
    expect(fixture.nativeElement.querySelector('#storyTotalPointsStat')?.textContent).toContain(
      '100 points',
    );
    const twistTags = fixture.nativeElement.querySelectorAll('.engage-story-line-pts.is-twist');
    expect(twistTags.length).toBe(2);
    expect(twistTags[0]?.textContent?.replace(/\s+/g, ' ').trim()).toContain('Twist +20 pts');
    expect(
      fixture.nativeElement.querySelector('.engage-story-line-pts:not(.is-twist)')?.textContent,
    ).toContain('20 pts');

    const quickLineBtn = fixture.nativeElement.querySelector(
      '.engage-story-quick-btn',
    ) as HTMLButtonElement;
    expect(quickLineBtn).not.toBeNull();
    quickLineBtn.click();
    expect(appendedLines.length).toBe(1);
  });

  it('tracks Hot Seat queue position, Standings access for listeners with scores, and voice-aware turn pacing', () => {
    vi.useFakeTimers();
    try {
      const fixture = createPanelFixture();
      const nextTurns: { activityId: string; speakerUserId?: string }[] = [];

      fixture.componentInstance.nextTurn.subscribe((t) => nextTurns.push(t));

      fixture.componentRef.setInput('canModerate', true);
      fixture.componentRef.setInput('isHost', true);
      fixture.componentRef.setInput('currentUserId', 'sp-1');
      fixture.componentRef.setInput('speakers', [
        {
          id: 'host-1',
          name: 'Host',
          initial: 'H',
          chipClass: 'c1',
          role: 'host',
          muted: false,
          speaking: true,
        },
        {
          id: 'sp-1',
          name: 'Noor',
          initial: 'N',
          chipClass: 'c2',
          role: 'speaker',
          muted: false,
          speaking: false,
          isYou: true,
        },
        {
          id: 'sp-2',
          name: 'Omar',
          initial: 'O',
          chipClass: 'c3',
          role: 'speaker',
          muted: false,
          speaking: false,
        },
      ]);

      const t0 = Date.now();
      vi.setSystemTime(t0);
      fixture.componentRef.setInput('snapshot', {
        revision: 1,
        serverNow: t0,
        microMicEnabled: false,
        activity: {
          id: 'hs-1',
          turn: 4,
          type: 'HOT_SEAT',
          authorId: 'host-1',
          speakerUserId: 'host-1',
          startedAt: t0,
          endsAt: t0 + 3_000,
          prompt: 'What habit changed your week?',
        },
      });
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('#hotSeatQueueStat')?.textContent).toContain(
        '1 of 3',
      );
      // While host-1 is actively speaking, Hot Seat holds before passing the mic at endsAt + 1.5s
      vi.advanceTimersByTime(4_600);
      expect(nextTurns).toEqual([]);

      // When host-1 stops speaking, turn passes cleanly with next speakerUserId
      fixture.componentRef.setInput('speakers', [
        {
          id: 'host-1',
          name: 'Host',
          initial: 'H',
          chipClass: 'c1',
          role: 'host',
          muted: false,
          speaking: false,
        },
        {
          id: 'sp-1',
          name: 'Noor',
          initial: 'N',
          chipClass: 'c2',
          role: 'speaker',
          muted: false,
          speaking: false,
          isYou: true,
        },
        {
          id: 'sp-2',
          name: 'Omar',
          initial: 'O',
          chipClass: 'c3',
          role: 'speaker',
          muted: false,
          speaking: false,
        },
      ]);
      fixture.detectChanges();
      vi.advanceTimersByTime(500);
      expect(nextTurns).toEqual([{ activityId: 'hs-1', expectedTurn: 4, speakerUserId: 'sp-1' }]);

      // Pass turn to sp-1 (current user).
      fixture.componentRef.setInput('snapshot', {
        revision: 2,
        serverNow: Date.now(),
        microMicEnabled: false,
        activity: {
          id: 'hs-1',
          type: 'HOT_SEAT',
          authorId: 'host-1',
          speakerUserId: 'sp-1',
          startedAt: t0,
          prompt: 'What habit changed your week?',
        },
        gamification: {
          players: [
            {
              userId: 'sp-1',
              points: 20,
              quizPoints: 0,
              quizCorrectCount: 0,
              quizStreak: 0,
              quizBestStreak: 0,
              truthsPoints: 0,
              truthsSpottedCount: 0,
              truthsStreak: 0,
              truthsBluffWinsCount: 0,
              pollsVotedCount: 0,
              storyPoints: 0,
              storyLinesCount: 0,
              hotSeatTurnsCount: 1,
              wordPoints: 0,
              wordSolvesCount: 0,
              wordStreak: 0,
              wordBestStreak: 0,
            },
          ],
        },
      });
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('#hotSeatQueueStat')?.textContent?.trim()).toBe(
        '2 of 3',
      );
      expect(fixture.nativeElement.querySelector('#hotSeatProp-CLAP')).toBeNull();

      // Passive listener still gets Standings button when room scores exist
      fixture.componentRef.setInput('canModerate', false);
      fixture.componentRef.setInput('isHost', false);
      fixture.componentRef.setInput('currentUserId', 'l-1');
      fixture.componentRef.setInput('snapshot', {
        revision: 3,
        serverNow: Date.now(),
        microMicEnabled: false,
        activity: {
          id: 'hs-1',
          type: 'HOT_SEAT',
          authorId: 'host-1',
          speakerUserId: 'sp-1',
          startedAt: t0,
          prompt: 'What habit changed your week?',
        },
        gamification: {
          players: [
            {
              userId: 'sp-1',
              points: 20,
              quizPoints: 0,
              quizCorrectCount: 0,
              quizStreak: 0,
              quizBestStreak: 0,
              truthsPoints: 0,
              truthsSpottedCount: 0,
              truthsStreak: 0,
              truthsBluffWinsCount: 0,
              pollsVotedCount: 0,
              storyPoints: 0,
              storyLinesCount: 0,
              hotSeatTurnsCount: 1,
              wordPoints: 0,
              wordSolvesCount: 0,
              wordStreak: 0,
              wordBestStreak: 0,
            },
          ],
        },
      });
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('#openRoomLeaderboardBtn')).not.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps revealed Quick quiz clean without redundant author, Wrap up timer, or zero-vote labels', () => {
    const fixture = createPanelFixture();
    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('currentUserId', 'host-1');
    fixture.componentRef.setInput('speakers', speakers);

    const t0 = Date.now();
    fixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: t0 + 6_000,
      microMicEnabled: false,
      myGuess: 1,
      activity: {
        id: 'quiz-clean-1',
        type: 'QUIZ_ROUND',
        authorId: 'host-1',
        startedAt: t0,
        endsAt: t0 + 1_000, // already expired; should still stay hidden once revealed
        prompt: 'Which sounds warmest when you did not catch what a speaker just said?',
        options: ['“Repeat that.”', '“Sorry, could you say it once more?”', '“Speak louder.”'],
        answerIndex: 1,
        counts: [0, 1, 0],
        outcomes: [
          {
            userId: 'host-1',
            activityId: 'quiz-clean-1',
            type: 'QUIZ_ROUND',
            role: 'GUESSER',
            correct: true,
            bluffWin: false,
            points: 96,
            totalPoints: 179,
            basePoints: 86,
            streakBonus: 10,
            streak: 2,
            bestStreak: 2,
            totalVotes: 1,
            correctCount: 1,
            wrongCount: 0,
            accuracyPercent: 100,
            elapsedSeconds: 5.586,
          },
        ],
        roundSummary: {
          totalVotes: 1,
          correctCount: 1,
          wrongCount: 0,
          accuracyPercent: 100,
        },
      },
    });
    fixture.detectChanges();

    const text = (fixture.nativeElement.textContent ?? '').replace(/\s+/g, ' ').trim();
    expect(text).not.toContain('by Nadia');
    expect(text).not.toContain('Wrap up');
    expect(text).not.toContain('Right ·');
    expect(text).not.toContain('Votes ·');
    expect(text).not.toContain('streak bonus');
    expect(text).not.toContain('Talk it over');
    expect(text).not.toContain('1 vote');
    expect(fixture.nativeElement.querySelector('#quizRoundSummary')).toBeNull();
    expect(fixture.nativeElement.querySelector('.truth-feedback')).toBeNull();

    const correct = fixture.nativeElement.querySelectorAll('.quiz-is-correct');
    expect(correct).toHaveLength(1);
    expect(correct[0].querySelector('.truth-text')?.textContent).toBe(
      '“Sorry, could you say it once more?”',
    );
    expect(correct[0].querySelector('.quiz-result-icon')?.textContent.trim()).toBe('check');
    expect(text).not.toMatch(/\d+%/);
    expect(fixture.nativeElement.querySelector('.quiz-feedback')?.textContent).toContain('+96 pts');
  });

  it('uses only a top timer rail and shows the revealed word once in tiles', () => {
    const fixture = createPanelFixture();
    const now = Date.now();
    const activity = {
      id: 'word-compact',
      type: 'WORD_CHALLENGE' as const,
      authorId: 'host-1',
      startedAt: now - 5000,
      endsAt: now + 25000,
      prompt: 'A type of coffee',
      wordMask: '_ _ _ _ _ _ _ _',
    };
    const snapshot = { revision: 1, serverNow: now, microMicEnabled: false };
    fixture.componentRef.setInput('snapshot', { ...snapshot, activity });
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const progress = host.querySelector('.engage-card-progress[role="progressbar"]');
    expect(progress?.getAttribute('aria-valuetext')).toBe(
      fixture.componentInstance.formatTimer(fixture.componentInstance.activitySeconds()),
    );
    expect(host.querySelector('.engage-timer')).toBeNull();
    expect(host.querySelector('.engage-word-board')?.getAttribute('aria-label')).toBe(
      '8-letter word puzzle',
    );
    expect(host.textContent).not.toContain('8 letters');
    expect(host.textContent).not.toContain('espresso');

    fixture.componentRef.setInput('snapshot', {
      ...snapshot,
      revision: 2,
      activity: { ...activity, answerText: 'espresso' },
    });
    fixture.detectChanges();
    expect(host.querySelector('.engage-card-progress')).toBeNull();
    expect(host.querySelector('#activityStatusBar')).toBeNull();
    expect(host.querySelector('.engage-word-board')?.getAttribute('aria-label')).toBe(
      'Revealed word: espresso',
    );
    expect(
      Array.from(host.querySelectorAll('.engage-word-tile'), (tile) =>
        tile.textContent?.trim(),
      ).join(''),
    ).toBe('espresso');
    expect(host.querySelector('#saveWordToNotebookBtn')).not.toBeNull();
    expect(host.textContent).not.toContain('Answer: espresso');
  });

  it('keeps Two Truths author concise and omits empty True vote clutter', () => {
    const fixture = createPanelFixture();
    fixture.componentRef.setInput('canModerate', false);
    fixture.componentRef.setInput('currentUserId', 'l-2');
    fixture.componentRef.setInput('speakers', speakers);

    const now = Date.now();
    fixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: now + 5_000,
      microMicEnabled: false,
      myGuess: 0,
      activity: {
        id: 'tt-clean-1',
        type: 'TWO_TRUTHS',
        authorId: 'host-1',
        startedAt: now,
        endsAt: now + 1_000,
        statements: ['Line 1', 'Line 2', 'Line 3'],
        oddIndex: 2,
        counts: [1, 0, 0],
      },
    });
    fixture.detectChanges();

    const headerMeta = fixture.nativeElement.querySelector('.engage-card-meta')?.textContent ?? '';
    expect(headerMeta).toContain('Nadia');
    expect(headerMeta).not.toContain('by Nadia');
    expect(fixture.nativeElement.querySelector('.engage-timer')).toBeNull();

    const text = fixture.nativeElement.textContent ?? '';
    expect(text).not.toContain('True ·');
    expect(text).not.toContain('Votes ·');
  });

  it('renders custom Quiz picks as flat category sections with icons and no answer peeking', () => {
    const fixture = createPanelFixture();
    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('currentUserId', 'host-1');
    fixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: Date.now(),
      microMicEnabled: false,
    });
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('#openActivitiesStudioBtn') as HTMLButtonElement).click();
    fixture.detectChanges();

    const quizBtn = Array.from(document.querySelectorAll('.studio-game-catalog-row')).find((el) =>
      el.textContent?.includes('Quick quiz'),
    ) as HTMLButtonElement;
    expect(quizBtn).toBeDefined();
    quizBtn.click();
    fixture.detectChanges();
    const findQuestionBtn = Array.from(document.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('Find a question'),
    ) as HTMLButtonElement;
    expect(findQuestionBtn).toBeDefined();
    findQuestionBtn.click();
    fixture.detectChanges();

    const headers = Array.from(
      document.querySelectorAll('.studio-quiz-category-head'),
    ) as HTMLElement[];
    expect(headers).toHaveLength(2);
    expect(
      headers.map((h) => h.querySelector('.studio-quiz-category-title')?.textContent?.trim()),
    ).toEqual(['Science & Nature', 'Geography & Travel']);
    expect(headers.every((h) => h.tagName === 'H4' && h.querySelector('app-engagement-icon'))).toBe(
      true,
    );
    expect(headers.every((h) => h.getAttribute('aria-expanded') === null)).toBe(true);
    expect(document.querySelectorAll('mat-expansion-panel')).toHaveLength(0);
    expect(document.querySelectorAll('.studio-quiz-category-body')).toHaveLength(2);
    expect(
      Array.from(document.querySelectorAll('.studio-quiz-category-count')).map((el) =>
        el.textContent?.trim(),
      ),
    ).toEqual(['3', '1']);

    expect(document.querySelector('#toggleQuizAnswersBtn')).toBeNull();
    expect(document.querySelectorAll('.studio-quiz-option-row.is-answer').length).toBe(0);

    TestBed.inject(MatDialog).closeAll();
    TestBed.tick();
  });

  it('shows up to 50 quiz questions in each All topics category', () => {
    const fixture = createPanelFixture();
    const suggestions: EngagementSuggestion[] = [
      ...(['science', 'geography'] as const).flatMap((categoryId) =>
        Array.from({ length: 55 }, (_, index) => ({
          id: `${categoryId}-quiz-${index}`,
          mode: 'QUIZ_ROUND' as const,
          text: `${categoryId} question ${index + 1}`,
          options: ['A', 'B', 'C', 'D'],
          answerIndex: 0,
          categoryId,
          categoryLabel: categoryId === 'science' ? 'Science & Nature' : 'Geography & Travel',
        })),
      ),
    ];
    fixture.componentRef.setInput('contentSuggestions', suggestions);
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

    (fixture.nativeElement.querySelector('#openActivitiesStudioBtn') as HTMLButtonElement).click();
    fixture.detectChanges();
    const quizMode = Array.from(document.querySelectorAll('.studio-game-catalog-row')).find(
      (button) => button.textContent?.includes('Quick quiz'),
    ) as HTMLButtonElement;
    quizMode.click();
    fixture.detectChanges();
    Array.from(document.querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent?.includes('Find a question'))
      ?.click();
    fixture.detectChanges();

    const questionCounts = Array.from(document.querySelectorAll('.studio-quiz-category-count')).map(
      (element) => element.textContent?.trim(),
    );
    expect(questionCounts).toEqual(['50', '50']);
    expect(document.querySelectorAll('.studio-quiz-category-body')).toHaveLength(2);

    TestBed.inject(MatDialog).closeAll();
  });

  it('pre-selects a smart Ready-made quiz pack with duotone icons and launches cleanly in 1 tap', () => {
    const fixture = createPanelFixture();
    const launchedChains: unknown[] = [];
    fixture.componentInstance.startQuizChain.subscribe((payload) => launchedChains.push(payload));

    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('currentUserId', 'host-1');
    fixture.componentRef.setInput('roomTitle', 'Tokyo Travel Stories');
    fixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: Date.now(),
      microMicEnabled: false,
    });
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('#openActivitiesStudioBtn') as HTMLButtonElement).click();
    fixture.detectChanges();

    const quizMode = Array.from(document.querySelectorAll('.studio-game-catalog-row')).find(
      (button) => button.textContent?.includes('Quick quiz'),
    ) as HTMLButtonElement;
    quizMode.click();
    fixture.detectChanges();
    (document.querySelector('button.studio-selected-pack') as HTMLButtonElement).click();
    fixture.detectChanges();

    const packCards = Array.from(
      document.querySelectorAll('button.studio-quiz-pack-card'),
    ) as HTMLButtonElement[];
    expect(packCards).toHaveLength(6);
    expect(packCards.every((card) => Boolean(card.querySelector('app-engagement-icon svg')))).toBe(
      true,
    );

    const landmarksCard = packCards.find((card) => card.dataset['pack'] === 'landmarks');
    expect(landmarksCard?.getAttribute('aria-pressed')).toBe('true');
    expect(landmarksCard?.textContent).toContain('Suggested');

    const englishCard = packCards.find((card) => card.dataset['pack'] === 'everyday-english');
    englishCard?.click();
    fixture.detectChanges();
    expect(document.querySelector('button.studio-selected-pack')?.textContent).toContain(
      'Everyday English',
    );

    (document.querySelector('button.studio-selected-pack') as HTMLButtonElement).click();
    fixture.detectChanges();
    const reopened = Array.from(
      document.querySelectorAll('button.studio-quiz-pack-card'),
    ) as HTMLButtonElement[];
    const englishReopened = reopened.find((card) => card.dataset['pack'] === 'everyday-english');
    expect(englishReopened?.getAttribute('aria-pressed')).toBe('true');
    expect(englishReopened?.querySelector('.studio-mode-check')).not.toBeNull();
    expect(
      reopened.find((card) => card.dataset['pack'] === 'landmarks')?.getAttribute('aria-pressed'),
    ).toBe('false');
    englishReopened?.click();
    fixture.detectChanges();

    const launchBtn = document.querySelector('#launchEngagementBtn') as HTMLButtonElement;
    expect(launchBtn.disabled).toBe(false);
    launchBtn.click();
    fixture.detectChanges();

    expect(launchedChains).toHaveLength(1);
    expect(launchedChains[0]).toMatchObject({
      categoryLabel: 'Everyday English',
    });
    expect((launchedChains[0] as { items: unknown[] }).items).toHaveLength(5);

    TestBed.inject(MatDialog).closeAll();
  });

  it('shows selected pack without sample peeking and collapses optional round settings in Studio', () => {
    const fixture = createPanelFixture();
    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('currentUserId', 'host-1');
    fixture.componentRef.setInput('roomTitle', 'Tokyo Travel Stories');
    fixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: Date.now(),
      microMicEnabled: false,
    });
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('#openActivitiesStudioBtn') as HTMLButtonElement).click();
    fixture.detectChanges();

    const quizMode = Array.from(document.querySelectorAll('.studio-game-catalog-row')).find(
      (button) => button.textContent?.includes('Quick quiz'),
    ) as HTMLButtonElement;
    quizMode.click();
    fixture.detectChanges();

    const selectedPack = document.querySelector('button.studio-selected-pack');
    expect(selectedPack?.textContent).toContain('Landmark trail');
    expect(selectedPack?.textContent).toContain('100 questions · EN');
    expect(
      document.querySelector('#packOptionsDisclosure .studio-optional-meta')?.textContent,
    ).toContain('5 questions · All difficulties');
    expect(
      document.querySelectorAll('.studio-pack-sample-item, .studio-pack-sample-answer'),
    ).toHaveLength(0);
    expect(document.querySelector('#togglePackAnswersBtn')).toBeNull();
    expect(document.querySelector('#shuffleQuizPackQueueBtn')).not.toBeNull();
    expect(document.querySelector('#launchEngagementBtn')?.textContent).toContain(
      'Start 5-question quiz',
    );

    const optionsDisclosure = document.querySelector(
      '#packOptionsDisclosure',
    ) as HTMLDetailsElement | null;
    expect(optionsDisclosure).not.toBeNull();
    expect(optionsDisclosure?.open).toBe(false);

    TestBed.inject(MatDialog).closeAll();
  });

  it('shows clear host and participant status cues on activity and poll cards and sets RTL on Arabic word clues', () => {
    const now = Date.now();
    const fixture = createPanelFixture();
    fixture.componentRef.setInput('canModerate', false);
    fixture.componentRef.setInput('isHost', false);
    fixture.componentRef.setInput('currentUserId', 'l-1');
    fixture.componentRef.setInput('speakers', speakers);
    fixture.componentRef.setInput('listeners', listeners);
    fixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: now,
      microMicEnabled: false,
      activity: {
        id: 'word-ar-1',
        type: 'WORD_CHALLENGE',
        authorId: 'host-1',
        startedAt: now,
        prompt: 'مبنى قديم في القاهرة',
        wordMask: '_ _ _',
      },
      poll: {
        id: 'poll-cue-1',
        question: 'Prefer Arabic or English round next?',
        optionA: 'Arabic',
        optionB: 'English',
        status: 'OPEN',
        countA: 1,
        countB: 0,
      },
    });
    fixture.detectChanges();

    const activityBar = fixture.nativeElement.querySelector(
      '#activityStatusBar',
    ) as HTMLElement | null;
    expect(activityBar?.getAttribute('data-phase')).toBe('waiting');
    expect(activityBar?.textContent).toContain('Type your guess below');

    expect(fixture.nativeElement.querySelector('#pollStatusBar')).toBeNull();
    expect(fixture.nativeElement.querySelector('#poll-result-a')?.textContent).toContain(
      '100% · 1',
    );

    const wordBoard = fixture.nativeElement.querySelector(
      '.engage-word-board',
    ) as HTMLElement | null;
    expect(wordBoard?.getAttribute('dir')).toBe('rtl');

    // Host sees moderation status cue on active Two Truths round
    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('currentUserId', 'host-1');
    fixture.componentRef.setInput('snapshot', {
      revision: 2,
      serverNow: now,
      microMicEnabled: false,
      myPollVote: 'A',
      activity: {
        id: 'tt-cue-1',
        type: 'TWO_TRUTHS',
        authorId: 'host-1',
        startedAt: now,
        statements: ['A', 'B', 'C'],
        counts: [1, 1, 0],
        oddIndex: null,
      },
      poll: {
        id: 'poll-cue-1',
        question: 'Prefer Arabic or English round next?',
        optionA: 'Arabic',
        optionB: 'English',
        status: 'OPEN',
        countA: 2,
        countB: 0,
      },
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#activityStatusBar')?.textContent).toContain(
      '2 guesses submitted',
    );
    expect(fixture.nativeElement.querySelector('#pollStatusBar')).toBeNull();
    expect(
      fixture.nativeElement
        .querySelector('[aria-labelledby="poll-option-a"]')
        ?.getAttribute('aria-pressed'),
    ).toBe('true');
    expect(fixture.nativeElement.querySelector('#poll-result-a')?.textContent).toContain(
      '100% · 2',
    );
  });

  it('omits #openRoomLeaderboardBtn and collapses empty engagement bar on compact mobile while still opening standings programmatically', () => {
    const fixture = createPanelFixture();
    fixture.componentRef.setInput('hideBarStandings', true);
    fixture.componentRef.setInput('canModerate', false);
    fixture.componentRef.setInput('currentUserId', 'l-1');
    fixture.componentRef.setInput('speakers', speakers);
    fixture.componentRef.setInput('listeners', listeners);
    const now = Date.now();
    fixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: now,
      microMicEnabled: false,
      activity: {
        id: 'quiz-mobile-clean',
        type: 'QUIZ_ROUND',
        authorId: 'host-1',
        startedAt: now,
        prompt: 'Which sounds warmer?',
        options: ['A', 'B'],
        counts: [1, 0],
      },
      gamification: {
        players: [
          {
            userId: 'l-1',
            points: 90,
            quizPoints: 90,
            quizCorrectCount: 1,
            quizStreak: 1,
            quizBestStreak: 1,
            truthsPoints: 0,
            truthsSpottedCount: 0,
            truthsStreak: 0,
            truthsBluffWinsCount: 0,
            pollsVotedCount: 0,
            storyPoints: 0,
            storyLinesCount: 0,
            hotSeatTurnsCount: 0,
            wordPoints: 0,
            wordSolvesCount: 0,
            wordStreak: 0,
            wordBestStreak: 0,
          },
        ],
      },
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#openRoomLeaderboardBtn')).toBeNull();
    expect(fixture.nativeElement.querySelector('.engagement-bar')).toBeNull();
    expect(
      fixture.nativeElement.querySelector('.engagement-shell')?.classList.contains('is-empty'),
    ).toBe(false);

    // Moderator on mobile keeps host tool pills cleanly without Standings taking a slot
    fixture.componentRef.setInput('canModerate', true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#openRoomLeaderboardBtn')).toBeNull();
    expect(fixture.nativeElement.querySelector('#openActivitiesStudioBtn')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#openMicroMicStudioBtn')).toBeNull();
    (fixture.nativeElement.querySelector('#openActivitiesStudioBtn') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(document.querySelector('.studio-mic-launcher')?.textContent).toContain('30-second mic');
    expect(document.querySelector('[aria-label="Enable 30-second mic turns"]')).not.toBeNull();
    expect(document.querySelector('.studio-mic-manage button')?.textContent).toContain(
      'Invite listeners',
    );
    TestBed.inject(MatDialog).closeAll();
    fixture.detectChanges();

    // Standings dialog still opens via openStandings()
    fixture.componentInstance.openStandings();
    fixture.detectChanges();
    expect(document.querySelector('#roomLeaderboardHeading')?.textContent).toContain(
      'Room standings',
    );
    TestBed.inject(MatDialog).closeAll();
  });

  it('filters Hot Seat, Story Chain, Two Truths, and Poll by EN/FR/AR packs and difficulty', () => {
    const fixture = createPanelFixture();
    const openedPolls: unknown[] = [];
    fixture.componentInstance.openPoll.subscribe((payload) => openedPolls.push(payload));

    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('currentUserId', 'host-1');
    fixture.componentRef.setInput('contentSuggestions', [
      {
        id: 'hs-easy',
        mode: 'HOT_SEAT',
        text: 'Easy hot-seat prompt',
        categoryId: 'science',
        difficulty: 'easy',
      },
      {
        id: 'hs-medium',
        mode: 'HOT_SEAT',
        text: 'Medium hot-seat prompt',
        categoryId: 'geography',
        difficulty: 'medium',
      },
      {
        id: 'hs-hard',
        mode: 'HOT_SEAT',
        text: 'Hard hot-seat prompt',
        categoryId: 'food',
        difficulty: 'hard',
      },
    ]);
    fixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: Date.now(),
      microMicEnabled: false,
    });
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('#openActivitiesStudioBtn') as HTMLButtonElement).click();
    fixture.detectChanges();

    const click = (selector: string) => {
      const el = document.querySelector<HTMLButtonElement>(selector);
      expect(el, selector).not.toBeNull();
      el!.click();
      fixture.detectChanges();
    };
    const packIds = () =>
      Array.from(document.querySelectorAll('.studio-game-pack-card')).map((c) =>
        c.getAttribute('data-game-pack'),
      );
    const backToSetup = () => click('button[aria-label="Back to setup"]');
    const backToGames = () => click('button[aria-label="Back to games"]');

    click('[data-mode="HOT_SEAT"]');
    click('.studio-selected-pack');
    expect(packIds()).toHaveLength(4);
    expect(packIds().every((id) => id?.endsWith('-en'))).toBe(true);
    click('[data-pack-lang="fr"] button');
    expect(packIds()).toHaveLength(4);
    expect(packIds().every((id) => id?.endsWith('-fr'))).toBe(true);
    backToSetup();
    click('.studio-browse-prompts');
    expect(
      Array.from(document.querySelectorAll('.studio-difficulty-group-head')).map((el) =>
        el.textContent?.trim(),
      ),
    ).toEqual(['Easy', 'Medium', 'Hard']);
    click('[data-difficulty-filter="hard"] button');
    expect(
      Array.from(document.querySelectorAll('.studio-difficulty-group-head')).map((el) =>
        el.textContent?.trim(),
      ),
    ).toEqual(['Hard']);
    expect(
      Array.from(document.querySelectorAll('.studio-difficulty-sections .studio-preset-chip')).map(
        (el) => el.textContent?.trim(),
      ),
    ).toEqual(['Hard hot-seat prompt']);
    backToSetup();
    backToGames();

    click('[data-mode="FINISH_SENTENCE"]');
    click('.studio-selected-pack');
    expect(packIds()).toHaveLength(4);
    expect(packIds().every((id) => id?.endsWith('-fr'))).toBe(true);
    expect(document.querySelector('.studio-pack-catalog')?.textContent).toMatch(
      /conscience|inconnus/i,
    );
    backToSetup();
    backToGames();

    click('[data-mode="TWO_TRUTHS"]');
    click('.studio-truths-inspiration');
    expect(packIds()).toHaveLength(4);
    expect(packIds().every((id) => id?.endsWith('-fr'))).toBe(true);
    backToSetup();
    backToGames();

    click('[data-mode="POLL"]');
    click('.studio-selected-pack');
    expect(packIds()).toHaveLength(4);
    expect(packIds().every((id) => id?.endsWith('-fr'))).toBe(true);
    click('.studio-game-pack-card[data-game-pack$="-fr"]');
    click('#launchPollBtn');
    expect(openedPolls).toHaveLength(1);

    TestBed.inject(MatDialog).closeAll();
  });

  it('launches Quick Quiz ready-made packs filtered to Hard difficulty', () => {
    const fixture = createPanelFixture();
    const launchedQuizChains: unknown[] = [];
    fixture.componentInstance.startQuizChain.subscribe((payload) =>
      launchedQuizChains.push(payload),
    );

    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('currentUserId', 'host-1');
    fixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: Date.now(),
      microMicEnabled: false,
    });
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('#openActivitiesStudioBtn') as HTMLButtonElement).click();
    fixture.detectChanges();

    const quizMode = Array.from(document.querySelectorAll('.studio-game-catalog-row')).find(
      (button) => button.textContent?.includes('Quick quiz'),
    ) as HTMLButtonElement;
    quizMode.click();
    fixture.detectChanges();
    (document.querySelector('#packOptionsDisclosure summary') as HTMLElement).click();
    fixture.detectChanges();
    (document.querySelector('[data-difficulty-filter="hard"] button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(
      document.querySelector('#packOptionsDisclosure .studio-optional-meta')?.textContent,
    ).toContain('5 questions · Hard');
    expect(
      document
        .querySelector('[data-difficulty-filter="hard"]')
        ?.classList.contains('mat-button-toggle-checked'),
    ).toBe(true);
    (document.querySelector('#launchEngagementBtn') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(launchedQuizChains).toHaveLength(1);
    const hardQuizItems = (launchedQuizChains[0] as { items: { difficulty?: string }[] }).items;
    expect(hardQuizItems).toHaveLength(5);
    expect(hardQuizItems.every((item) => item.difficulty === 'hard')).toBe(true);

    TestBed.inject(MatDialog).closeAll();
  });

  it('launches Word Clue Arabic pack 3-word chain filtered to Medium difficulty', () => {
    const fixture = createPanelFixture();
    const launchedWordChains: unknown[] = [];
    fixture.componentInstance.startWordChain.subscribe((payload) =>
      launchedWordChains.push(payload),
    );

    fixture.componentRef.setInput('canModerate', true);
    fixture.componentRef.setInput('isHost', true);
    fixture.componentRef.setInput('currentUserId', 'host-1');
    fixture.componentRef.setInput('snapshot', {
      revision: 1,
      serverNow: Date.now(),
      microMicEnabled: false,
    });
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('#openActivitiesStudioBtn') as HTMLButtonElement).click();
    fixture.detectChanges();

    const wordMode = Array.from(document.querySelectorAll('.studio-game-catalog-row')).find(
      (button) => button.textContent?.includes('Word clue'),
    ) as HTMLButtonElement;
    wordMode.click();
    fixture.detectChanges();
    const click = (selector: string) => {
      const el = document.querySelector<HTMLButtonElement>(selector);
      expect(el, selector).not.toBeNull();
      el!.click();
      fixture.detectChanges();
    };
    click('.studio-feature-actions button:first-of-type');
    expect(document.querySelectorAll('.studio-game-pack-card')).toHaveLength(4);
    click('[data-pack-lang="ar"] button');
    expect(
      document
        .querySelector('.studio-game-pack-card[data-game-pack="wc-cafe-ar"]')
        ?.getAttribute('aria-pressed'),
    ).toBe('true');
    click('button[aria-label="Back to setup"]');
    Array.from(document.querySelectorAll<HTMLButtonElement>('.studio-feature-actions button'))
      .find((b) => b.textContent?.includes('Browse clues'))!
      .click();
    fixture.detectChanges();
    click('[data-difficulty-filter="medium"] button');
    click('button[aria-label="Back to setup"]');
    (document.querySelector('#wordTimerDisclosure summary') as HTMLElement).click();
    fixture.detectChanges();
    const threeWordsOpt = Array.from(
      document.querySelectorAll<HTMLButtonElement>('#wordChainCountSelect button'),
    ).find((option) => option.textContent?.trim() === '3')!;
    threeWordsOpt.click();
    fixture.detectChanges();
    (document.querySelector('#launchEngagementBtn') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(launchedWordChains).toHaveLength(1);
    const mediumArWords = (
      launchedWordChains[0] as { items: { id: string; difficulty?: string }[] }
    ).items;
    expect(mediumArWords).toHaveLength(3);
    expect(
      mediumArWords.every(
        (item) => item.id.startsWith('wc-cafe-ar-') && item.difficulty === 'medium',
      ),
    ).toBe(true);

    TestBed.inject(MatDialog).closeAll();
  });
});
