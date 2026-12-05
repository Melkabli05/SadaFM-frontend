import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import {
  catchError,
  finalize,
  forkJoin,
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
  daily_life: 9,
  work_study: 9,
  relationships: 9,
  hobbies: 9,
  wellness: 9,
};
const WIKIPEDIA_CATEGORY_TERMS: Readonly<
  Partial<Record<EngagementCategoryId, Readonly<Record<string, string>>>>
> = {
  science: {
    en: 'science physics biology chemistry astronomy',
    fr: 'sciences physique biologie chimie astronomie',
    ar: 'علوم فيزياء أحياء كيمياء فلك',
  },
  geography: {
    en: 'geography travel country city',
    fr: 'géographie voyage pays ville',
    ar: 'جغرافيا سفر دول مدن',
  },
  history: {
    en: 'history culture mythology heritage',
    fr: 'histoire culture mythologie patrimoine',
    ar: 'تاريخ ثقافة أساطير تراث',
  },
  tech: {
    en: 'technology computers software internet',
    fr: 'technologie informatique logiciel internet',
    ar: 'تكنولوجيا حاسوب برمجيات إنترنت',
  },
  film_tv: {
    en: 'film cinema television series',
    fr: 'film cinéma télévision série',
    ar: 'أفلام سينما تلفزيون مسلسلات',
  },
  music: {
    en: 'music song album concert',
    fr: 'musique chanson album concert',
    ar: 'موسيقى أغنية ألبوم حفلة',
  },
  books_language: {
    en: 'literature language linguistics novel',
    fr: 'littérature langue linguistique roman',
    ar: 'أدب لغة لسانيات رواية',
  },
  sports: {
    en: 'sport olympics tournament stadium',
    fr: 'sport jeux olympiques tournoi stade',
    ar: 'رياضة أولمبياد بطولة ملعب',
  },
  animals: {
    en: 'wildlife mammal bird species',
    fr: 'faune mammifère oiseau espèce',
    ar: 'حيوانات ثدييات طيور برية',
  },
  food: {
    en: 'cuisine gastronomy coffee bakery',
    fr: 'cuisine gastronomie café boulangerie',
    ar: 'مطبخ طعام قهوة مخبوزات',
  },
  daily_life: {
    en: 'daily life habits routines',
    fr: 'vie quotidienne habitudes routines',
    ar: 'الحياة اليومية عادات روتين',
  },
  work_study: {
    en: 'work career school university',
    fr: 'travail carrière école université',
    ar: 'عمل مهنة مدرسة جامعة',
  },
  relationships: {
    en: 'family friendship relationships',
    fr: 'famille amitié relations',
    ar: 'عائلة صداقة علاقات',
  },
  hobbies: {
    en: 'hobbies interests free time',
    fr: 'loisirs intérêts temps libre',
    ar: 'هوايات اهتمامات وقت الفراغ',
  },
  wellness: {
    en: 'health sleep exercise wellbeing',
    fr: 'santé sommeil exercice bien-être',
    ar: 'صحة نوم رياضة عافية',
  },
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
    if (!languageCode) return of({ suggestions: [] });

    const ctx = normalizeSuggestionQueryContext(options);
    const quizOnly = options?.mode === 'QUIZ_ROUND';
    const quizCount = normalizeQuizCount(options?.quizCount);
    const cacheKey = quizOnly
      ? `${languageCode}|QUIZ_ROUND|${ctx.categoryId}|${quizCount}`
      : `${suggestionCacheKey(languageCode, ctx)}|${options?.mode ?? 'all'}`;

    if (!options?.refresh) {
      const cached = this.cache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) return of(cached.response);
    }

    const existing = this.inFlight.get(cacheKey);
    if (existing) return existing;

    const request = forkJoin({
      tatoeba: quizOnly ? of([]) : this.fetchTatoeba(languageCode, ctx.query),
      wikipedia: quizOnly ? of([]) : this.fetchWikipedia(languageCode, ctx.categoryId, ctx.query),
      trivia:
        languageCode === 'en' && (!options?.mode || quizOnly)
          ? this.fetchTrivia(ctx.categoryId, quizCount)
          : of([]),
    }).pipe(
      map(({ tatoeba, wikipedia, trivia }) => ({
        suggestions: [...tatoeba, ...wikipedia, ...trivia],
      })),
      tap((response) => {
        const hasQuizResults = response.suggestions.some(
          (suggestion) => suggestion.mode === 'QUIZ_ROUND',
        );
        if (response.suggestions.length === 0 || (quizOnly && !hasQuizResults)) return;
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

  private fetchTatoeba(
    languageCode: string,
    query: string,
  ): Observable<readonly EngagementSuggestion[]> {
    const tatoebaCode = TATOEBA_LANGUAGE_CODES[languageCode];
    if (!tatoebaCode) return of([]);

    let params = new HttpParams()
      .set('lang', tatoebaCode)
      .set('is_unapproved', 'no')
      .set('is_orphan', 'no')
      .set('sort', 'random')
      .set('limit', '8');
    if (query) params = params.set('q', query);

    return this.http.get<unknown>('https://api.tatoeba.org/v1/sentences', { params }).pipe(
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
      .set('prop', 'extracts')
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
      params = params.set('generator', 'random').set('grnnamespace', '0').set('grnlimit', '6');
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
    let params = new HttpParams().set('type', 'multiple').set('encode', 'url3986');

    const triviaCategoryId = TRIVIA_CATEGORY_IDS[categoryId];
    if (triviaCategoryId !== undefined) {
      params = params.set('category', String(triviaCategoryId));
    }

    const request = (amount: number) =>
      this.http.get<unknown>('https://opentdb.com/api.php', {
        params: params.set('amount', String(amount)),
      });

    return request(quizCount).pipe(
      switchMap((response) =>
        isTriviaRateLimited(response)
          ? timer(5_100).pipe(switchMap(() => request(quizCount)))
          : of(response),
      ),
      map((response) => parseTriviaSuggestions(response, categoryId)),
      timeout({ first: 11_000 }),
      catchError(() => of([])),
    );
  }
}

function buildWikipediaSearchQuery(
  categoryId: EngagementCategoryId,
  query: string,
  languageCode: string,
): string | null {
  const cleanedQuery = query.trim().replace(/\s+/g, ' ');
  if (cleanedQuery) return cleanedQuery;
  if (categoryId === 'all') return null;
  const terms = WIKIPEDIA_CATEGORY_TERMS[categoryId];
  return terms?.[languageCode] ?? terms?.['en'] ?? null;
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
