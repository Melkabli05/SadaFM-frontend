import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAuthForTests } from '../../../../core/auth/auth.providers';
import { IdentityStore } from '../../../../core/auth/identity';
import type {
  EngagementProgressBadge,
  EngagementProgressResponse,
} from '../../../../shared/models/engagement-gamification.model';
import { EngagementAchievementsService } from '../../../../shared/services/engagement-achievements.service';
import { ProfileAchievements } from './profile-achievements';

function buildBadges(unlockedIds: readonly string[]): readonly EngagementProgressBadge[] {
  const unlocked = new Set(unlockedIds);
  const defs: readonly {
    id: string;
    title: string;
    description: string;
    category: 'word_clues' | 'consistency';
  }[] = [
    {
      id: 'first_word_solve',
      title: 'First Word',
      description: 'Solve your first word clue in a room',
      category: 'word_clues',
    },
    {
      id: 'speed_solver',
      title: 'Quick Mind',
      description: 'Solve a word clue in under 5 seconds',
      category: 'word_clues',
    },
    {
      id: 'word_streak_3',
      title: 'On a Roll',
      description: 'Reach a 3-word solve streak',
      category: 'word_clues',
    },
    {
      id: 'word_master',
      title: 'Word Collector',
      description: 'Solve 10 word clues across rooms',
      category: 'word_clues',
    },
    {
      id: 'first_poll_vote',
      title: 'Voice Heard',
      description: 'Vote in your first room poll',
      category: 'consistency',
    },
    {
      id: 'story_builder',
      title: 'Storyteller',
      description: 'Contribute a line to a room story',
      category: 'consistency',
    },
    {
      id: 'quiz_starter',
      title: 'Quiz Challenger',
      description: 'Answer a quiz question correctly',
      category: 'consistency',
    },
    {
      id: 'truth_spotter',
      title: 'Lie Detector',
      description: 'Spot a fib in Two Truths',
      category: 'consistency',
    },
    {
      id: 'hot_seat_guest',
      title: 'Hot Seat',
      description: 'Take a turn in the Hot Seat',
      category: 'consistency',
    },
    {
      id: 'three_day_streak',
      title: 'Regular',
      description: 'Practice in rooms on 3 separate days',
      category: 'consistency',
    },
  ];

  return defs.map((def) => {
    const isUnlocked = unlocked.has(def.id);
    return {
      id: def.id,
      title: def.title,
      description: def.description,
      category: def.category,
      categoryLabel: def.category === 'word_clues' ? 'Words' : 'Room',
      icon: 'stars',
      unlocked: isUnlocked,
      current: isUnlocked ? 1 : 0,
      target: 1,
      progressPercent: isUnlocked ? 100 : 0,
      progressLabel: isUnlocked ? '1/1' : '0/1',
    };
  });
}

function buildProgressResponse(options: {
  unlockedIds?: readonly string[];
  wordSolvesCount?: number;
  wordBestStreak?: number;
  activeDaysCount?: number;
}): EngagementProgressResponse {
  const badges = buildBadges(options.unlockedIds ?? []);
  const unlockedCount = badges.filter((b) => b.unlocked).length;
  const wordSolvesCount = options.wordSolvesCount ?? 0;
  const wordBestStreak = options.wordBestStreak ?? 0;
  const activeDaysCount = options.activeDaysCount ?? 0;

  return {
    totalPoints: wordSolvesCount * 100,
    wordSolvesCount,
    wordFirstSolvesCount: wordSolvesCount,
    wordCurrentStreak: wordBestStreak,
    wordBestStreak,
    wordPointsTotal: wordSolvesCount * 100,
    wordFastestSolveSec: wordSolvesCount > 0 ? 3.2 : null,
    quizCorrectCount: 0,
    quizCurrentStreak: 0,
    quizBestStreak: 0,
    truthsSpottedCount: 0,
    truthsBluffWinsCount: 0,
    hotSeatTurnsCount: 0,
    activitiesParticipatedCount: wordSolvesCount,
    pollsVotedCount: 0,
    storyLinesCount: 0,
    activeDaysCount,
    currentDayStreak: activeDaysCount,
    longestDayStreak: activeDaysCount,
    updatedAt: 1_700_000_000_000,
    badges,
    summary: {
      unlockedCount,
      totalCount: badges.length,
      wordSolvesCount,
      wordBestStreak,
      wordCurrentStreak: wordBestStreak,
      wordPointsTotal: wordSolvesCount * 100,
      quizCorrectCount: 0,
      quizBestStreak: 0,
      truthsSpottedCount: 0,
      hotSeatTurnsCount: 0,
      activeDaysCount,
      currentDayStreak: activeDaysCount,
      totalActionsCount: wordSolvesCount,
    },
  };
}

