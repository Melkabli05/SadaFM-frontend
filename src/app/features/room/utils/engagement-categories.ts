import type { EngagementSuggestion } from '../models/engagement-suggestion.model';
import type { SmartQuizPreset, SmartWordCluePreset } from './room-engagement-suggestions';

export type EngagementCategoryId =
  | 'all'
  | 'science'
  | 'geography'
  | 'history'
  | 'tech'
  | 'film_tv'
  | 'music'
  | 'books_language'
  | 'sports'
  | 'animals'
  | 'food'
  | 'daily_life'
  | 'work_study'
  | 'relationships'
  | 'hobbies'
  | 'wellness';

export interface EngagementCategoryOption {
  readonly id: EngagementCategoryId;
  readonly label: string;
  readonly icon: string;
  readonly matchKeywords: readonly string[];
}

export const QUIZ_CHAIN_COUNT_OPTIONS: readonly number[] = [1, 3, 5, 8, 10];
export const WORD_CHAIN_COUNT_OPTIONS: readonly number[] = [1, 3, 5];

export const ENGAGEMENT_CATEGORIES: readonly EngagementCategoryOption[] = [
  {
    id: 'all',
    label: 'All topics',
    icon: 'explore',
    matchKeywords: [],
  },
  {
    id: 'science',
    label: 'Science & Nature',
    icon: 'science',
    matchKeywords: ['science', 'nature', 'physics', 'biology', 'chemistry', 'astronomy', 'space'],
  },
  {
    id: 'geography',
    label: 'Geography & Travel',
    icon: 'public',
    matchKeywords: [
      'geography',
      'travel',
      'country',
      'city',
      'capital',
      'airport',
      'layover',
      'souvenir',
      'itinerary',
      'mountain',
      'river',
    ],
  },
  {
    id: 'history',
    label: 'History & Culture',
    icon: 'history_edu',
    matchKeywords: ['history', 'mythology', 'culture', 'heritage', 'ancient', 'empire', 'art'],
  },
  {
    id: 'tech',
    label: 'Technology',
    icon: 'memory',
    matchKeywords: [
      'computer',
      'computers',
      'technology',
      'software',
      'internet',
      'coding',
      'tech',
    ],
  },
  {
    id: 'film_tv',
    label: 'Film & TV',
    icon: 'movie',
    matchKeywords: ['film', 'television', 'movie', 'cinema', 'series', 'cliffhanger', 'cameo'],
  },
  {
    id: 'music',
    label: 'Music',
    icon: 'music_note',
    matchKeywords: ['music', 'song', 'album', 'concert', 'instrument', 'encore', 'singer'],
  },
  {
    id: 'books_language',
    label: 'Books & Language',
    icon: 'menu_book',
    matchKeywords: [
      'book',
      'books',
      'literature',
      'language',
      'idiom',
      'phrasing',
      'polite',
      'conversation',
      'fluency',
      'banter',
      'vocabulary',
      'word',
    ],
  },
  {
    id: 'sports',
    label: 'Sports & Games',
    icon: 'sports_soccer',
    matchKeywords: [
      'sport',
      'sports',
      'olympics',
      'football',
      'soccer',
      'video games',
      'board games',
    ],
  },
  {
    id: 'animals',
    label: 'Animals & Wildlife',
    icon: 'pets',
    matchKeywords: ['animal', 'animals', 'wildlife', 'mammal', 'bird', 'species'],
  },
  {
    id: 'food',
    label: 'Food & Everyday',
    icon: 'restaurant',
    matchKeywords: [
      'general knowledge',
      'food',
      'cuisine',
      'coffee',
      'espresso',
      'croissant',
      'takeaway',
      'café',
      'bakery',
      'routine',
      'errand',
      'snooze',
    ],
  },
  {
    id: 'daily_life',
    label: 'Daily Life',
    icon: 'today',
    matchKeywords: ['daily life', 'routine', 'morning', 'weekend', 'errand', 'commute', 'habit'],
  },
  {
    id: 'work_study',
    label: 'Work & Study',
    icon: 'work',
    matchKeywords: ['work', 'job', 'career', 'office', 'study', 'school', 'exam', 'meeting'],
  },
  {
    id: 'relationships',
    label: 'People & Relationships',
    icon: 'people',
    matchKeywords: ['friend', 'family', 'relationship', 'dating', 'neighbor', 'social', 'people'],
  },
  {
    id: 'hobbies',
    label: 'Hobbies & Free Time',
    icon: 'interests',
    matchKeywords: ['hobby', 'hobbies', 'weekend', 'free time', 'craft', 'gardening', 'collecting'],
  },
  {
    id: 'wellness',
    label: 'Health & Wellbeing',
    icon: 'self_improvement',
    matchKeywords: ['health', 'wellness', 'sleep', 'exercise', 'stress', 'rest', 'mindfulness'],
  },
];

