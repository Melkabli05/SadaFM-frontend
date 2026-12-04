import type { EngagementCategoryId } from '../utils/engagement-categories';

export type EngagementSuggestionMode =
  'HOT_SEAT' | 'TWO_TRUTHS' | 'FINISH_SENTENCE' | 'QUIZ_ROUND' | 'WORD_CHALLENGE';

export interface EngagementSuggestion {
  readonly id: string;
  readonly mode: EngagementSuggestionMode;
  readonly text: string;
  readonly categoryId?: EngagementCategoryId;
  readonly categoryLabel?: string;
  readonly options?: readonly string[];
  readonly answerIndex?: number;
  readonly answerText?: string;
  readonly statements?: readonly [string, string, string];
  readonly oddIndex?: 0 | 1 | 2;
  readonly oddExplanation?: string;
}

export interface EngagementSuggestionsResponse {
  readonly suggestions: readonly EngagementSuggestion[];
}