describe('ProfileAchievements', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [ProfileAchievements],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAuthForTests(),
      ],
    }).compileComponents();

    TestBed.inject(IdentityStore).setProfile({
      id: 'user-ach-1',
      displayName: 'Tariq',
      username: 'tariq',
      avatarUrl: null,
      nativeLanguage: 'ar',
      nativeLanguages: ['ar'],
      learningLanguages: [],
      countryCode: 'MA',
      bio: null,
      createdAt: '2026-01-01T00:00:00Z',
    });
  });

  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
    window.localStorage.clear();
  });

  it('stays compact when empty, shows earned badges live, and expands all milestones with filters', () => {
    const achievements = TestBed.inject(EngagementAchievementsService);
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(ProfileAchievements);
    fixture.detectChanges();

    http.expectOne('/api/v1/engagement-gamification/me').flush(buildProgressResponse({}));
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('#engagementBadgesHeading')?.textContent?.trim()).toBe('Badges');
    expect(root.querySelector('#profileEarnedBadgesCount')?.textContent?.trim()).toBe('0 of 10');
    expect(root.querySelector('#statWordsSolved')?.textContent?.trim()).toBe('0');
    expect(root.querySelector('#profileBadgesEmpty')).toBeTruthy();
    expect(root.querySelectorAll('.pach-row').length).toBe(0);

    achievements.refresh();
    TestBed.tick();
    http.expectOne('/api/v1/engagement-gamification/me').flush(
      buildProgressResponse({
        unlockedIds: ['first_word_solve', 'speed_solver'],
        wordSolvesCount: 1,
        wordBestStreak: 1,
        activeDaysCount: 1,
      }),
    );
    fixture.detectChanges();

    expect(root.querySelector('#profileEarnedBadgesCount')?.textContent?.trim()).toBe('2 of 10');
    expect(root.querySelector('#statWordsSolved')?.textContent?.trim()).toBe('1');
    expect(root.querySelector('#statBestWordStreak')?.textContent?.trim()).toBe('1');
    expect(root.querySelector('#statActiveDays')?.textContent?.trim()).toBe('1');
    expect(root.querySelector('#profileBadgesEmpty')).toBeNull();
    expect(root.querySelectorAll('.pach-row').length).toBe(2);

    const firstWordRow = root.querySelector('[data-badge-id="first_word_solve"]') as HTMLElement;
    const speedRow = root.querySelector('[data-badge-id="speed_solver"]') as HTMLElement;
    expect(firstWordRow.classList.contains('is-unlocked')).toBe(true);
    expect(speedRow.classList.contains('is-unlocked')).toBe(true);

    const toggleBtn = root.querySelector('#toggleAllBadgesBtn') as HTMLButtonElement;
    expect(toggleBtn.textContent?.trim()).toBe('Show all');
    toggleBtn.click();
    fixture.detectChanges();
    expect(toggleBtn.textContent?.trim()).toBe('Show less');
    expect(root.querySelectorAll('.pach-row').length).toBe(10);

    (root.querySelector('#badgeFilter-word_clues button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(root.querySelectorAll('.pach-row').length).toBe(4);
    expect(root.querySelector('#badgeFilter-word_clues button')?.getAttribute('aria-checked')).toBe(
      'true',
    );

    (root.querySelector('#badgeFilter-consistency button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(root.querySelectorAll('.pach-row').length).toBe(6);

    (root.querySelector('#badgeFilter-all button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(root.querySelectorAll('.pach-row').length).toBe(10);

    const renderedCopy = root.textContent ?? '';
    expect(/\p{Extended_Pictographic}/u.test(renderedCopy)).toBe(false);

    toggleBtn.click();
    fixture.detectChanges();
    expect(root.querySelectorAll('.pach-row').length).toBe(2);
  });
});
