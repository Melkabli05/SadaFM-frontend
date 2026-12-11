import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { IdentityStore } from '../../core/auth/identity';
import { GoogleAnalyticsService } from '../../core/services/google-analytics';
import { EngagementGamificationApi } from '../data-access/engagement-gamification-api';
import { finalize } from 'rxjs';
import type {
  EngagementProgressBadge,
  EngagementProgressResponse,
  EngagementProgressSummary,
} from '../models/engagement-gamification.model';

const EMPTY_SUMMARY: EngagementProgressSummary = {
  unlockedCount: 0,
  totalCount: 0,
  wordSolvesCount: 0,
  wordBestStreak: 0,
  wordCurrentStreak: 0,
  wordPointsTotal: 0,
  quizCorrectCount: 0,
  quizBestStreak: 0,
  truthsSpottedCount: 0,
  hotSeatTurnsCount: 0,
  activeDaysCount: 0,
  currentDayStreak: 0,
  totalActionsCount: 0,
};

@Injectable({ providedIn: 'root' })
export class EngagementAchievementsService {
  private readonly api = inject(EngagementGamificationApi);
  private readonly analytics = inject(GoogleAnalyticsService);
  private readonly identity = inject(IdentityStore, { optional: true });
  private readonly userId = computed(() => this.identity?.me()?.id ?? null);
  private readonly refreshVersion = signal(0);
  private readonly progressState = signal<EngagementProgressResponse | null>(null);
  private readonly loadingState = signal(false);
  private readonly errorState = signal(false);

  readonly progress = this.progressState.asReadonly();
  readonly loading = this.loadingState.asReadonly();
  readonly hasError = this.errorState.asReadonly();
  readonly badges = computed<readonly EngagementProgressBadge[]>(() => this.progressState()?.badges ?? []);
  readonly summary = computed(() => this.progressState()?.summary ?? EMPTY_SUMMARY);
  readonly unlockedCount = computed(() => this.summary().unlockedCount);
  readonly totalCount = computed(() => this.summary().totalCount);

  constructor() {
    effect((onCleanup) => {
      const userId = this.userId();
      this.refreshVersion();
      if (!userId) {
        this.progressState.set(null);
        this.loadingState.set(false);
        this.errorState.set(false);
        return;
      }

      this.loadingState.set(true);
      this.errorState.set(false);
      const request = this.api.getMyProgress().pipe(finalize(() => this.loadingState.set(false))).subscribe({
        next: (progress) => {
          // Newly unlocked badges are the diff against the previous fetch.
          // The very first load only establishes the baseline: badges the
          // user earned before this code existed are not "newly" unlocked.
          const previous = this.progressState();
          if (previous !== null) {
            const previouslyUnlocked = new Set(
              previous.badges.filter((badge) => badge.unlocked).map((badge) => badge.id),
            );
            for (const badge of progress.badges) {
              if (badge.unlocked && !previouslyUnlocked.has(badge.id)) {
                this.analytics.sendEvent('unlock_achievement', { achievement_id: badge.id });
              }
            }
          }
          this.progressState.set(progress);
        },
        error: () => {
          this.errorState.set(true);
          this.progressState.set(null);
        },
      });
      onCleanup(() => request.unsubscribe());
    });
  }

  refresh(): void {
    this.refreshVersion.update((version) => version + 1);
  }
}
