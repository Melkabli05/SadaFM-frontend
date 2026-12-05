import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { catchError, finalize, map, of, shareReplay, timeout, type Observable } from 'rxjs';
import type {
  EngagementSuggestion,
  EngagementSuggestionMode,
} from '../models/engagement-suggestion.model';
import {
  classifyCategoryFromLabel,
  getEngagementCategoryOption,
  normalizeSuggestionQueryContext,
  type EngagementCategoryId,
} from '../utils/engagement-categories';

const CACHE_DURATION_MS = 5 * 60_000;
const SEARCH_RESULT_LIMIT = 6;
const TOPIC_PROMPTS: Readonly<Partial<Record<EngagementCategoryId, readonly string[]>>> = {
  science: [
    'Does learning more about “{topic}” make it feel less mysterious, or more?',
    'What question about “{topic}” would you keep talking about after the answer?',
  ],
  geography: [
    'What would a visitor miss about “{topic}” if they only had one day there?',
    'Would you rather see “{topic}” once, or know it well enough to have a routine there?',
  ],
  history: [
    'Which part of “{topic}” deserves to be remembered—and who gets to decide?',
    'Whose point of view about “{topic}” do you wish you heard more often?',
  ],
  tech: [
    'Does “{topic}” give people more control, or make them depend on another system?',
    'What would everyday life look like if “{topic}” disappeared tomorrow?',
  ],
  film_tv: [
    'What should a good story like “{topic}” leave you thinking about afterward?',
    'Would you rather watch “{topic}” with friends or take it in on your own?',
  ],
  music: [
    'What would you play for someone who thinks “{topic}” is not for them?',
    'Would you rather hear “{topic}” played perfectly or leave room for a surprise?',
  ],
  books_language: [
    'How would you explain “{topic}” to a friend who has never come across it?',
    'Can a word or story like “{topic}” mean something different in another language?',
  ],
  sports: [
    'What matters more in “{topic}”: the result, or the way the game is played?',
    'What would make someone who has never tried “{topic}” want to give it a go?',
  ],
  animals: [
    'What do people tend to misunderstand about “{topic}”?',
    'What could people learn from the way “{topic}” lives or behaves?',
  ],
  food: [
    'What memory or place comes to mind when you think of “{topic}”?',
    'What would make “{topic}” taste better: the recipe, the place, or the company?',
  ],
  daily_life: [
    'What does “{topic}” look like on a good day—and on a very ordinary one?',
    'Would “{topic}” make your day easier, or just fill the time it saved?',
  ],
  work_study: [
    'What should someone understand about “{topic}” before choosing it?',
    'What can experience teach you about “{topic}” that a class cannot?',
  ],
  relationships: [
    'What can “{topic}” teach us about the way people treat each other?',
    'When does “{topic}” bring people closer, and when can it create distance?',
  ],
  hobbies: [
    'Would you still enjoy “{topic}” if nobody could see or praise the result?',
    'What makes “{topic}” worth doing even when you are still a beginner?',
  ],
  wellness: [
    'When people talk about “{topic}”, what is often missing from the conversation?',
    'What small change around “{topic}” would make a real difference to your day?',
  ],
};

interface TopicSearchOptions {
  readonly mode?: EngagementSuggestionMode;
  readonly categoryId?: EngagementCategoryId;
  readonly query?: string;
}

interface SearchCacheEntry {
  readonly expiresAt: number;
  readonly suggestions: readonly EngagementSuggestion[];
}

@Service()
export class EngagementTopicSearchApi {
  private readonly http = inject(HttpClient);
  private readonly cache = new Map<string, SearchCacheEntry>();
  private readonly inFlight = new Map<string, Observable<readonly EngagementSuggestion[]>>();

  search(
    language: string,
    options?: TopicSearchOptions,
  ): Observable<readonly EngagementSuggestion[]> {
    const languageCode = language.trim().toLowerCase().split('-')[0] ?? '';
    const context = normalizeSuggestionQueryContext(options);
    const mode = options?.mode;
    if (languageCode !== 'en' || !context.query || mode === 'QUIZ_ROUND' || !mode) {
      return of([]);
    }

    const cacheKey = `${mode}|${context.categoryId}|${context.query.toLowerCase()}`;
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return of(cached.suggestions);

    const existing = this.inFlight.get(cacheKey);
    if (existing) return existing;

    const params = new HttpParams()
      .set('action', 'query')
      .set('generator', 'search')
      .set('gsrsearch', context.query)
      .set('gsrnamespace', '0')
      .set('gsrlimit', String(SEARCH_RESULT_LIMIT))
      .set('prop', 'extracts')
      .set('exintro', '1')
      .set('exchars', '400')
      .set('explaintext', '1')
      .set('format', 'json')
      .set('origin', '*');

    const request = this.http
      .get<unknown>(`https://${languageCode}.wikipedia.org/w/api.php`, { params })
      .pipe(
        map((response) => parseTopicSearchResults(response, mode, context.categoryId)),
        timeout({ first: 5_000 }),
        catchError(() => of([])),
        map((suggestions) => {
          if (suggestions.length > 0) {
            this.cache.set(cacheKey, {
              suggestions,
              expiresAt: Date.now() + CACHE_DURATION_MS,
            });
          }
          return suggestions;
        }),
        finalize(() => this.inFlight.delete(cacheKey)),
        shareReplay({ bufferSize: 1, refCount: false }),
      );

    this.inFlight.set(cacheKey, request);
    return request;
  }
}

