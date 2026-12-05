import type { EngagementCategoryId } from '../utils/engagement-categories';

export type EngagementSuggestionMode =
  'HOT_SEAT' | 'FINISH_SENTENCE' | 'QUIZ_ROUND' | 'WORD_CHALLENGE';

export type QuizDifficulty = 'easy' | 'medium' | 'hard';

export interface EngagementSuggestion {
  readonly id: string;
  readonly mode: EngagementSuggestionMode;
  readonly text: string;
  readonly categoryId?: EngagementCategoryId;
  readonly categoryLabel?: string;
  readonly options?: readonly string[];
  readonly answerIndex?: number;
  readonly answerText?: string;
  readonly difficulty?: QuizDifficulty;
}

export interface EngagementSuggestionsResponse {
  readonly suggestions: readonly EngagementSuggestion[];
}
