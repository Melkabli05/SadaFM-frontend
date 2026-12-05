import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import {
  catchError,
  finalize,
  map,
  of,
  shareReplay,
  switchMap,
  tap,
  timer,
  timeout,
  type Observable,
} from 'rxjs';
import type {
  EngagementSuggestion,
  EngagementSuggestionMode,
  EngagementSuggestionsResponse,
} from '../models/engagement-suggestion.model';
import {
  normalizeSuggestionQueryContext,
  suggestionCacheKey,
  type EngagementCategoryId,
  type SuggestionQueryContext,
} from '../utils/engagement-categories';
import { parseTriviaSuggestions } from './engagement-suggestion-parsers';

const CACHE_DURATION_MS = 5 * 60_000;
const TRIVIA_CATEGORY_IDS: Readonly<Partial<Record<EngagementCategoryId, number>>> = {
  science: 17,
  geography: 22,
  history: 23,
  tech: 18,
  film_tv: 11,
  music: 12,
  books_language: 10,
  sports: 21,
  animals: 27,
  food: 9,
};

interface SuggestionCacheEntry {
  readonly expiresAt: number;
  readonly response: EngagementSuggestionsResponse;
}

export interface EngagementSuggestionFetchOptions extends Partial<SuggestionQueryContext> {
  readonly refresh?: boolean;
  readonly mode?: EngagementSuggestionMode;
  readonly quizCount?: number;
}

@Service()
export class EngagementSuggestionsApi {
  private readonly http = inject(HttpClient);
  private readonly cache = new Map<string, SuggestionCacheEntry>();
  private readonly inFlight = new Map<string, Observable<EngagementSuggestionsResponse>>();

  get(
    language: string,
    options?: EngagementSuggestionFetchOptions,
  ): Observable<EngagementSuggestionsResponse> {
    const languageCode = language.trim().toLowerCase().split('-')[0] ?? '';
    if (languageCode !== 'en' || options?.mode !== 'QUIZ_ROUND') {
      return of({ suggestions: [] });
    }

    const context = normalizeSuggestionQueryContext(options);
    const quizCount = normalizeQuizCount(options?.quizCount);
    if (context.query || !supportsTriviaCategory(context.categoryId)) {
      return of({ suggestions: [] });
    }

    const cacheKey = `${suggestionCacheKey(languageCode, context)}|QUIZ_ROUND|${quizCount}`;
    if (!options?.refresh) {
      const cached = this.cache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) return of(cached.response);
    }

    const existing = this.inFlight.get(cacheKey);
    if (existing) return existing;

    const request = this.fetchTrivia(context.categoryId, quizCount).pipe(
      map((suggestions) => ({ suggestions })),
      tap((response) => {
        if (response.suggestions.length === 0) return;
        this.cache.set(cacheKey, {
          response,
          expiresAt: Date.now() + CACHE_DURATION_MS,
        });
      }),
      finalize(() => this.inFlight.delete(cacheKey)),
      shareReplay({ bufferSize: 1, refCount: false }),
    );

    this.inFlight.set(cacheKey, request);
    return request;
  }

  private fetchTrivia(
    categoryId: EngagementCategoryId,
    quizCount: number,
  ): Observable<readonly EngagementSuggestion[]> {
    let params = new HttpParams().set('type', 'multiple').set('encode', 'url3986');
    const category = TRIVIA_CATEGORY_IDS[categoryId];
    if (category !== undefined) params = params.set('category', String(category));

    const request = () =>
      this.http.get<unknown>('https://opentdb.com/api.php', {
        params: params.set('amount', String(quizCount)),
      });

    return request().pipe(
      switchMap((response) =>
        isTriviaRateLimited(response) ? timer(5_100).pipe(switchMap(request)) : of(response),
      ),
      map((response) => parseTriviaSuggestions(response, categoryId)),
      timeout({ first: 11_000 }),
      catchError(() => of([])),
    );
  }
}

function supportsTriviaCategory(categoryId: EngagementCategoryId): boolean {
  return categoryId === 'all' || TRIVIA_CATEGORY_IDS[categoryId] !== undefined;
}

function normalizeQuizCount(value: number | undefined): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.min(10, Math.round(value ?? 1)));
}

function isTriviaRateLimited(response: unknown): boolean {
  return (
    typeof response === 'object' &&
    response !== null &&
    'response_code' in response &&
    response.response_code === 5
  );
}
