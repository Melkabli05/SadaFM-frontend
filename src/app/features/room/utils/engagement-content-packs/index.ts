import type {
  EngagementSuggestion,
  EngagementSuggestionMode,
} from '../../models/engagement-suggestion.model';
import { ENGAGEMENT_CATEGORIES, type EngagementCategoryId } from '../engagement-categories';
import type { GameCategoryContentPack } from './types';
import type { EngagementLocale } from './category-definitions';

type PackCategoryId = Exclude<EngagementCategoryId, 'all'>;
type PackLoader = () => Promise<readonly GameCategoryContentPack[]>;

const CATEGORY_IDS = ENGAGEMENT_CATEGORIES.flatMap((category) =>
  category.id === 'all' ? [] : [category.id],
);
const MODES: readonly EngagementSuggestionMode[] = [
  'HOT_SEAT',
  'TWO_TRUTHS',
  'QUIZ_ROUND',
  'WORD_CHALLENGE',
  'FINISH_SENTENCE',
];
const PACK_LOADERS: Readonly<Record<EngagementSuggestionMode, PackLoader>> = {
  HOT_SEAT: () => import('./hot-seat').then((module) => module.HOT_SEAT_PACKS),
  TWO_TRUTHS: () => import('./two-truths').then((module) => module.TWO_TRUTHS_PACKS),
  QUIZ_ROUND: () => import('./quick-quiz').then((module) => module.QUICK_QUIZ_PACKS),
  WORD_CHALLENGE: () => import('./word-clue').then((module) => module.WORD_CHALLENGE_PACKS),
  FINISH_SENTENCE: () => import('./story-chain').then((module) => module.STORY_CHAIN_PACKS),
};
const PACKS_BY_MODE = new Map<
  EngagementSuggestionMode,
  Promise<readonly GameCategoryContentPack[]>
>();
const SUGGESTIONS_BY_PACK = new Map<string, readonly EngagementSuggestion[]>();

export async function engagementSuggestionsForLanguage(
  language: string,
  mode: EngagementSuggestionMode | undefined,
  categoryId: EngagementCategoryId,
): Promise<readonly EngagementSuggestion[]> {
  const locale = localeForLanguage(language);
  const modes = mode ? [mode] : MODES;
  const categories: readonly PackCategoryId[] = categoryId === 'all' ? CATEGORY_IDS : [categoryId];

  const suggestions = await Promise.all(
    modes.flatMap((selectedMode) =>
      categories.map((selectedCategory) =>
        suggestionsForPack(locale, selectedMode, selectedCategory),
      ),
    ),
  );

  return suggestions.flat();
}

export function localeForLanguage(language: string): EngagementLocale {
  const normalized = language.trim().toLowerCase();
  if (normalized.startsWith('arab') || normalized.startsWith('ar-') || normalized === 'ar') {
    return 'ar';
  }
  if (normalized.startsWith('fren') || normalized.startsWith('fr-') || normalized === 'fr') {
    return 'fr';
  }
  return 'en';
}

async function suggestionsForPack(
  locale: EngagementLocale,
  mode: EngagementSuggestionMode,
  categoryId: PackCategoryId,
): Promise<readonly EngagementSuggestion[]> {
  const key = `${locale}:${mode}:${categoryId}`;
  const cached = SUGGESTIONS_BY_PACK.get(key);
  if (cached) return cached;

  const packs = await (PACKS_BY_MODE.get(mode) ?? loadModePacks(mode));
  const pack = packs.find((item) => item.categoryId === categoryId);
  const suggestions = pack?.suggestionsFor(locale) ?? [];
  SUGGESTIONS_BY_PACK.set(key, suggestions);
  return suggestions;
}

function loadModePacks(
  mode: EngagementSuggestionMode,
): Promise<readonly GameCategoryContentPack[]> {
  const pending = PACK_LOADERS[mode]();
  PACKS_BY_MODE.set(mode, pending);
  return pending;
}
