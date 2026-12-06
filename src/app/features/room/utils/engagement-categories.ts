import type {
  DifficultyFilter,
  EngagementDifficulty,
  EngagementSuggestion,
} from '../models/engagement-suggestion.model';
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

export const MAX_QUIZ_CHAIN_ITEMS = 20;
export const QUIZ_CHAIN_COUNT_OPTIONS: readonly number[] = [5, 10, 15, 20];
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

export const ENGAGEMENT_DIFFICULTY_ORDER: readonly EngagementDifficulty[] = [
  'easy',
  'medium',
  'hard',
];

export interface DifficultyBucket<T> {
  readonly difficulty: EngagementDifficulty | 'mixed';
  readonly label: string;
  readonly items: readonly T[];
}

export function inferEngagementDifficulty(index: number, total: number): EngagementDifficulty {
  if (total <= 1) return 'easy';
  const easyEnd = Math.ceil(total / 3);
  const mediumEnd = Math.ceil((total * 2) / 3);
  if (index < easyEnd) return 'easy';
  if (index < mediumEnd) return 'medium';
  return 'hard';
}

export function difficultyLabel(
  difficulty: EngagementDifficulty | DifficultyFilter | 'mixed' | null | undefined,
): string {
  switch (difficulty) {
    case 'easy':
      return 'Easy';
    case 'medium':
      return 'Medium';
    case 'hard':
      return 'Hard';
    case 'all':
      return 'All levels';
    default:
      return '';
  }
}

export function matchesDifficultyFilter(
  itemDifficulty: EngagementDifficulty | undefined,
  filter: DifficultyFilter,
): boolean {
  if (filter === 'all') return true;
  return itemDifficulty === filter;
}

export function filterItemsByDifficulty<T extends { readonly difficulty?: EngagementDifficulty }>(
  items: readonly T[],
  filter: DifficultyFilter,
): readonly T[] {
  if (filter === 'all') return items;
  return items.filter((item) => item.difficulty === filter);
}

export function countByDifficulty<T extends { readonly difficulty?: EngagementDifficulty }>(
  items: readonly T[],
): Readonly<Record<EngagementDifficulty, number>> {
  let easy = 0;
  let medium = 0;
  let hard = 0;
  for (const item of items) {
    if (item.difficulty === 'easy') easy += 1;
    else if (item.difficulty === 'medium') medium += 1;
    else if (item.difficulty === 'hard') hard += 1;
  }
  return { easy, medium, hard };
}

export function groupItemsByDifficulty<T extends { readonly difficulty?: EngagementDifficulty }>(
  items: readonly T[],
): readonly DifficultyBucket<T>[] {
  if (items.length === 0) return [];
  const hasAnyDifficulty = items.some((item) => item.difficulty !== undefined);
  if (!hasAnyDifficulty) {
    return [{ difficulty: 'mixed', label: '', items }];
  }

  const buckets: Record<EngagementDifficulty, T[]> = {
    easy: [],
    medium: [],
    hard: [],
  };
  for (const item of items) {
    const bucketKey: EngagementDifficulty = item.difficulty ?? 'medium';
    buckets[bucketKey].push(item);
  }

  return ENGAGEMENT_DIFFICULTY_ORDER.filter((difficulty) => buckets[difficulty].length > 0).map(
    (difficulty) => ({
      difficulty,
      label: difficultyLabel(difficulty),
      items: buckets[difficulty],
    }),
  );
}

export interface QuizChainItem {
  readonly id: string;
  readonly prompt: string;
  readonly options: readonly string[];
  readonly answerIndex: number;
  readonly flagAssetId?: string;
  readonly categoryId?: EngagementCategoryId;
  readonly categoryLabel?: string;
  readonly difficulty?: EngagementDifficulty;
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
    ...(suggestion.difficulty ? { difficulty: suggestion.difficulty } : {}),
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
    ...(preset.difficulty ? { difficulty: preset.difficulty } : {}),
  };
}

export function buildQuizChainQueue(options: {
  readonly categoryId: EngagementCategoryId;
  readonly query: string;
  readonly difficulty?: DifficultyFilter;
  readonly contentSuggestions: readonly EngagementSuggestion[];
  readonly localPresets: readonly SmartQuizPreset[];
  readonly preferredFirst?: QuizChainItem | null;
  readonly count: number;
  readonly allowSearchBackfill?: boolean;
}): readonly QuizChainItem[] {
  const difficulty = options.difficulty ?? 'all';
  const targetCount = Math.max(1, Math.min(MAX_QUIZ_CHAIN_ITEMS, Math.round(options.count)));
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
        matchesCategoryAndSearch(suggestion, options.categoryId, options.query) &&
        matchesDifficultyFilter(suggestion.difficulty, difficulty),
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
      ) ||
      !matchesDifficultyFilter(item.difficulty, difficulty)
    ) {
      continue;
    }
    pushUnique(item);
  }

  // If the user explicitly asked for a multi-quiz chain with a specific category, also backfill
  // with remaining quizzes from that same category even if a narrow search keyword matched < N.
  if (
    options.allowSearchBackfill !== false &&
    targetCount > 1 &&
    pool.length < targetCount &&
    options.query.trim()
  ) {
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
  readonly difficulty?: EngagementDifficulty;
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
    ...(suggestion.difficulty ? { difficulty: suggestion.difficulty } : {}),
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
    ...(preset.difficulty ? { difficulty: preset.difficulty } : {}),
  };
}

export function buildWordChainQueue(options: {
  readonly categoryId: EngagementCategoryId;
  readonly query: string;
  readonly difficulty?: DifficultyFilter;
  readonly contentSuggestions: readonly EngagementSuggestion[];
  readonly localPresets: readonly SmartWordCluePreset[];
  readonly extraItems?: readonly WordChainItem[];
  readonly preferredFirst?: WordChainItem | null;
  readonly count: number;
}): readonly WordChainItem[] {
  const difficulty = options.difficulty ?? 'all';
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

  for (const item of options.extraItems ?? []) {
    if (!matchesDifficultyFilter(item.difficulty, difficulty)) continue;
    pushUnique(item);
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
      ) ||
      !matchesDifficultyFilter(item.difficulty, difficulty)
    ) {
      continue;
    }
    pushUnique(item);
  }

  const wordSuggestions = options.contentSuggestions
    .filter(
      (suggestion) =>
        suggestion.mode === 'WORD_CHALLENGE' &&
        matchesCategoryAndSearch(suggestion, options.categoryId, options.query) &&
        matchesDifficultyFilter(suggestion.difficulty, difficulty),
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
