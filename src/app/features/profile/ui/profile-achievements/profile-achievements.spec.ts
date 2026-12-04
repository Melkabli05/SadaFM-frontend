import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAuthForTests } from '../../../../core/auth/auth.providers';
import { IdentityStore } from '../../../../core/auth/identity';
import { EngagementAchievementsService } from '../../../../shared/services/engagement-achievements.service';
import { ProfileAchievements } from './profile-achievements';

describe('ProfileAchievements', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [ProfileAchievements],
      providers: [provideZonelessChangeDetection(), provideNoopAuthForTests()],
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
    window.localStorage.clear();
  });

  it('renders badge summary, updates stats & unlocked badges live, filters categories, and contains zero emojis', () => {
    const achievements = TestBed.inject(EngagementAchievementsService);
    const fixture = TestBed.createComponent(ProfileAchievements);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('#profileEarnedBadgesCount')?.textContent?.trim()).toBe('0 of 8 earned');
    expect(root.querySelector('#statWordsSolved')?.textContent?.trim()).toBe('0');
    expect(root.querySelectorAll('.pach-badge-card').length).toBe(8);

    achievements.recordWordSolve({
      activityId: 'wc-1',
      rank: 1,
      points: 100,
      elapsedSec: 3.2,
    });
    achievements.recordPollVote('poll-1');
    achievements.recordStoryLine();
    fixture.detectChanges();

    expect(root.querySelector('#profileEarnedBadgesCount')?.textContent?.trim()).toBe('2 of 8 earned');
    expect(root.querySelector('#statWordsSolved')?.textContent?.trim()).toBe('1');
    expect(root.querySelector('#statBestWordStreak')?.textContent?.trim()).toBe('1');
    expect(root.querySelector('#statActiveDays')?.textContent?.trim()).toBe('1');
    expect(root.querySelector('#statRoomActions')?.textContent?.trim()).toBe('3');

    const firstWordCard = root.querySelector('[data-badge-id="first_word_solve"]') as HTMLElement;
    const speedCard = root.querySelector('[data-badge-id="speed_solver"]') as HTMLElement;
    expect(firstWordCard.classList.contains('is-unlocked')).toBe(true);
    expect(speedCard.classList.contains('is-unlocked')).toBe(true);

    (root.querySelector('#badgeFilter-word_clues') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(root.querySelectorAll('.pach-badge-card').length).toBe(4);

    (root.querySelector('#badgeFilter-consistency') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(root.querySelectorAll('.pach-badge-card').length).toBe(4);

    (root.querySelector('#badgeFilter-all') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(root.querySelectorAll('.pach-badge-card').length).toBe(8);

    const renderedCopy = Array.from(
      root.querySelectorAll('.pach-head, .pach-stats-strip, .pach-filter-row, .pach-badge-copy'),
    )
      .map((el) => el.textContent ?? '')
      .join(' ');
    expect(/\p{Extended_Pictographic}/u.test(renderedCopy)).toBe(false);
  });
});
