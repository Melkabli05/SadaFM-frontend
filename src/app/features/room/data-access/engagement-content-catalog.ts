import { inject, Service } from '@angular/core';
import { catchError, map, of, startWith, type Observable } from 'rxjs';
import type {
  EngagementSuggestion,
  EngagementSuggestionMode,
  EngagementSuggestionsResponse,
} from '../models/engagement-suggestion.model';
import {
  filterSuggestionsByCategoryAndQuery,
  normalizeSuggestionQueryContext,
  type SuggestionQueryContext,
} from '../utils/engagement-categories';
import { ENGAGEMENT_SUGGESTION_RESULT_LIMIT } from '../utils/engagement-limits';
import { getEditorialEngagementSuggestions } from './engagement-editorial-content';
import { EngagementSuggestionsApi } from './engagement-suggestions-api';
import { EngagementTopicSearchApi } from './engagement-topic-search-api';

export interface EngagementContentFetchOptions extends Partial<SuggestionQueryContext> {
  readonly refresh?: boolean;
  readonly mode?: EngagementSuggestionMode;
  readonly roomTitle?: string;
  readonly roomTopic?: string;
  readonly practiseLang?: string;
}

@Service()
export class EngagementContentCatalog {
  private readonly suggestionsApi = inject(EngagementSuggestionsApi);
  private readonly topicSearchApi = inject(EngagementTopicSearchApi);

  get(
    language: string,
    options?: EngagementContentFetchOptions,
  ): Observable<EngagementSuggestionsResponse> {
    const context = normalizeSuggestionQueryContext(options);
    const editorialSuggestions = getEditorialEngagementSuggestions({
      roomTitle: options?.roomTitle,
      roomTopic: options?.roomTopic,
      practiseLang: options?.practiseLang,
      categoryId: context.categoryId,
      mode: options?.mode,
    });
    const curated = filterSuggestionsByCategoryAndQuery(
      editorialSuggestions,
      context.categoryId,
      context.query,
    );

    if (options?.mode !== 'QUIZ_ROUND') {
      if (!context.query) return of({ suggestions: curated });

      return this.topicSearchApi.search(language, options).pipe(
        startWith(curated),
        map((suggestions) =>
          uniqueSuggestions([
            ...curated,
            ...filterSuggestionsByCategoryAndQuery(suggestions, context.categoryId, context.query),
          ]),
        ),
        map((suggestions) => ({ suggestions })),
        catchError(() => of({ suggestions: curated })),
      );
    }

    return this.suggestionsApi.get(language, options).pipe(
      startWith({ suggestions: curated.slice(0, ENGAGEMENT_SUGGESTION_RESULT_LIMIT) }),
      map((response) => ({
        suggestions: uniqueSuggestions([
          ...curated,
          ...filterSuggestionsByCategoryAndQuery(
            response.suggestions.filter((suggestion) => suggestion.mode === 'QUIZ_ROUND'),
            context.categoryId,
            context.query,
          ),
        ]).slice(0, ENGAGEMENT_SUGGESTION_RESULT_LIMIT),
      })),
      catchError(() => of({ suggestions: curated.slice(0, ENGAGEMENT_SUGGESTION_RESULT_LIMIT) })),
    );
  }
}

function uniqueSuggestions(
  suggestions: readonly EngagementSuggestion[],
): readonly EngagementSuggestion[] {
  const seen = new Set<string>();
  return suggestions.filter((suggestion) => {
    const key = `${suggestion.mode}:${suggestion.text.trim().toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
