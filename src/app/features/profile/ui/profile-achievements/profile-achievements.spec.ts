import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNoopAuthForTests } from '../../../../core/auth/auth.providers';
import { IdentityStore } from '../../../../core/auth/identity';
import type {
  EngagementProgressBadge,
  EngagementProgressResponse,
} from '../../../../shared/models/engagement-gamification.model';
import { EngagementAchievementsService } from '../../../../shared/services/engagement-achievements.service';
import { ProfileAchievements } from './profile-achievements';

// Sample API catalog, not a client-side source of achievement behavior.
const BADGE_FIXTURES = [
  ['first_word_solve', 'First word', 'word_clues', 1],
  ['speed_solver', 'Speed solver', 'word_clues', 1],
  ['word_streak', 'Word streak', 'word_clues', 3],
  ['word_regular', 'Word regular', 'word_clues', 10],
  ['first_day', 'First day', 'consistency', 1],
  ['three_days', 'Three days', 'consistency', 3],
  ['seven_days', 'Seven days', 'consistency', 7],
  ['ten_days', 'Ten days', 'consistency', 10],
  ['fourteen_days', 'Fourteen days', 'consistency', 14],
  ['thirty_days', 'Thirty days', 'consistency', 30],
] as const;

function buildBadges(unlockedIds: readonly string[]): readonly EngagementProgressBadge[] {
  const unlocked = new Set(unlockedIds);
  return BADGE_FIXTURES.map(([id, title, category, target]) => {
    const isUnlocked = unlocked.has(id);
    return {
      id,
      title,
      category,
      target,
      categoryLabel: category === 'word_clues' ? 'Word clues' : 'Consistency',
      icon: 'military_tech',
      description: id === 'first_word_solve' ? 'Solve 1 word clue.' : title,
      unlocked: isUnlocked,
      current: isUnlocked ? target : 0,
      progressPercent: isUnlocked ? 100 : 0,
      progressLabel: isUnlocked ? 'Earned' : '0/' + target,
    };
  });
}

