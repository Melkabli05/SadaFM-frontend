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

@Service()
export class EngagementSuggestionsApi {
  private readonly http = inject(HttpClient);
  private readonly cache = new Map<string, SuggestionCacheEntry>();
  private readonly inFlight = new Map<string, Observable<EngagementSuggestionsResponse>>();

  get(language: string): Observable<EngagementSuggestionsResponse> {
    const languageCode = language.trim().toLowerCase().split('-')[0] ?? '';
    if (!languageCode) return of({ suggestions: [] });

    const cached = this.cache.get(languageCode);
    if (cached && cached.expiresAt > Date.now()) return of(cached.response);

    const existing = this.inFlight.get(languageCode);
    if (existing) return existing;

    const request = forkJoin({
      tatoeba: this.fetchTatoeba(languageCode),
      wikipedia: this.fetchWikipedia(languageCode),
      trivia: languageCode === 'en' ? this.fetchTrivia() : of([]),
    }).pipe(
      map(({ tatoeba, wikipedia, trivia }) => ({
        suggestions: [...tatoeba, ...wikipedia, ...trivia],
      })),
      tap((response) =>
        this.cache.set(languageCode, {
          response,
          expiresAt: Date.now() + CACHE_DURATION_MS,
        }),
      ),
      finalize(() => this.inFlight.delete(languageCode)),
      shareReplay({ bufferSize: 1, refCount: false }),
    );

    this.inFlight.set(languageCode, request);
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

  private fetchWikipedia(languageCode: string): Observable<readonly EngagementSuggestion[]> {
    if (!WIKIPEDIA_LANGUAGE_CODES.has(languageCode)) return of([]);

    return this.http
      .get<unknown>(`https://${languageCode}.wikipedia.org/w/api.php`, {
        params: new HttpParams()
          .set('action', 'query')
          .set('generator', 'random')
          .set('grnnamespace', '0')
          .set('prop', 'extracts|info')
          .set('inprop', 'url')
          .set('exintro', '1')
          .set('explaintext', '1')
          .set('format', 'json')
          .set('origin', '*'),
      })
      .pipe(
        map((response) => parseWikipediaSuggestion(response, languageCode)),
        timeout({ first: 5_000 }),
        catchError(() => of([])),
      );
  }

  private fetchTrivia(): Observable<readonly EngagementSuggestion[]> {
    return this.http
      .get<unknown>('https://opentdb.com/api.php', {
        params: new HttpParams()
          .set('amount', '8')
          .set('type', 'multiple')
          .set('encode', 'url3986'),
      })
      .pipe(
        map(parseTriviaSuggestions),
        timeout({ first: 5_000 }),
        catchError(() => of([])),
      );
  }
}
