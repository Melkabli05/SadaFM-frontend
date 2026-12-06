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
  type EngagementCategoryId,
  type SuggestionQueryContext,
} from '../utils/engagement-categories';
import {
  supportsTriviaCategory,
  TRIVIA_CATEGORY_IDS,
} from './engagement-trivia-categories';
import { ENGAGEMENT_SUGGESTION_RESULT_LIMIT } from '../utils/engagement-limits';
import { parseTriviaSuggestions } from './engagement-suggestion-parsers';

const CACHE_DURATION_MS = 5 * 60_000;
const TRIVIA_REQUEST_INTERVAL_MS = 5_100;
const RATE_LIMIT_RETRIES = 2;
const TRIVIA_FETCH_LIMIT = ENGAGEMENT_SUGGESTION_RESULT_LIMIT;
const TRIVIA_FETCH_AMOUNTS = [TRIVIA_FETCH_LIMIT, 25, 10, 5, 1] as const;

interface SuggestionCacheEntry {
  readonly expiresAt: number;
  readonly response: EngagementSuggestionsResponse;
}

export interface EngagementSuggestionFetchOptions extends Partial<SuggestionQueryContext> {
  readonly refresh?: boolean;
  readonly mode?: EngagementSuggestionMode;
}

@Service()
export class EngagementSuggestionsApi {
  private readonly http = inject(HttpClient);
  private readonly cache = new Map<string, SuggestionCacheEntry>();
  private readonly inFlight = new Map<string, Observable<EngagementSuggestionsResponse>>();
  private nextTriviaRequestAt = 0;

  get(
    language: string,
    options?: EngagementSuggestionFetchOptions,
  ): Observable<EngagementSuggestionsResponse> {
    const languageCode = language.trim().toLowerCase().split('-')[0] ?? '';
    if (languageCode !== 'en' || options?.mode !== 'QUIZ_ROUND') {
      return of({ suggestions: [] });
    }

    const context = normalizeSuggestionQueryContext(options);
    if (!supportsTriviaCategory(context.categoryId)) {
      return of({ suggestions: [] });
    }

    const cacheKey = `${languageCode}|${context.categoryId}|QUIZ_ROUND|${TRIVIA_FETCH_LIMIT}`;
    if (!options?.refresh) {
      const cached = this.cache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) return of(cached.response);
    }

    const existing = this.inFlight.get(cacheKey);
    if (existing) return existing;

    const request = this.fetchTrivia(context.categoryId).pipe(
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
  ): Observable<readonly EngagementSuggestion[]> {
    let params = new HttpParams().set('type', 'multiple').set('encode', 'url3986');
    const category = TRIVIA_CATEGORY_IDS[categoryId];
    if (category !== undefined) params = params.set('category', String(category));

    return this.requestTrivia(params, 0).pipe(
      map((response) => parseTriviaSuggestions(response, categoryId)),
      catchError(() => of([])),
    );
  }

  private requestTrivia(
    params: HttpParams,
    amountIndex: number,
    rateLimitRetries = RATE_LIMIT_RETRIES,
  ): Observable<unknown> {
    const amount = TRIVIA_FETCH_AMOUNTS[amountIndex] ?? TRIVIA_FETCH_LIMIT;
    const requestParams = params.set('amount', String(amount));
    const now = Date.now();
    const scheduledAt = Math.max(now, this.nextTriviaRequestAt);
    this.nextTriviaRequestAt = scheduledAt + TRIVIA_REQUEST_INTERVAL_MS;

    const delayMs = scheduledAt - now;

    return (delayMs > 0 ? timer(delayMs) : of(0)).pipe(
      switchMap(() =>
        this.http
          .get<unknown>('https://opentdb.com/api.php', { params: requestParams })
          .pipe(timeout({ first: 11_000 })),
      ),
      switchMap((response) => {
        if (isTriviaRateLimited(response) && rateLimitRetries > 0) {
          return this.requestTrivia(params, amountIndex, rateLimitRetries - 1);
        }
        if (isTriviaInsufficientResults(response) && amountIndex < TRIVIA_FETCH_AMOUNTS.length - 1) {
          return this.requestTrivia(params, amountIndex + 1);
        }
        return of(response);
      }),
    );
  }
}

function isTriviaRateLimited(response: unknown): boolean {
  return (
    typeof response === 'object' &&
    response !== null &&
    'response_code' in response &&
    response.response_code === 5
  );
}

function isTriviaInsufficientResults(response: unknown): boolean {
  return (
    typeof response === 'object' &&
    response !== null &&
    'response_code' in response &&
    response.response_code === 1
  );
}