const CATEGORY_BY_ID = new Map<EngagementCategoryId, EngagementCategoryOption>(
  ENGAGEMENT_CATEGORIES.map((category) => [category.id, category]),
);

export function getEngagementCategoryOption(
  categoryId: EngagementCategoryId | string | null | undefined,
): EngagementCategoryOption {
  return (
    CATEGORY_BY_ID.get((categoryId ?? 'all') as EngagementCategoryId) ?? ENGAGEMENT_CATEGORIES[0]!
  );
}

export function classifyCategoryFromLabel(
  rawLabel: string | null | undefined,
  requestedCategoryId?: EngagementCategoryId,
): EngagementCategoryId {
  const normalized = (rawLabel ?? '').trim().toLowerCase();
  if (!normalized) {
    return requestedCategoryId && requestedCategoryId !== 'all' ? requestedCategoryId : 'all';
  }

  // Prefer explicit/sub-category matches (e.g. "Science: Computers" -> tech before science)
  const orderedIds: readonly EngagementCategoryId[] = [
    'tech',
    'film_tv',
    'music',
    'books_language',
    'sports',
    'animals',
    'daily_life',
    'work_study',
    'relationships',
    'hobbies',
    'wellness',
    'geography',
    'history',
    'food',
    'science',
  ];

  for (const id of orderedIds) {
    const category = CATEGORY_BY_ID.get(id);
    if (!category) continue;
    if (
      normalized === category.label.toLowerCase() ||
      category.matchKeywords.some((keyword) => normalized.includes(keyword))
    ) {
      return category.id;
    }
  }

  return requestedCategoryId && requestedCategoryId !== 'all' ? requestedCategoryId : 'all';
}

export interface SuggestionQueryContext {
  readonly categoryId: EngagementCategoryId;
  readonly query: string;
}

export function normalizeSuggestionQueryContext(
  ctx?: Partial<SuggestionQueryContext>,
): SuggestionQueryContext {
  const rawCategory = ctx?.categoryId;
  const categoryId: EngagementCategoryId =
    rawCategory && CATEGORY_BY_ID.has(rawCategory) ? rawCategory : 'all';
  const query = (ctx?.query ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);
  return { categoryId, query };
}

export function suggestionCacheKey(
  languageCode: string,
  ctx?: Partial<SuggestionQueryContext>,
): string {
  const normalized = normalizeSuggestionQueryContext(ctx);
  return `${languageCode}|${normalized.categoryId}|${normalized.query.toLowerCase()}`;
}

