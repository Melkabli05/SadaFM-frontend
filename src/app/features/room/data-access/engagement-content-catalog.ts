import { inject, Service } from '@angular/core';
import { map, type Observable } from 'rxjs';
import type {
  EngagementSuggestionMode,
  EngagementSuggestionsResponse,
} from '../models/engagement-suggestion.model';
import {
  filterSuggestionsByCategoryAndQuery,
  normalizeSuggestionQueryContext,
  type SuggestionQueryContext,
} from '../utils/engagement-categories';
import { EngagementSuggestionsApi } from './engagement-suggestions-api';

export interface EngagementContentFetchOptions extends Partial<SuggestionQueryContext> {
  readonly refresh?: boolean;
  readonly mode?: EngagementSuggestionMode;
  readonly quizCount?: number;
}

@Service()
export class EngagementContentCatalog {
  private readonly suggestionsApi = inject(EngagementSuggestionsApi);

  get(
    language: string,
    options?: EngagementContentFetchOptions,
  ): Observable<EngagementSuggestionsResponse> {
    const context = normalizeSuggestionQueryContext(options);
    const localQuery = options?.mode === 'QUIZ_ROUND' ? context.query : '';
    return this.suggestionsApi.get(language, options).pipe(
      map((response) => ({
        suggestions: filterSuggestionsByCategoryAndQuery(
          response.suggestions.filter(
            (suggestion) => !options?.mode || suggestion.mode === options.mode,
          ),
          context.categoryId,
          localQuery,
        ),
      })),
    );
  }
}
