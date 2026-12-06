import type { EngagementCategoryId } from '../utils/engagement-categories';

export type EngagementSuggestionMode =
  'HOT_SEAT' | 'FINISH_SENTENCE' | 'QUIZ_ROUND' | 'WORD_CHALLENGE';

export type EngagementDifficulty = 'easy' | 'medium' | 'hard';
export type DifficultyFilter = 'all' | EngagementDifficulty;
export type QuizDifficulty = EngagementDifficulty;

export interface EngagementSuggestion {
  readonly id: string;
  readonly mode: EngagementSuggestionMode;
  readonly text: string;
  readonly categoryId?: EngagementCategoryId;
  readonly categoryLabel?: string;
  readonly options?: readonly string[];
  readonly answerIndex?: number;
  readonly answerText?: string;
  readonly difficulty?: EngagementDifficulty;
}

export interface EngagementSuggestionsResponse {
  readonly suggestions: readonly EngagementSuggestion[];
}