export function matchesCategoryAndSearch(
  item: {
    readonly text: string;
    readonly answerText?: string | null;
    readonly options?: readonly string[];
    readonly categoryId?: EngagementCategoryId | string | null;
    readonly categoryLabel?: string | null;
  },
  categoryId: EngagementCategoryId,
  query: string,
): boolean {
  if (categoryId !== 'all') {
    const resolvedCategory =
      item.categoryId && item.categoryId !== 'all'
        ? item.categoryId
        : classifyCategoryFromLabel(item.categoryLabel ?? item.text);
    const matchesKeywordFallback = getEngagementCategoryOption(categoryId).matchKeywords.some(
      (kw) =>
        `${item.text} ${item.categoryLabel ?? ''} ${item.answerText ?? ''}`
          .toLowerCase()
          .includes(kw),
    );
    if (resolvedCategory !== categoryId && !matchesKeywordFallback) {
      return false;
    }
  }

  const trimmedQuery = query.trim().toLowerCase();
  if (!trimmedQuery) return true;

  const haystack = [
    item.text,
    item.answerText ?? '',
    item.categoryLabel ?? '',
    ...(item.options ?? []),
  ]
    .join(' ')
    .toLowerCase();
  return haystack.includes(trimmedQuery);
}

export function filterSuggestionsByCategoryAndQuery(
  suggestions: readonly EngagementSuggestion[],
  categoryId: EngagementCategoryId,
  query: string,
): readonly EngagementSuggestion[] {
  return suggestions.filter((suggestion) =>
    matchesCategoryAndSearch(suggestion, categoryId, query),
  );
}

export interface QuizChainItem {
  readonly id: string;
  readonly prompt: string;
  readonly options: readonly string[];
  readonly answerIndex: number;
  readonly categoryId?: EngagementCategoryId;
  readonly categoryLabel?: string;
}

export interface QuizChainState {
  readonly queue: readonly QuizChainItem[];
  readonly totalCount: number;
  readonly currentIndex: number; // 1-based while active
  readonly categoryLabel: string;
}

export function quizChainItemFromSuggestion(
  suggestion: EngagementSuggestion,
): QuizChainItem | null {
  if (
    suggestion.mode !== 'QUIZ_ROUND' ||
    !suggestion.options ||
    suggestion.options.length < 2 ||
    suggestion.answerIndex === undefined ||
    suggestion.answerIndex < 0
  ) {
    return null;
  }
  return {
    id: suggestion.id,
    prompt: suggestion.text,
    options: suggestion.options,
    answerIndex: suggestion.answerIndex,
    categoryId: suggestion.categoryId,
    categoryLabel: suggestion.categoryLabel,
  };
}

export function quizChainItemFromPreset(preset: SmartQuizPreset): QuizChainItem {
  const categoryId = classifyCategoryFromLabel(preset.label);
  return {
    id: preset.id,
    prompt: preset.question,
    options: preset.options,
    answerIndex: preset.answerIndex,
    categoryId,
    categoryLabel: preset.label,
  };
}

export function buildQuizChainQueue(options: {
  readonly categoryId: EngagementCategoryId;
  readonly query: string;
  readonly contentSuggestions: readonly EngagementSuggestion[];
  readonly localPresets: readonly SmartQuizPreset[];
  readonly preferredFirst?: QuizChainItem | null;
  readonly count: number;
}): readonly QuizChainItem[] {
  const targetCount = Math.max(1, Math.min(10, Math.round(options.count)));
  const pool: QuizChainItem[] = [];
  const seenPrompts = new Set<string>();

  const pushUnique = (item: QuizChainItem | null | undefined): void => {
    if (!item || pool.length >= targetCount) return;
    const key = item.prompt.trim().toLowerCase();
    if (!key || seenPrompts.has(key)) return;
    seenPrompts.add(key);
    pool.push(item);
  };

  if (options.preferredFirst) {
    pushUnique(options.preferredFirst);
  }

  const quizSuggestions = options.contentSuggestions
    .filter(
      (suggestion) =>
        suggestion.mode === 'QUIZ_ROUND' &&
        matchesCategoryAndSearch(suggestion, options.categoryId, options.query),
    )
    .map(quizChainItemFromSuggestion)
    .filter((item): item is QuizChainItem => item !== null);
  for (const item of options.categoryId === 'all'
    ? interleaveByCategory(quizSuggestions)
    : quizSuggestions) {
    pushUnique(item);
  }

  for (const preset of options.localPresets) {
    const item = quizChainItemFromPreset(preset);
    if (
      !matchesCategoryAndSearch(
        {
          text: item.prompt,
          options: item.options,
          categoryId: item.categoryId,
          categoryLabel: item.categoryLabel,
        },
        options.categoryId,
        options.query,
      )
    ) {
      continue;
    }
    pushUnique(item);
  }

  // If the user explicitly asked for a multi-quiz chain with a specific category, also backfill
  // with remaining quizzes from that same category even if a narrow search keyword matched < N.
  if (pool.length < targetCount && options.query.trim()) {
    const categorySuggestions = options.contentSuggestions
      .filter(
        (suggestion) =>
          suggestion.mode === 'QUIZ_ROUND' &&
          matchesCategoryAndSearch(suggestion, options.categoryId, ''),
      )
      .map(quizChainItemFromSuggestion)
      .filter((item): item is QuizChainItem => item !== null);
    for (const item of options.categoryId === 'all'
      ? interleaveByCategory(categorySuggestions)
      : categorySuggestions) {
      pushUnique(item);
    }
  }

  return pool.slice(0, targetCount);
}

