import type { BackendReaction } from '../../../shared/models/voice-room.model';

export const STORY_CHAIN_TARGET_LINES = 5;

export interface ChoiceRoundStats {
  readonly totalVotes: number;
  readonly correctCount: number;
  readonly wrongCount: number;
  readonly accuracyPercent: number;
}

export interface QuizRoundOutcome {
  readonly answerIndex: number;
  readonly answerText: string;
  readonly stats: ChoiceRoundStats;
  readonly myGuess: number | null;
  readonly isCorrect: boolean | null;
  readonly elapsedSec: number | null;
  readonly basePoints: number;
  readonly streakBonus: number;
  readonly points: number;
}

export interface TwoTruthsOutcome {
  readonly role: 'author' | 'guesser';
  readonly oddIndex: number;
  readonly oddStatement: string;
  readonly totalVotes: number;
  readonly spottedCount: number;
  readonly fooledCount: number;
  readonly accuracyPercent: number;
  readonly bluffWin: boolean;
  readonly isCorrect: boolean | null;
  readonly elapsedSec: number | null;
  readonly points: number;
}

export interface HotSeatPropOption {
  readonly reaction: BackendReaction;
  readonly label: string;
  readonly icon: string;
}

export const HOT_SEAT_QUICK_PROPS: readonly HotSeatPropOption[] = [
  { reaction: 'CLAP', label: 'Applause', icon: 'front_hand' },
  { reaction: 'FIRE', label: 'Sharp point', icon: 'local_fire_department' },
  { reaction: 'THANKS', label: 'Thanks', icon: 'volunteer_activism' },
];

export interface PersonalGameHudState {
  readonly quizPoints: number;
  readonly quizStreak: number;
  readonly quizBestStreak: number;
  readonly quizAnsweredCount: number;
  readonly quizCorrectCount: number;
  readonly truthsPoints: number;
  readonly truthsStreak: number;
  readonly truthsSpottedCount: number;
  readonly truthsBluffWinsCount: number;
  readonly scoredActivityIds: ReadonlySet<string>;
}

export function formatQuizChainSummaryMessage(params: {
  readonly totalRounds: number;
  readonly categoryLabel?: string | null;
}): string {
  const rounds = Math.max(2, Math.round(params.totalRounds));
  const category = params.categoryLabel?.trim();
  if (rounds === 5) {
    if (
      category &&
      category.toLowerCase() !== 'all topics' &&
      category.toLowerCase() !== 'mixed topics'
    ) {
      return `Sprint complete: 5 questions (${category})`;
    }
    return 'Sprint complete: 5 questions';
  }
  if (
    category &&
    category.toLowerCase() !== 'all topics' &&
    category.toLowerCase() !== 'mixed topics'
  ) {
    return `Quiz chain complete: ${rounds} rounds (${category})`;
  }
  return `Quiz chain complete: ${rounds} rounds wrapped`;
}
