import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import type {
  EngagementPlayerStats,
  EngagementSnapshot,
} from '../../../../shared/models/voice-room.model';
import type { RoomListener, RoomSpeaker } from '../../models/live-room.model';
import { RoomLeaderboardDialog, type RoomLeaderboardDialogData } from './room-leaderboard-dialog';

function makePlayer(
  userId: string,
  overrides: Partial<EngagementPlayerStats> = {},
): EngagementPlayerStats {
  return {
    userId,
    points: 0,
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
    wordPoints: 0,
    wordSolvesCount: 0,
    wordStreak: 0,
    wordBestStreak: 0,
    wordFastestSolveSec: null,
    ...overrides,
  };
}

describe('RoomLeaderboardDialog', () => {
  const speakers: readonly RoomSpeaker[] = [
    {
      id: 'u-1',
      name: 'Nadia',
      initial: 'N',
      chipClass: 'c1',
      role: 'host',
      muted: false,
      speaking: false,
      isYou: true,
    },
    {
      id: 'u-2',
      name: 'Tariq',
      initial: 'T',
      chipClass: 'c2',
      role: 'speaker',
      muted: false,
      speaking: false,
    },
    {
      id: 'u-3',
      name: 'Maya',
      initial: 'M',
      chipClass: 'c3',
      role: 'speaker',
      muted: false,
      speaking: false,
    },
  ];

  const listeners: readonly RoomListener[] = Array.from({ length: 10 }, (_, idx) => ({
    id: `u-${idx + 4}`,
    name: `Player ${idx + 4}`,
    initial: 'P',
    chipClass: 'c4',
    stageRequest: { kind: 'none' as const },
  }));

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MatDialogModule, RoomLeaderboardDialog],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
  });

  it('keeps the result actions in the mobile sheet and opens the next game once it dismisses', async () => {
    TestBed.overrideProvider(MATERIAL_ANIMATIONS, { useValue: { animationsDisabled: true } });
    const chooseNext = vi.fn(() => {
      expect(document.querySelector('mat-bottom-sheet-container')).toBeNull();
    });
    TestBed.inject(MatBottomSheet).open(RoomLeaderboardDialog, {
      ariaLabel: 'Quiz standings',
      panelClass: 'sada-room-leaderboard-sheet',
      data: {
        snapshot: signal(null),
        currentUserId: signal('u-1'),
        speakers: signal(speakers),
        listeners: signal(listeners),
        presentation: 'QUIZ_RESULTS',
        canChooseNextGame: signal(true),
        onChooseNextGame: chooseNext,
      } satisfies RoomLeaderboardDialogData,
    });
    TestBed.tick();

    const sheet = document.querySelector('mat-bottom-sheet-container[aria-label="Quiz standings"]');
    expect(sheet?.closest('.sada-room-leaderboard-sheet')).toBeTruthy();
    expect(sheet?.querySelector('[role="tablist"]')).toBeTruthy();
    const next = sheet?.querySelector<HTMLButtonElement>('#leaderboardChooseNextGameBtn');
    expect(next).toBeTruthy();
    next?.click();
    next?.click();
    expect(chooseNext).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(chooseNext).toHaveBeenCalledTimes(1));
  });

  function openLeaderboard(overrides: Partial<RoomLeaderboardDialogData> = {}) {
    const snapshot = signal<EngagementSnapshot | null>({
      revision: 1,
      serverNow: Date.now(),
      microMicEnabled: false,
      gamification: {
        players: [
          makePlayer('u-1', {
            points: 220,
            quizPoints: 140,
            quizCorrectCount: 2,
            quizBestStreak: 2,
            storyPoints: 80,
            storyLinesCount: 2,
          }),
          makePlayer('u-2', {
            points: 220,
            quizPoints: 140,
            quizCorrectCount: 2,
            quizBestStreak: 2,
            wordPoints: 80,
            wordSolvesCount: 1,
            wordFastestSolveSec: 3,
          }),
          makePlayer('u-3', {
            points: 150,
            truthsPoints: 150,
            truthsSpottedCount: 2,
            truthsBluffWinsCount: 1,
          }),
        ],
      },
    });

    const speakerState = signal(speakers);
    const listenerState = signal(listeners);
    const data: RoomLeaderboardDialogData = {
      snapshot,
      currentUserId: signal('u-1'),
      speakers: speakerState,
      listeners: listenerState,
      presentation: 'LIVE',
      ...overrides,
    };

    const dialog = TestBed.inject(MatDialog);
    const ref = dialog.open(RoomLeaderboardDialog, { data });
    TestBed.tick();
    return { ref, snapshot, speakerState, listenerState };
  }

  it('summarizes the completed story without exposing story lines or room-wide totals', () => {
    openLeaderboard({
      presentation: 'GAME_RESULTS',
      completedActivity: {
        id: 'story-complete',
        type: 'FINISH_SENTENCE',
        authorId: 'u-1',
        startedAt: 0,
        status: 'COMPLETED',
        storySummary: {
          lineCount: 3,
          targetBeats: 5,
          progressPercent: 60,
          goalReached: false,
          contributorCount: 2,
          totalPoints: 60,
          contributors: [],
        },
      },
    });

    expect(document.querySelector('.leaderboard-status')?.textContent?.trim()).toBe(
      '3 lines · 2 contributors',
    );
  });

  it('labels quiz accuracy as the final question rather than the whole game', () => {
    openLeaderboard({
      presentation: 'QUIZ_RESULTS',
      completedActivity: {
        id: 'quiz-complete',
        type: 'QUIZ_ROUND',
        authorId: 'u-1',
        startedAt: 0,
        roundSummary: { totalVotes: 5, correctCount: 4, wrongCount: 1, accuracyPercent: 80 },
      },
    });

    expect(document.querySelector('.leaderboard-status')?.textContent?.trim()).toBe(
      'Final question: 4 of 5 correct',
    );
  });

  it('shows frozen final room totals without duplicating the player row', () => {
    const { snapshot } = openLeaderboard({ presentation: 'GAME_RESULTS' });

    expect(document.querySelector('#roomLeaderboardHeading')?.textContent).toContain(
      'Room standings',
    );

    const podiumCards = Array.from(document.querySelectorAll('.leaderboard-podium-player'));
    expect(podiumCards.length).toBe(3);
    expect(podiumCards[0]?.classList.contains('is-slot-left')).toBe(true);
    expect(podiumCards[1]?.classList.contains('is-slot-center')).toBe(true);
    expect(podiumCards[2]?.classList.contains('is-slot-right')).toBe(true);

    const podiumLabels = podiumCards.map((el) => el.getAttribute('aria-label') ?? '');
    expect(podiumLabels).toEqual([
      'Rank 1: Tariq, 220 points',
      'Rank 1: Nadia, 220 points',
      'Rank 3: Maya, 150 points',
    ]);

    expect(document.querySelector('.leaderboard-awards')?.textContent).toContain('Fastest solve');
    expect(
      document.querySelectorAll('.leaderboard-podium-player.is-you, .leaderboard-row.is-you')
        .length,
    ).toBe(1);

    snapshot.set({
      revision: 2,
      serverNow: Date.now(),
      microMicEnabled: false,
      gamification: {
        players: [
          makePlayer('u-1', { points: 320, quizPoints: 240, quizCorrectCount: 3 }),
          makePlayer('u-2', { points: 220, quizPoints: 140, quizCorrectCount: 2 }),
          makePlayer('u-3', { points: 150, truthsPoints: 150, truthsSpottedCount: 2 }),
        ],
      },
    });
    TestBed.tick();

    expect(
      document.querySelectorAll('.leaderboard-podium-player.is-you, .leaderboard-row.is-you')
        .length,
    ).toBe(1);
    const finalPodiumLabels = Array.from(
      document.querySelectorAll('.leaderboard-podium-player'),
    ).map((el) => el.getAttribute('aria-label') ?? '');
    expect(finalPodiumLabels).toEqual(podiumLabels);
  });

  it('keeps live room totals reactive while the dialog is open', () => {
    const { snapshot } = openLeaderboard({ presentation: 'LIVE' });
    expect(document.querySelector('.leaderboard-points')?.textContent).toContain('220 pts');

    snapshot.set({
      revision: 2,
      serverNow: Date.now(),
      microMicEnabled: false,
      gamification: {
        players: [makePlayer('u-2', { points: 320 }), makePlayer('u-1', { points: 220 })],
      },
    });
    TestBed.tick();

    expect(document.querySelector('.leaderboard-points')?.textContent).toContain('320 pts');
  });

  it('keeps final player names stable when room presence changes', () => {
    const { speakerState, listenerState } = openLeaderboard({ presentation: 'GAME_RESULTS' });

    speakerState.set([]);
    listenerState.set([]);
    TestBed.tick();

    const podiumText = Array.from(document.querySelectorAll('.leaderboard-podium-player'))
      .map((player) => player.textContent ?? '')
      .join(' ');
    expect(podiumText).toContain('Nadia');
    expect(podiumText).not.toContain('Player');
  });

  it('supports all 5 mode tabs with Arrow/Home/End keyboard navigation, mode subtitles, and outside-top-10 personal separator', () => {
    const twelvePlayers: EngagementPlayerStats[] = [
      makePlayer('u-2', { points: 240, quizPoints: 240, quizCorrectCount: 3, quizBestStreak: 3 }),
      makePlayer('u-3', {
        points: 230,
        wordPoints: 230,
        wordSolvesCount: 3,
        wordFastestSolveSec: 2,
      }),
      makePlayer('u-4', {
        points: 210,
        truthsPoints: 210,
        truthsSpottedCount: 2,
        truthsBluffWinsCount: 1,
      }),
      makePlayer('u-5', { points: 190, quizPoints: 190 }),
      makePlayer('u-6', { points: 180, quizPoints: 180 }),
      makePlayer('u-7', { points: 170, quizPoints: 170 }),
      makePlayer('u-8', { points: 160, quizPoints: 160 }),
      makePlayer('u-9', { points: 150, quizPoints: 150 }),
      makePlayer('u-10', { points: 140, quizPoints: 140 }),
      makePlayer('u-11', { points: 130, quizPoints: 130 }),
      makePlayer('u-12', { points: 120, quizPoints: 120 }),
      makePlayer('u-1', { points: 60, storyPoints: 60, storyLinesCount: 3 }),
    ];

    openLeaderboard({
      snapshot: signal({
        revision: 1,
        serverNow: Date.now(),
        microMicEnabled: false,
        gamification: { players: twelvePlayers },
      }),
    });

    expect(document.querySelector('.leaderboard-separator')?.textContent).toContain('Your place');

    const overallTab = document.querySelector('#leaderboardTab-overall') as HTMLButtonElement;
    expect(overallTab.getAttribute('aria-selected')).toBe('true');

    // ArrowRight moves to Quiz
    overallTab.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    TestBed.tick();
    const quizTab = document.querySelector('#leaderboardTab-quiz') as HTMLButtonElement;
    expect(quizTab.getAttribute('aria-selected')).toBe('true');
    expect(document.querySelector('#leaderboardTabPanel')?.textContent).toContain('3 streak');

    // End jumps to Story
    quizTab.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    TestBed.tick();
    const storyTab = document.querySelector('#leaderboardTab-story') as HTMLButtonElement;
    expect(storyTab.getAttribute('aria-selected')).toBe('true');
    expect(document.querySelector('#leaderboardTabPanel')?.textContent).toContain('3 lines');

    // ArrowLeft goes back to Truths
    storyTab.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    TestBed.tick();
    const truthsTab = document.querySelector('#leaderboardTab-truths') as HTMLButtonElement;
    expect(truthsTab.getAttribute('aria-selected')).toBe('true');
    expect(document.querySelector('#leaderboardTabPanel')?.textContent).toContain('1 bluff');

    // Home returns to Overall
    truthsTab.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    TestBed.tick();
    expect(document.querySelector('#leaderboardTab-overall')?.getAttribute('aria-selected')).toBe(
      'true',
    );
  });

  it('shows solo champion banner (no empty 3-column podium) and opens the game studio from the results action', async () => {
    let replayed = false;
    openLeaderboard({
      presentation: 'QUIZ_RESULTS',
      snapshot: signal({
        revision: 1,
        serverNow: Date.now(),
        microMicEnabled: false,
        gamification: {
          players: [
            makePlayer('u-1', {
              points: 179,
              quizPoints: 179,
              quizCorrectCount: 2,
              quizBestStreak: 2,
            }),
          ],
        },
      }),
      canChooseNextGame: signal(true),
      onChooseNextGame: () => {
        replayed = true;
      },
    });

    expect(document.querySelector('#roomLeaderboardHeading')?.textContent).toContain(
      'Quiz standings',
    );
    // Pre-selected Quiz tab when opened for QUIZ_RESULTS with colored SVG emblem
    expect(document.querySelector('#leaderboardTab-quiz')?.getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(
      document.querySelectorAll('app-room-leaderboard-dialog app-engagement-icon').length,
    ).toBeGreaterThanOrEqual(6);

    const podium = document.querySelector('.leaderboard-podium');
    expect(podium?.getAttribute('data-count')).toBe('1');
    expect(podium?.classList.contains('is-solo')).toBe(true);
    expect(document.querySelector('.leaderboard-podium-player.is-solo')?.textContent).toContain(
      'Quiz champion',
    );
    expect(document.querySelector('.leaderboard-podium-player.is-solo')?.textContent).toContain(
      '179',
    );

    // Switch to Word tab -> empty message
    (document.querySelector('#leaderboardTab-word') as HTMLButtonElement).click();
    TestBed.tick();
    expect(document.querySelector('.leaderboard-empty')?.textContent).toContain(
      'No word clues solved yet',
    );

    (document.querySelector('#leaderboardChooseNextGameBtn') as HTMLButtonElement).click();
    TestBed.tick();
    expect(replayed).toBe(true);
    await vi.waitFor(() => {
      TestBed.tick();
      expect(TestBed.inject(MatDialog).openDialogs.length).toBe(0);
      expect(document.querySelector('#roomLeaderboardHeading')).toBeNull();
    });
  });

  it('updates participant names and avatars live in final results and falls back when an avatar fails', () => {
    const snapshot = signal<EngagementSnapshot | null>({
      revision: 1,
      serverNow: Date.now(),
      microMicEnabled: false,
      gamification: {
        players: [makePlayer('u-1', { points: 93, quizPoints: 93, quizCorrectCount: 1 })],
      },
    });
    const { speakerState } = openLeaderboard({ presentation: 'QUIZ_RESULTS', snapshot });
    const champion = document.querySelector('[data-user-id="u-1"]') as HTMLElement;
    expect(champion.querySelector('.leaderboard-podium-name')?.textContent).toContain('Nadia');

    speakerState.set(
      speakers.map((speaker) =>
        speaker.id === 'u-1'
          ? {
              ...speaker,
              name: 'Jilali',
              initial: 'J',
              avatarUrl: 'https://cdn.example.com/jilali-v1.png',
            }
          : speaker,
      ),
    );
    TestBed.tick();
    expect(champion.querySelector('.leaderboard-podium-name')?.textContent).toContain('Jilali');
    expect(champion.querySelector('img')?.getAttribute('src')).toBe(
      'https://cdn.example.com/jilali-v1.png',
    );

    speakerState.set(
      speakers.map((speaker) =>
        speaker.id === 'u-1'
          ? {
              ...speaker,
              name: 'Jilali Updated',
              initial: 'J',
              avatarUrl: 'https://cdn.example.com/jilali-v2.png',
            }
          : speaker,
      ),
    );
    TestBed.tick();
    expect(champion.querySelector('.leaderboard-podium-name')?.textContent).toContain(
      'Jilali Updated',
    );
    const updatedAvatar = champion.querySelector('img') as HTMLImageElement;
    expect(updatedAvatar.getAttribute('src')).toBe('https://cdn.example.com/jilali-v2.png');

    updatedAvatar.dispatchEvent(new Event('error'));
    TestBed.tick();
    expect(champion.querySelector('img')).toBeNull();
    expect(champion.querySelector('.leaderboard-podium-avatar')?.textContent).toContain('J');
  });

  it('uses a symmetric 2-column duet layout when two players compete and shows live personal banner', () => {
    openLeaderboard({
      presentation: 'GAME_RESULTS',
      snapshot: signal({
        revision: 1,
        serverNow: Date.now(),
        microMicEnabled: false,
        gamification: {
          players: [
            makePlayer('u-1', { points: 180, quizPoints: 180, quizCorrectCount: 2 }),
            makePlayer('u-2', { points: 140, quizPoints: 140, quizCorrectCount: 1 }),
          ],
        },
      }),
    });

    const podium = document.querySelector('.leaderboard-podium');
    expect(podium?.getAttribute('data-count')).toBe('2');
    expect(podium?.classList.contains('is-duet')).toBe(true);
    expect(document.querySelectorAll('.leaderboard-podium-player').length).toBe(2);

    TestBed.inject(MatDialog).closeAll();
    TestBed.tick();

    openLeaderboard({ presentation: 'LIVE' });
    expect(document.querySelector('.leaderboard-your-banner')?.textContent).toContain(
      'Your standing',
    );
  });

  it('displays explicit tie formatting (=1 / Tied) across standing banner, podium, and rows', () => {
    openLeaderboard({
      presentation: 'GAME_RESULTS',
      snapshot: signal({
        revision: 1,
        serverNow: Date.now(),
        microMicEnabled: false,
        gamification: {
          players: [
            makePlayer('u-1', { points: 220, quizPoints: 220 }),
            makePlayer('u-2', { points: 220, quizPoints: 220 }),
            makePlayer('u-3', { points: 150, truthsPoints: 150 }),
            makePlayer('u-4', { points: 100, wordPoints: 100 }),
            makePlayer('u-5', { points: 100, wordPoints: 100 }),
          ],
        },
      }),
    });

    const banner = document.querySelector('.leaderboard-your-banner');
    expect(banner?.textContent).toContain('=1');
    expect(banner?.textContent).toContain('Tied');

    const podiumSteps = Array.from(document.querySelectorAll('.leaderboard-podium-step')).map(
      (el) => el.textContent ?? '',
    );
    expect(podiumSteps.filter((text) => text.includes('=1') && text.includes('Tied')).length).toBe(
      2,
    );

    const rowRanks = Array.from(
      document.querySelectorAll('.leaderboard-row .leaderboard-rank'),
    ).map((el) => el.textContent?.trim());
    expect(rowRanks).toEqual(['=4', '=4']);
    expect(document.querySelectorAll('.leaderboard-row .leaderboard-tie-tag').length).toBe(2);
  });

  it('shows players outside the top 10 in results', () => {
    const twelvePlayers: EngagementPlayerStats[] = [
      makePlayer('u-2', { points: 240 }),
      makePlayer('u-3', { points: 230 }),
      makePlayer('u-4', { points: 210 }),
      makePlayer('u-5', { points: 190 }),
      makePlayer('u-6', { points: 180 }),
      makePlayer('u-7', { points: 170 }),
      makePlayer('u-8', { points: 160 }),
      makePlayer('u-9', { points: 150 }),
      makePlayer('u-10', { points: 140 }),
      makePlayer('u-11', { points: 130 }),
      makePlayer('u-12', { points: 120 }),
      makePlayer('u-1', { points: 60 }),
    ];

    openLeaderboard({
      presentation: 'GAME_RESULTS',
      snapshot: signal({
        revision: 1,
        serverNow: Date.now(),
        microMicEnabled: false,
        gamification: { players: twelvePlayers },
      }),
    });

    const showAllBtn = document.querySelector('#leaderboardShowAllBtn') as HTMLButtonElement | null;
    expect(showAllBtn?.textContent).toContain('Show all 12 players');
    expect(document.querySelector('[data-user-id="u-12"]')).toBeNull();

    showAllBtn?.click();
    TestBed.tick();

    expect(document.querySelector('[data-user-id="u-12"]')).not.toBeNull();
    expect(document.querySelector('#leaderboardShowAllBtn')?.textContent).toContain('Show top 10');
  });

  it('reverses ArrowLeft/ArrowRight tab navigation when container direction is RTL', () => {
    openLeaderboard({ presentation: 'LIVE' });
    const tabsContainer = document.querySelector('.leaderboard-tabs') as HTMLElement;
    tabsContainer.setAttribute('dir', 'rtl');

    const overallTab = document.querySelector('#leaderboardTab-overall') as HTMLButtonElement;
    overallTab.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    TestBed.tick();
    expect(document.querySelector('#leaderboardTab-quiz')?.getAttribute('aria-selected')).toBe(
      'true',
    );

    const quizTab = document.querySelector('#leaderboardTab-quiz') as HTMLButtonElement;
    quizTab.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    TestBed.tick();
    expect(document.querySelector('#leaderboardTab-overall')?.getAttribute('aria-selected')).toBe(
      'true',
    );
  });
});