function buildProgressResponse(options: {
  unlockedIds?: readonly string[];
  wordSolvesCount?: number;
  wordBestStreak?: number;
  quizCorrectCount?: number;
  activitiesParticipatedCount?: number;
  activeDaysCount?: number;
}): EngagementProgressResponse {
  const badges = buildBadges(options.unlockedIds ?? []);
  const unlockedCount = badges.filter((b) => b.unlocked).length;
  const wordSolvesCount = options.wordSolvesCount ?? 0;
  const wordBestStreak = options.wordBestStreak ?? 0;
  const quizCorrectCount = options.quizCorrectCount ?? 0;
  const activitiesParticipatedCount = options.activitiesParticipatedCount ?? wordSolvesCount;
  const activeDaysCount = options.activeDaysCount ?? 0;

  return {
    totalPoints: wordSolvesCount * 100,
    wordSolvesCount,
    wordFirstSolvesCount: wordSolvesCount,
    wordCurrentStreak: wordBestStreak,
    wordBestStreak,
    wordPointsTotal: wordSolvesCount * 100,
    wordFastestSolveSec: wordSolvesCount > 0 ? 3.2 : null,
    quizCorrectCount,
    quizCurrentStreak: 0,
    quizBestStreak: 0,
    truthsSpottedCount: 0,
    truthsBluffWinsCount: 0,
    hotSeatTurnsCount: 0,
    activitiesParticipatedCount,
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
      quizCorrectCount,
      quizBestStreak: 0,
      truthsSpottedCount: 0,
      hotSeatTurnsCount: 0,
      activeDaysCount,
      currentDayStreak: activeDaysCount,
      totalActionsCount: activitiesParticipatedCount,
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
        provideRouter([]),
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

  it('shows an honest all-time practice summary from server counters', () => {
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(ProfileAchievements);
    fixture.componentRef.setInput('gallery', true);
    fixture.detectChanges();

    http.expectOne('/api/v1/engagement-gamification/me').flush(
      buildProgressResponse({
        wordSolvesCount: 6,
        quizCorrectCount: 4,
        activitiesParticipatedCount: 9,
        activeDaysCount: 3,
      }),
    );
    fixture.detectChanges();

    const overview = fixture.nativeElement.querySelector('.pach-practice-overview') as HTMLElement;
    expect(overview.textContent).toContain('All time');
    expect(overview.textContent).toContain('Words solved');
    expect(overview.textContent).toContain('6');
    expect(overview.textContent).toContain('Correct quiz answers');
    expect(overview.textContent).toContain('4');
    expect(overview.textContent).toContain('Activities joined');
    expect(overview.textContent).toContain('9');
    expect(overview.textContent).toContain('Active days');
    expect(overview.textContent).toContain('3');
  });

  it('does not show an empty progress panel before the user has participated', () => {
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(ProfileAchievements);
    fixture.componentRef.setInput('gallery', true);
    fixture.detectChanges();
    http.expectOne('/api/v1/engagement-gamification/me').flush(buildProgressResponse({}));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.pach-practice-overview')).toBeNull();
  });

  it('keeps the profile preview focused and limits it to three server-backed badges', () => {
    const achievements = TestBed.inject(EngagementAchievementsService);
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(ProfileAchievements);
    fixture.detectChanges();

    http.expectOne('/api/v1/engagement-gamification/me').flush(buildProgressResponse({}));
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('#engagementBadgesHeading')?.textContent?.trim()).toBe(
      'Achievements',
    );
    expect(root.querySelector('#profileEarnedBadgesCount')).toBeNull();
    expect(root.querySelectorAll('.pach-item')).toHaveLength(0);
    expect(root.querySelector('#viewAllAchievementsBtn')?.textContent).toContain('View all');
    expect(root.querySelector('#profileBadgesEmpty')?.textContent).toContain(
      'Your achievements will appear here',
    );
    expect(root.querySelector('#statWordsSolved')).toBeNull();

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

    expect(root.querySelector('#profileEarnedBadgesCount')).toBeNull();
    expect(root.querySelector('#profileBadgesEmpty')).toBeNull();
    expect(root.querySelectorAll('.pach-item')).toHaveLength(2);

    const featuredIds = Array.from(root.querySelectorAll<HTMLElement>('.pach-item')).map((item) =>
      item.getAttribute('data-badge-id'),
    );
    expect(featuredIds.slice(0, 2)).toEqual(['first_word_solve', 'speed_solver']);
    expect(
      root.querySelector('[data-badge-id="first_word_solve"]')?.classList.contains('is-earned'),
    ).toBe(true);
  });

  it('shows the server badge gallery and filters the existing earned and category groups', () => {
    const fixture = TestBed.createComponent(ProfileAchievements);
    fixture.componentRef.setInput('gallery', true);
    fixture.detectChanges();

    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/engagement-gamification/me').flush(
      buildProgressResponse({
        unlockedIds: ['first_word_solve', 'speed_solver'],
        wordSolvesCount: 1,
        wordBestStreak: 1,
        activeDaysCount: 1,
      }),
    );
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('#viewAllAchievementsBtn')).toBeNull();
    expect(root.querySelectorAll('.pach-item')).toHaveLength(10);
    expect(root.querySelectorAll('.pach-item.is-earned')).toHaveLength(2);
    expect(root.querySelector('.pach-summary')?.textContent).toContain(
      "You've unlocked 2 of 10 achievements",
    );
    expect(root.querySelector('.pach-progress-ring')?.getAttribute('aria-label')).toBe(
      '2 of 10 achievements earned',
    );

    const firstBadge = root.querySelector<HTMLButtonElement>(
      '[data-badge-id="first_word_solve"] .pach-item-button',
    );
    expect(firstBadge?.getAttribute('aria-expanded')).toBe('false');
    firstBadge?.click();
    fixture.detectChanges();
    expect(firstBadge?.getAttribute('aria-expanded')).toBe('true');
    expect(root.querySelector('#selectedAchievementDetails')?.textContent).toContain(
      'Solve 1 word clue.',
    );
    expect(firstBadge?.querySelector('.pach-selected-cue')?.textContent).toContain('Selected');
    // Progressbars are siblings of the tile button, never nested inside it.
    expect(root.querySelector('.pach-item-button [role="progressbar"]')).toBeNull();
    expect(root.querySelector('.pach-tile > [role="progressbar"]')).toBeTruthy();

    root.querySelector<HTMLButtonElement>('#achievementFilter-word_clues button')!.click();
    fixture.detectChanges();
    expect(root.querySelectorAll('.pach-item')).toHaveLength(4);

    root.querySelector<HTMLButtonElement>('#achievementFilter-consistency button')!.click();
    fixture.detectChanges();
    expect(root.querySelectorAll('.pach-item')).toHaveLength(6);

    root.querySelector<HTMLButtonElement>('#achievementFilter-earned button')!.click();
    fixture.detectChanges();
    expect(root.querySelectorAll('.pach-item')).toHaveLength(2);

    const renderedCopy = root.textContent ?? '';
    expect(/\p{Extended_Pictographic}/u.test(renderedCopy)).toBe(false);
  });
});
