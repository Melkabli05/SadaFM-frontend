export type EngagementBadgeCategory = 'word_clues' | 'consistency';

export interface EngagementProgressBadge {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly category: EngagementBadgeCategory;
  readonly categoryLabel: string;
  readonly icon: string;
  readonly unlocked: boolean;
  readonly current: number;
  readonly target: number;
  readonly progressPercent: number;
  readonly progressLabel: string;
}

export interface EngagementProgressSummary {
  readonly unlockedCount: number;
  readonly totalCount: number;
  readonly wordSolvesCount: number;
  readonly wordBestStreak: number;
  readonly wordCurrentStreak: number;
  readonly wordPointsTotal: number;
  readonly quizCorrectCount: number;
  readonly quizBestStreak: number;
  readonly truthsSpottedCount: number;
  readonly hotSeatTurnsCount: number;
  readonly activeDaysCount: number;
  readonly currentDayStreak: number;
  readonly totalActionsCount: number;
}

export interface EngagementProgressResponse {
  readonly totalPoints: number;
  readonly wordSolvesCount: number;
  readonly wordFirstSolvesCount: number;
  readonly wordCurrentStreak: number;
  readonly wordBestStreak: number;
  readonly wordPointsTotal: number;
  readonly wordFastestSolveSec: number | null;
  readonly quizCorrectCount: number;
  readonly quizCurrentStreak: number;
  readonly quizBestStreak: number;
  readonly truthsSpottedCount: number;
  readonly truthsBluffWinsCount: number;
  readonly hotSeatTurnsCount: number;
  readonly activitiesParticipatedCount: number;
  readonly pollsVotedCount: number;
  readonly storyLinesCount: number;
  readonly activeDaysCount: number;
  readonly currentDayStreak: number;
  readonly longestDayStreak: number;
  readonly updatedAt: number;
  readonly badges: readonly EngagementProgressBadge[];
  readonly summary: EngagementProgressSummary;
}
