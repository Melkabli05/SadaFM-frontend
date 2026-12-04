import type { EngagementContentSourceReference } from '../../../shared/models/voice-room.model';
import {
  sourceReferenceForSuggestion,
  type EngagementSuggestion,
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
  | 'food';

export interface EngagementCategoryOption {
  readonly id: EngagementCategoryId;
  readonly label: string;
  readonly icon: string;
  readonly triviaCategoryId: number | null;
  readonly wikipediaKeywords: string;
  readonly localizedWikiTerms?: Readonly<Partial<Record<string, string>>>;
  readonly matchKeywords: readonly string[];
}

export const QUIZ_CHAIN_COUNT_OPTIONS: readonly number[] = [1, 3, 5, 8, 10];
export const WORD_CHAIN_COUNT_OPTIONS: readonly number[] = [1, 3, 5];

export const ENGAGEMENT_CATEGORIES: readonly EngagementCategoryOption[] = [
  {
    id: 'all',
    label: 'All topics',
    icon: 'explore',
    triviaCategoryId: null,
    wikipediaKeywords: '',
    matchKeywords: [],
  },
  {
    id: 'science',
    label: 'Science & Nature',
    icon: 'science',
    triviaCategoryId: 17,
    wikipediaKeywords: 'science physics biology astronomy',
    localizedWikiTerms: {
      es: 'ciencia física biología astronomía',
      fr: 'science physique biologie astronomie',
      de: 'wissenschaft physik biologie astronomie',
      ar: 'علوم فيزياء أحياء فلك',
      pt: 'ciência física biologia astronomia',
      it: 'scienza fisica biologia astronomia',
      ja: '科学 物理 生物 天文',
      ko: '과학 물리 생물 천문학',
      zh: '科学 物理 生物 天文学',
      ru: 'наука физика биология астрономия',
      tr: 'bilim fizik biyoloji astronomi',
    },
    matchKeywords: ['science', 'nature', 'physics', 'biology', 'chemistry', 'astronomy', 'space'],
  },
  {
    id: 'geography',
    label: 'Geography & Travel',
    icon: 'public',
    triviaCategoryId: 22,
    wikipediaKeywords: 'geography country capital landmark',
    localizedWikiTerms: {
      es: 'geografía país capital turismo',
      fr: 'géographie pays capitale voyage',
      de: 'geografie land hauptstadt reisen',
      ar: 'جغرافيا دولة عاصمة سفر',
      pt: 'geografia país capital viagem',
      it: 'geografia paese capitale viaggio',
      ja: '地理 国 首都 旅行',
      ko: '지리 국가 수도 여행',
      zh: '地理 国家 首都 旅游',
      ru: 'география страна столица путешествие',
      tr: 'coğrafya ülke başkent seyahat',
    },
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
    triviaCategoryId: 23,
    wikipediaKeywords: 'history civilization heritage museum',
    localizedWikiTerms: {
      es: 'historia civilización cultura museo',
      fr: 'histoire civilisation patrimoine musée',
      de: 'geschichte zivilisation kultur museum',
      ar: 'تاريخ حضارة ثقافة متحف',
      pt: 'história civilização cultura museu',
      it: 'storia civiltà cultura museo',
      ja: '歴史 文明 文化 博物館',
      ko: '역사 문명 문화 박물관',
      zh: '历史 文明 文化 博物馆',
      ru: 'история цивилизация культура музей',
      tr: 'tarih medeniyet kültür müze',
    },
    matchKeywords: ['history', 'mythology', 'culture', 'heritage', 'ancient', 'empire', 'art'],
  },
  {
    id: 'tech',
    label: 'Technology',
    icon: 'memory',
    triviaCategoryId: 18,
    wikipediaKeywords: 'computing software internet invention',
    localizedWikiTerms: {
      es: 'informática tecnología software internet',
      fr: 'informatique technologie logiciel internet',
      de: 'informatik technologie software internet',
      ar: 'حاسوب تقنية برمجة إنترنت',
      pt: 'computação tecnologia software internet',
      it: 'informatica tecnologia software internet',
      ja: 'コンピュータ 技術 ソフトウェア インターネット',
      ko: '컴퓨터 기술 소프트웨어 인터넷',
      zh: '计算机 技术 软件 互联网',
      ru: 'информатика технология компьютер интернет',
      tr: 'bilgisayar teknoloji yazılım internet',
    },
    matchKeywords: ['computer', 'computers', 'technology', 'software', 'internet', 'coding', 'tech'],
  },
  {
    id: 'film_tv',
    label: 'Film & TV',
    icon: 'movie',
    triviaCategoryId: 11,
    wikipediaKeywords: 'cinema film director television',
    localizedWikiTerms: {
      es: 'cine película director televisión',
      fr: 'cinéma film réalisateur télévision',
      de: 'kino film regisseur fernsehen',
      ar: 'سينما فيلم مخرج تلفزيون',
      pt: 'cinema filme diretor televisão',
      it: 'cinema film regista televisione',
      ja: '映画 監督 テレビ',
      ko: '영화 감독 텔레비전',
      zh: '电影 导演 电视',
      ru: 'кино фильм режиссёр телевидение',
      tr: 'sinema film yönetmen televizyon',
    },
    matchKeywords: ['film', 'television', 'movie', 'cinema', 'series', 'cliffhanger', 'cameo'],
  },
  {
    id: 'music',
    label: 'Music',
    icon: 'music_note',
    triviaCategoryId: 12,
    wikipediaKeywords: 'music instrument composer concert',
    localizedWikiTerms: {
      es: 'música instrumento compositor concierto',
      fr: 'musique instrument compositeur concert',
      de: 'musik instrument komponist konzert',
      ar: 'موسيقى آلة موسيقية ملحن حفلة',
      pt: 'música instrumento compositor concerto',
      it: 'musica strumento compositore concerto',
      ja: '音楽 楽器 作曲家 コンサート',
      ko: '음악 악기 작곡가 콘서트',
      zh: '音乐 乐器 作曲家 音乐会',
      ru: 'музыка инструмент композитор концерт',
      tr: 'müzik enstrüman besteci konser',
    },
    matchKeywords: ['music', 'song', 'album', 'concert', 'instrument', 'encore', 'singer'],
  },
  {
    id: 'books_language',
    label: 'Books & Language',
    icon: 'menu_book',
    triviaCategoryId: 10,
    wikipediaKeywords: 'literature language linguistics novel',
    localizedWikiTerms: {
      es: 'literatura idioma lingüística novela',
      fr: 'littérature langue linguistique roman',
      de: 'literatur sprache linguistik roman',
      ar: 'أدب لغة لسانيات رواية',
      pt: 'literatura idioma linguística romance',
      it: 'letteratura lingua linguistica romanzo',
      ja: '文学 言語 言語学 小説',
      ko: '문학 언어 언어학 소설',
      zh: '文学 语言 语言学 小说',
      ru: 'литература язык лингвистика роман',
      tr: 'edebiyat dil dilbilim roman',
    },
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
    triviaCategoryId: 21,
    wikipediaKeywords: 'sport olympics tournament stadium',
    localizedWikiTerms: {
      es: 'deporte juegos olímpicos torneo estadio',
      fr: 'sport jeux olympiques tournoi stade',
      de: 'sport olympische spiele turnier stadion',
      ar: 'رياضة أولمبياد بطولة ملعب',
      pt: 'esporte olimpíadas torneio estádio',
      it: 'sport olimpiadi torneo stadio',
      ja: 'スポーツ オリンピック 大会 スタジアム',
      ko: '스포츠 올림픽 대회 경기장',
      zh: '体育 奥运会 锦标赛 体育场',
      ru: 'спорт олимпиада турнир стадион',
      tr: 'spor olimpiyat turnuva stadyum',
    },
    matchKeywords: ['sport', 'sports', 'olympics', 'football', 'soccer', 'video games', 'board games'],
  },
  {
    id: 'animals',
    label: 'Animals & Wildlife',
    icon: 'pets',
    triviaCategoryId: 27,
    wikipediaKeywords: 'wildlife mammal bird species',
    localizedWikiTerms: {
      es: 'fauna mamífero ave especie',
      fr: 'faune mammifère oiseau espèce',
      de: 'tierwelt säugetier vogel arten',
      ar: 'حيوانات ثدييات طيور برية',
      pt: 'fauna mamífero ave espécie',
      it: 'fauna mammifero uccello specie',
      ja: '動物 哺乳類 鳥類 野生生物',
      ko: '동물 포유류 조류 야생',
      zh: '动物 哺乳动物 鸟类 野生动物',
      ru: 'животные млекопитающие птицы дикая природа',
      tr: 'hayvan memeli kuş yaban hayatı',
    },
    matchKeywords: ['animal', 'animals', 'wildlife', 'mammal', 'bird', 'species'],
  },
  {
    id: 'food',
    label: 'Food & Everyday',
    icon: 'restaurant',
    triviaCategoryId: 9,
    wikipediaKeywords: 'cuisine gastronomy coffee bakery',
    localizedWikiTerms: {
      es: 'gastronomía cocina café panadería',
      fr: 'gastronomie cuisine café boulangerie',
      de: 'küche gastronomie kaffee bäckerei',
      ar: 'مطبخ طعام قهوة مخبوزات',
      pt: 'culinária gastronomia café padaria',
      it: 'cucina gastronomia caffè pasticceria',
      ja: '料理 グルメ コーヒー パン',
      ko: '음식 요리 커피 베이커리',
      zh: '美食 烹饪 咖啡 面包',
      ru: 'кулинария гастрономия кофе выпечка',
      tr: 'mutfak gastronomi kahve fırın',
    },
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
];

const CATEGORY_BY_ID = new Map<EngagementCategoryId, EngagementCategoryOption>(
  ENGAGEMENT_CATEGORIES.map((category) => [category.id, category]),
);

export function getEngagementCategoryOption(
  categoryId: EngagementCategoryId | string | null | undefined,
): EngagementCategoryOption {
  return (
    CATEGORY_BY_ID.get((categoryId ?? 'all') as EngagementCategoryId) ??
    ENGAGEMENT_CATEGORIES[0]!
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

export function buildWikipediaSearchQuery(
  categoryId: EngagementCategoryId,
  userQuery: string,
  languageCode: string,
): string | null {
  const cleanedUserQuery = userQuery.trim().replace(/\s+/g, ' ');
  if (cleanedUserQuery) {
    return cleanedUserQuery;
  }
  if (categoryId === 'all') {
    return null;
  }
  const category = getEngagementCategoryOption(categoryId);
  const localized = category.localizedWikiTerms?.[languageCode];
  return localized ?? category.wikipediaKeywords;
}

export interface SuggestionQueryContext {
  readonly categoryId: EngagementCategoryId;
  readonly query: string;
  readonly quizCount: number;
}

export function normalizeSuggestionQueryContext(
  ctx?: Partial<SuggestionQueryContext>,
): SuggestionQueryContext {
  const rawCategory = ctx?.categoryId;
  const categoryId: EngagementCategoryId =
    rawCategory && CATEGORY_BY_ID.has(rawCategory) ? rawCategory : 'all';
  const query = (ctx?.query ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);
  const rawCount = ctx?.quizCount ?? 8;
  const quizCount = Math.max(1, Math.min(15, Math.round(rawCount)));
  return { categoryId, query, quizCount };
}

export function suggestionCacheKey(
  languageCode: string,
  ctx?: Partial<SuggestionQueryContext>,
): string {
  const normalized = normalizeSuggestionQueryContext(ctx);
  return `${languageCode}|${normalized.categoryId}|${normalized.query.toLowerCase()}|${normalized.quizCount}`;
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
  return suggestions.filter((suggestion) => matchesCategoryAndSearch(suggestion, categoryId, query));
}

export interface QuizChainItem {
  readonly id: string;
  readonly prompt: string;
  readonly options: readonly string[];
  readonly answerIndex: number;
  readonly categoryId?: EngagementCategoryId;
  readonly categoryLabel?: string;
  readonly source?: EngagementContentSourceReference;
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
    source: sourceReferenceForSuggestion(suggestion),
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
  readonly remoteSuggestions: readonly EngagementSuggestion[];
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

  for (const suggestion of options.remoteSuggestions) {
    if (suggestion.mode !== 'QUIZ_ROUND') continue;
    if (!matchesCategoryAndSearch(suggestion, options.categoryId, options.query)) continue;
    pushUnique(quizChainItemFromSuggestion(suggestion));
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
    for (const suggestion of options.remoteSuggestions) {
      if (suggestion.mode !== 'QUIZ_ROUND') continue;
      if (!matchesCategoryAndSearch(suggestion, options.categoryId, '')) continue;
      pushUnique(quizChainItemFromSuggestion(suggestion));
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
  readonly source?: EngagementContentSourceReference;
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
    source: sourceReferenceForSuggestion(suggestion),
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
  readonly remoteSuggestions: readonly EngagementSuggestion[];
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

  for (const suggestion of options.remoteSuggestions) {
    if (suggestion.mode !== 'WORD_CHALLENGE') continue;
    if (!matchesCategoryAndSearch(suggestion, options.categoryId, options.query)) continue;
    pushUnique(wordChainItemFromSuggestion(suggestion));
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
    for (const suggestion of options.remoteSuggestions) {
      if (suggestion.mode !== 'WORD_CHALLENGE') continue;
      if (!matchesCategoryAndSearch(suggestion, options.categoryId, '')) continue;
      pushUnique(wordChainItemFromSuggestion(suggestion));
    }
  }

  return pool.slice(0, targetCount);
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
