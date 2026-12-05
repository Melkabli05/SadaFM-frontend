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
const MODES: readonly EngagementSuggestionMode[] = ['TWO_TRUTHS'];
const PACK_LOADERS: Readonly<Partial<Record<EngagementSuggestionMode, PackLoader>>> = {
  TWO_TRUTHS: () => import('./two-truths').then((module) => module.TWO_TRUTHS_PACKS),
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
  const modes = mode ? (mode === 'TWO_TRUTHS' ? [mode] : []) : MODES;
  if (modes.length === 0) return [];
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
  const loader = PACK_LOADERS[mode];
  if (!loader) return Promise.resolve([]);
  const pending = loader();
  PACKS_BY_MODE.set(mode, pending);
  return pending;
}
