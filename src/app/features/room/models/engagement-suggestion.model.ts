import type {
  EngagementContentProvider,
  EngagementContentSourceReference,
} from '../../../shared/models/voice-room.model';

export type EngagementSuggestionMode = 'HOT_SEAT' | 'FINISH_SENTENCE';

export interface EngagementSuggestion {
  readonly id: string;
  readonly mode: EngagementSuggestionMode;
  readonly text: string;
  readonly provider: EngagementContentProvider;
  readonly sourceUrl: string;
  readonly attribution: string;
  readonly reference?: string | null;
  readonly contributor?: string | null;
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
  };
}
