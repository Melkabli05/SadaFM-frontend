import type {
  EngagementContentProvider,
  EngagementContentSourceReference,
} from '../../../shared/models/voice-room.model';

export type EngagementSuggestionMode =
  'HOT_SEAT' | 'FINISH_SENTENCE' | 'QUIZ_ROUND' | 'WORD_CHALLENGE';

export interface EngagementSuggestion {
  readonly id: string;
  readonly mode: EngagementSuggestionMode;
  readonly text: string;
  readonly provider: EngagementContentProvider;
  readonly sourceUrl: string;
  readonly attribution: string;
  readonly reference?: string | null;
  readonly contributor?: string | null;
  readonly license?: string | null;
  readonly language?: string | null;
  readonly options?: readonly string[];
  readonly answerIndex?: number;
  readonly answerText?: string;
}

export interface EngagementSuggestionsResponse {
  readonly suggestions: readonly EngagementSuggestion[];
}

export function sourceReferenceForSuggestion(
  suggestion: EngagementSuggestion,
): EngagementContentSourceReference {
  return {
    provider: suggestion.provider,
    ...(suggestion.reference ? { reference: suggestion.reference } : {}),
    ...(suggestion.contributor ? { contributor: suggestion.contributor } : {}),
    ...(suggestion.license ? { license: suggestion.license } : {}),
    ...(suggestion.language ? { language: suggestion.language } : {}),
  };
}