export function createQuizChainState(
  items: readonly QuizChainItem[],
  categoryLabel: string,
): { readonly firstItem: QuizChainItem; readonly chainState: QuizChainState | null } | null {
  const [firstItem, ...rest] = items;
  if (!firstItem) return null;
  if (rest.length === 0) {
    return { firstItem, chainState: null };
  }
  return {
    firstItem,
    chainState: {
      queue: rest,
      totalCount: items.length,
      currentIndex: 1,
      categoryLabel: categoryLabel.trim() || 'Mixed topics',
    },
  };
}

export function popNextQuizFromChain(
  state: QuizChainState | null,
): { readonly nextItem: QuizChainItem; readonly nextState: QuizChainState } | null {
  if (!state || state.queue.length === 0) return null;
  const [nextItem, ...rest] = state.queue;
  if (!nextItem) return null;
  return {
    nextItem,
    nextState: {
      ...state,
      queue: rest,
      currentIndex: state.currentIndex + 1,
    },
  };
}

export interface WordChainItem {
  readonly id: string;
  readonly prompt: string;
  readonly answerText: string;
  readonly categoryId?: EngagementCategoryId;
  readonly categoryLabel?: string;
}

export interface WordChainState {
  readonly queue: readonly WordChainItem[];
  readonly totalCount: number;
  readonly currentIndex: number; // 1-based while active
  readonly categoryLabel: string;
  readonly activePrompt: string;
}

export function wordChainItemFromSuggestion(
  suggestion: EngagementSuggestion,
): WordChainItem | null {
  const answerText = suggestion.answerText?.trim();
  const prompt = suggestion.text?.trim();
  if (suggestion.mode !== 'WORD_CHALLENGE' || !prompt || !answerText) {
    return null;
  }
  return {
    id: suggestion.id,
    prompt,
    answerText,
    categoryId: suggestion.categoryId,
    categoryLabel: suggestion.categoryLabel,
  };
}

export function wordChainItemFromPreset(preset: SmartWordCluePreset): WordChainItem {
  const categoryId = classifyCategoryFromLabel(preset.category);
  return {
    id: preset.id,
    prompt: preset.clue,
    answerText: preset.answerText,
    categoryId,
    categoryLabel: preset.category,
  };
}