function parseTopicSearchResults(
  response: unknown,
  mode: EngagementSuggestionMode,
  requestedCategoryId: EngagementCategoryId,
): readonly EngagementSuggestion[] {
  const pages = readRecord(readRecord(readRecord(response)?.['query'])?.['pages']);
  if (!pages) return [];

  return Object.values(pages)
    .map(readRecord)
    .filter((page): page is Record<string, unknown> => page !== null)
    .sort((left, right) => readIndex(left) - readIndex(right))
    .flatMap<EngagementSuggestion>((page, index): EngagementSuggestion[] => {
      const title = cleanText(page['title'], 120);
      if (!title) return [];
      const extract = cleanText(page['extract'], 400) ?? '';
      const inferredCategoryId = classifyCategoryFromLabel(`${title} ${extract}`);
      if (requestedCategoryId !== 'all' && inferredCategoryId !== requestedCategoryId) {
        return [];
      }
      const resultCategoryId =
        requestedCategoryId === 'all' ? inferredCategoryId : requestedCategoryId;
      const categoryId = resultCategoryId === 'all' ? undefined : resultCategoryId;
      const categoryLabel = categoryId ? getEngagementCategoryOption(categoryId).label : undefined;

      if (mode === 'HOT_SEAT') {
        const promptCategory = categoryId ?? classifyCategoryFromLabel(title);
        const templates = TOPIC_PROMPTS[promptCategory] ?? [
          'What does “{topic}” mean to you that a quick definition cannot capture?',
          'What detail about “{topic}” do people tend to miss?',
        ];
        return templates.map((template, promptIndex) => ({
          id: `topic-hot-seat-${slug(title)}-${index}-${promptIndex}`,
          mode,
          text: template.replaceAll('{topic}', title),
          ...(categoryId ? { categoryId, categoryLabel } : {}),
        }));
      }

      if (mode === 'FINISH_SENTENCE') {
        return [
          {
            id: `topic-story-${slug(title)}-${index}`,
            mode,
            text: buildStoryStarter(title, categoryId),
            ...(categoryId ? { categoryId, categoryLabel } : {}),
          },
        ];
      }

      const clue = buildWordClue(page['extract'], title);
      if (!clue) return [];
      return [
        {
          id: `topic-word-${slug(title)}-${index}`,
          mode,
          text: clue,
          answerText: title,
          ...(categoryId ? { categoryId, categoryLabel } : {}),
        },
      ];
    });
}

function buildStoryStarter(title: string, categoryId?: EngagementCategoryId): string {
  const storyByCategory: Readonly<Partial<Record<EngagementCategoryId, string>>> = {
    geography: `You arrive in ${title} with one free hour and no plan. The person beside you offers to show you…`,
    history: `The guide is telling a familiar story about ${title}, then stops and says, “There’s one part they leave out…”`,
    film_tv: `The lights come back on halfway through ${title}, and the person next to you quietly says…`,
    music: `A few notes from ${title} drift in from the next room. Nobody knows where they are coming from, until…`,
    science: `A small experiment about ${title} gives a result nobody expected, and the team notices…`,
    tech: `The app built around ${title} works perfectly, until one morning it starts suggesting…`,
    food: `Someone brings ${title} to the table, but the story behind the recipe turns out to be…`,
  };
  return (
    storyByCategory[categoryId ?? 'all'] ??
    `Someone brings up ${title} at dinner, and the quietest person at the table says…`
  );
}

function buildWordClue(extractValue: unknown, title: string): string | null {
  const extract = cleanText(extractValue, 400);
  if (!extract) return null;
  const clue = cleanText(extract.replace(new RegExp(escapeRegExp(title), 'ig'), '…'), 200);
  return clue && clue !== '…' ? clue : null;
}

function cleanText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.replace(/\s+/g, ' ').trim().slice(0, maxLength);
  return cleaned || null;
}

function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function readIndex(page: Record<string, unknown>): number {
  return typeof page['index'] === 'number' ? page['index'] : Number.MAX_SAFE_INTEGER;
}

function readRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
