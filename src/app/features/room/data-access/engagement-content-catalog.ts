import { Service } from '@angular/core';
import { from, map, type Observable } from 'rxjs';
import type {
  EngagementSuggestionMode,
  EngagementSuggestionsResponse,
} from '../models/engagement-suggestion.model';
import {
  filterSuggestionsByCategoryAndQuery,
  normalizeSuggestionQueryContext,
  type SuggestionQueryContext,
} from '../utils/engagement-categories';
import { engagementSuggestionsForLanguage } from '../utils/engagement-content-packs';

export interface EngagementContentFetchOptions extends Partial<SuggestionQueryContext> {
  readonly refresh?: boolean;
  readonly mode?: EngagementSuggestionMode;
  readonly language?: string;
}

@Service()
export class EngagementContentCatalog {
  get(
    language: string,
    options?: EngagementContentFetchOptions,
  ): Observable<EngagementSuggestionsResponse> {
    const context = normalizeSuggestionQueryContext(options);
    return from(engagementSuggestionsForLanguage(language, options?.mode, context.categoryId)).pipe(
      map((suggestions) => ({
        suggestions: filterSuggestionsByCategoryAndQuery(
          suggestions,
          context.categoryId,
          context.query,
        ),
      })),
    );
  }
}
