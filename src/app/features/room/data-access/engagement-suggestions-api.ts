import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import {
  catchError,
  finalize,
  forkJoin,
  map,
  of,
  shareReplay,
  tap,
  timeout,
  type Observable,
} from 'rxjs';
import type {
  EngagementSuggestion,
  EngagementSuggestionsResponse,
} from '../models/engagement-suggestion.model';
import {
  buildWikipediaSearchQuery,
  getEngagementCategoryOption,
  normalizeSuggestionQueryContext,
  suggestionCacheKey,
  type EngagementCategoryId,
  type SuggestionQueryContext,
} from '../utils/engagement-categories';
import {
  parseTatoebaSuggestions,
  parseTriviaSuggestions,
  parseWikipediaSuggestion,
} from './engagement-suggestion-parsers';

const CACHE_DURATION_MS = 5 * 60_000;
const TATOEBA_LANGUAGE_CODES: Readonly<Record<string, string>> = {
  ar: 'ara',
  de: 'deu',
  en: 'eng',
  es: 'spa',
  fr: 'fra',
  hi: 'hin',
  id: 'ind',
  it: 'ita',
  ja: 'jpn',
  ko: 'kor',
  nl: 'nld',
  pl: 'pol',
  pt: 'por',
  ru: 'rus',
  tr: 'tur',
  zh: 'cmn',
};
const WIKIPEDIA_LANGUAGE_CODES = new Set(Object.keys(TATOEBA_LANGUAGE_CODES));

interface SuggestionCacheEntry {
  readonly expiresAt: number;
  readonly response: EngagementSuggestionsResponse;
}

export interface EngagementSuggestionFetchOptions extends Partial<SuggestionQueryContext> {
  readonly refresh?: boolean;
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
    if (!languageCode) return of({ suggestions: [] });

    const ctx = normalizeSuggestionQueryContext(options);
    const cacheKey = suggestionCacheKey(languageCode, ctx);

    if (!options?.refresh) {
      const cached = this.cache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) return of(cached.response);
    }

    const existing = this.inFlight.get(cacheKey);
    if (existing) return existing;

    const request = forkJoin({
      tatoeba: this.fetchTatoeba(languageCode),
      wikipedia: this.fetchWikipedia(languageCode, ctx.categoryId, ctx.query),
      trivia: languageCode === 'en' ? this.fetchTrivia(ctx.categoryId, ctx.quizCount) : of([]),
    }).pipe(
      map(({ tatoeba, wikipedia, trivia }) => ({
        suggestions: [...tatoeba, ...wikipedia, ...trivia],
      })),
      tap((response) =>
        this.cache.set(cacheKey, {
          response,
          expiresAt: Date.now() + CACHE_DURATION_MS,
        }),
      ),
      finalize(() => this.inFlight.delete(cacheKey)),
      shareReplay({ bufferSize: 1, refCount: false }),
    );

    this.inFlight.set(cacheKey, request);
    return request;
  }

  private fetchTatoeba(languageCode: string): Observable<readonly EngagementSuggestion[]> {
    const tatoebaCode = TATOEBA_LANGUAGE_CODES[languageCode];
    if (!tatoebaCode) return of([]);

    return this.http
      .get<unknown>('https://api.tatoeba.org/v1/sentences', {
        params: new HttpParams()
          .set('lang', tatoebaCode)
          .set('is_unapproved', 'no')
          .set('is_orphan', 'no')
          .set('sort', 'random')
          .set('limit', '8'),
      })
      .pipe(
        map(parseTatoebaSuggestions),
        timeout({ first: 5_000 }),
        catchError(() => of([])),
      );
  }

  private fetchWikipedia(
    languageCode: string,
    categoryId: EngagementCategoryId,
    query: string,
  ): Observable<readonly EngagementSuggestion[]> {
    if (!WIKIPEDIA_LANGUAGE_CODES.has(languageCode)) return of([]);

    const searchQuery = buildWikipediaSearchQuery(categoryId, query, languageCode);
    let params = new HttpParams()
      .set('action', 'query')
      .set('prop', 'extracts|info')
      .set('inprop', 'url')
      .set('exintro', '1')
      .set('exlimit', 'max')
      .set('exchars', '280')
      .set('explaintext', '1')
      .set('format', 'json')
      .set('origin', '*');

    if (searchQuery) {
      params = params
        .set('generator', 'search')
        .set('gsrsearch', searchQuery)
        .set('gsrnamespace', '0')
        .set('gsrlimit', '6');
    } else {
      params = params
        .set('generator', 'random')
        .set('grnnamespace', '0')
        .set('grnlimit', '6');
    }

    return this.http
      .get<unknown>(`https://${languageCode}.wikipedia.org/w/api.php`, { params })
      .pipe(
        map((response) => parseWikipediaSuggestion(response, languageCode, categoryId)),
        timeout({ first: 5_000 }),
        catchError(() => of([])),
      );
  }

  private fetchTrivia(
    categoryId: EngagementCategoryId,
    quizCount: number,
  ): Observable<readonly EngagementSuggestion[]> {
    const categoryOption = getEngagementCategoryOption(categoryId);
    const amount = Math.min(15, Math.max(8, quizCount));
    let params = new HttpParams()
      .set('amount', String(amount))
      .set('type', 'multiple')
      .set('encode', 'url3986');

    if (categoryOption.triviaCategoryId !== null) {
      params = params.set('category', String(categoryOption.triviaCategoryId));
    }

    return this.http
      .get<unknown>('https://opentdb.com/api.php', { params })
      .pipe(
        map((response) => parseTriviaSuggestions(response, categoryId)),
        timeout({ first: 5_000 }),
        catchError(() => of([])),
      );
  }
}
