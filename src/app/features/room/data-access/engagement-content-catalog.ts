import { inject, Service } from '@angular/core';
import { forkJoin, from, map, of, type Observable } from 'rxjs';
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
import { EngagementSuggestionsApi } from './engagement-suggestions-api';

export interface EngagementContentFetchOptions extends Partial<SuggestionQueryContext> {
  readonly refresh?: boolean;
  readonly mode?: EngagementSuggestionMode;
  readonly language?: string;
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
    const remoteSuggestions =
      options?.mode === 'TWO_TRUTHS'
        ? of({ suggestions: [] as const })
        : this.suggestionsApi.get(language, options);
    const localTruthSuggestions =
      options?.mode && options.mode !== 'TWO_TRUTHS'
        ? of([])
        : from(engagementSuggestionsForLanguage(language, 'TWO_TRUTHS', context.categoryId));

    return forkJoin({ remoteSuggestions, localTruthSuggestions }).pipe(
      map(({ remoteSuggestions: remote, localTruthSuggestions: local }) => {
        const suggestions = [...remote.suggestions, ...local].filter(
          (suggestion) => !options?.mode || suggestion.mode === options.mode,
        );
        return {
          suggestions: filterSuggestionsByCategoryAndQuery(
            suggestions,
            context.categoryId,
            context.query,
          ),
        };
      }),
    );
  }
}
