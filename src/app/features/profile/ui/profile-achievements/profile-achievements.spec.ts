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

  it('stays compact when empty, shows earned badges live, and expands all milestones with filters', () => {
    const achievements = TestBed.inject(EngagementAchievementsService);
    const fixture = TestBed.createComponent(ProfileAchievements);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('#engagementBadgesHeading')?.textContent?.trim()).toBe('Badges');
    expect(root.querySelector('#profileEarnedBadgesCount')?.textContent?.trim()).toBe('0 of 10');
    expect(root.querySelector('#statWordsSolved')?.textContent?.trim()).toBe('0');
    expect(root.querySelector('#profileBadgesEmpty')).toBeTruthy();
    expect(root.querySelectorAll('.pach-row').length).toBe(0);

    achievements.recordWordSolve({
      activityId: 'wc-1',
      rank: 1,
      points: 100,
      elapsedSec: 3.2,
    });
    achievements.recordPollVote('poll-1');
    achievements.recordStoryLine();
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

    (root.querySelector('#badgeFilter-word_clues') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(root.querySelectorAll('.pach-row').length).toBe(4);

    (root.querySelector('#badgeFilter-consistency') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(root.querySelectorAll('.pach-row').length).toBe(6);

    (root.querySelector('#badgeFilter-all') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(root.querySelectorAll('.pach-row').length).toBe(10);

    const renderedCopy = root.textContent ?? '';
    expect(/\p{Extended_Pictographic}/u.test(renderedCopy)).toBe(false);

    toggleBtn.click();
    fixture.detectChanges();
    expect(root.querySelectorAll('.pach-row').length).toBe(2);
  });
});