export function buildWordChainQueue(options: {
  readonly categoryId: EngagementCategoryId;
  readonly query: string;
  readonly contentSuggestions: readonly EngagementSuggestion[];
  readonly localPresets: readonly SmartWordCluePreset[];
  readonly preferredFirst?: WordChainItem | null;
  readonly count: number;
}): readonly WordChainItem[] {
  const targetCount = Math.max(1, Math.min(5, Math.round(options.count)));
  const pool: WordChainItem[] = [];
  const seenAnswers = new Set<string>();

  const pushUnique = (item: WordChainItem | null | undefined): void => {
    if (!item || pool.length >= targetCount) return;
    const key = item.answerText.trim().toLowerCase();
    if (!key || seenAnswers.has(key)) return;
    seenAnswers.add(key);
    pool.push(item);
  };

  if (options.preferredFirst) {
    pushUnique(options.preferredFirst);
  }

  for (const preset of options.localPresets) {
    const item = wordChainItemFromPreset(preset);
    if (
      !matchesCategoryAndSearch(
        {
          text: item.prompt,
          answerText: item.answerText,
          categoryId: item.categoryId,
          categoryLabel: item.categoryLabel,
        },
        options.categoryId,
        options.query,
      )
    ) {
      continue;
    }
    pushUnique(item);
  }

  const wordSuggestions = options.contentSuggestions
    .filter(
      (suggestion) =>
        suggestion.mode === 'WORD_CHALLENGE' &&
        matchesCategoryAndSearch(suggestion, options.categoryId, options.query),
    )
    .map(wordChainItemFromSuggestion)
    .filter((item): item is WordChainItem => item !== null);
  for (const item of options.categoryId === 'all'
    ? interleaveByCategory(wordSuggestions)
    : wordSuggestions) {
    pushUnique(item);
  }

  if (pool.length < targetCount && options.query.trim()) {
    for (const preset of options.localPresets) {
      const item = wordChainItemFromPreset(preset);
      if (
        !matchesCategoryAndSearch(
          {
            text: item.prompt,
            answerText: item.answerText,
            categoryId: item.categoryId,
            categoryLabel: item.categoryLabel,
          },
          options.categoryId,
          '',
        )
      ) {
        continue;
      }
      pushUnique(item);
    }
    const categorySuggestions = options.contentSuggestions
      .filter(
        (suggestion) =>
          suggestion.mode === 'WORD_CHALLENGE' &&
          matchesCategoryAndSearch(suggestion, options.categoryId, ''),
      )
      .map(wordChainItemFromSuggestion)
      .filter((item): item is WordChainItem => item !== null);
    for (const item of options.categoryId === 'all'
      ? interleaveByCategory(categorySuggestions)
      : categorySuggestions) {
      pushUnique(item);
    }
  }

  return pool.slice(0, targetCount);
}

function interleaveByCategory<T extends { readonly categoryId?: EngagementCategoryId }>(
  items: readonly T[],
): readonly T[] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = item.categoryId ?? 'all';
    const group = groups.get(key) ?? [];
    group.push(item);
    groups.set(key, group);
  }

  const interleaved: T[] = [];
  while (interleaved.length < items.length) {
    let added = false;
    for (const group of groups.values()) {
      const item = group.shift();
      if (!item) continue;
      interleaved.push(item);
      added = true;
    }
    if (!added) break;
  }
  return interleaved;
}

export function createWordChainState(
  items: readonly WordChainItem[],
  categoryLabel: string,
): { readonly firstItem: WordChainItem; readonly chainState: WordChainState | null } | null {
  const [firstItem, ...rest] = items;
  if (!firstItem) return null;
  if (rest.length === 0) {
    return { firstItem, chainState: null };
  }
  return {
    firstItem,
    chainState: {
      queue: rest,
      totalCount: items.length,
      currentIndex: 1,
      categoryLabel: categoryLabel.trim() || 'Mixed topics',
      activePrompt: firstItem.prompt,
    },
  };
}

export function popNextWordFromChain(
  state: WordChainState | null,
): { readonly nextItem: WordChainItem; readonly nextState: WordChainState } | null {
  if (!state || state.queue.length === 0) return null;
  const [nextItem, ...rest] = state.queue;
  if (!nextItem) return null;
  return {
    nextItem,
    nextState: {
      ...state,
      queue: rest,
      currentIndex: state.currentIndex + 1,
      activePrompt: nextItem.prompt,
    },
  };
}
