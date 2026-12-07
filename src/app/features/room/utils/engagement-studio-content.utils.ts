import type { EngagementSuggestion } from '../models/engagement-suggestion.model';
import type { SmartPollPreset } from '../models/room-engagement-suggestions.model';
import type { EngagementCategoryId } from './engagement-categories';
import type { PollPackItem } from '../data-access/game-packs';
import {
  classifyCategoryFromLabel,
  filterSuggestionsByCategoryAndQuery,
  getEngagementCategoryOption,
} from './engagement-categories';
import { ENGAGEMENT_SUGGESTION_RESULT_LIMIT } from './engagement-limits';
import { normalizeShuffleKey } from './engagement-shuffle.utils';
import type { QuizPackLanguageCode } from '../data-access/quiz-packs';

export interface QuizSuggestionCategoryGroup {
  readonly id: EngagementCategoryId;
  readonly categoryId: EngagementCategoryId;
  readonly label: string;
  readonly suggestions: readonly EngagementSuggestion[];
}

export interface QuizPackLanguageOption {
  readonly code: QuizPackLanguageCode;
  readonly label: string;
  readonly shortLabel: string;
}

export const QUIZ_PACK_LANGUAGES: readonly QuizPackLanguageOption[] = [
  { code: 'en', label: 'English', shortLabel: 'EN' },
  { code: 'fr', label: 'Français', shortLabel: 'FR' },
  { code: 'ar', label: 'العربية', shortLabel: 'AR' },
];

const QUIZ_PACK_KEYWORDS: readonly { readonly id: string; readonly terms: readonly string[] }[] = [
  {
    id: 'everyday-english',
    terms: ['english', 'phrase', 'idiom', 'speak', 'fluency', 'vocabulary', 'slang', 'grammar'],
  },
  {
    id: 'food-around-world',
    terms: ['food', 'cook', 'dish', 'kitchen', 'coffee', 'tea', 'eat', 'cuisine', 'dinner'],
  },
  {
    id: 'flag-clues',
    terms: ['flag', 'flags'],
  },
  {
    id: 'landmarks',
    terms: ['travel', 'trip', 'sight', 'landmark', 'monument', 'tokyo', 'paris', 'kyoto', 'visit'],
  },
  {
    id: 'capital-cities',
    terms: ['capital', 'city', 'cities', 'country', 'countries', 'world', 'geography'],
  },
  {
    id: 'everyday-science',
    terms: ['science', 'space', 'planet', 'body', 'nature', 'physics', 'weather'],
  },
];

export function suggestionPreview(
  suggestions: readonly EngagementSuggestion[],
  categoryId: EngagementCategoryId,
  query: string,
  showUpToResultLimitPerCategory = false,
): readonly EngagementSuggestion[] {
  const filtered = filterSuggestionsByCategoryAndQuery(suggestions, categoryId, query);
  if (categoryId !== 'all' || query.trim()) {
    return filtered.slice(0, ENGAGEMENT_SUGGESTION_RESULT_LIMIT);
  }

  const countsByCategory = new Map<EngagementCategoryId, number>();
  return filtered.filter((suggestion) => {
    const resolvedCategory =
      suggestion.categoryId && suggestion.categoryId !== 'all'
        ? suggestion.categoryId
        : classifyCategoryFromLabel(suggestion.categoryLabel ?? suggestion.text);
    const count = countsByCategory.get(resolvedCategory) ?? 0;
    const categoryLimit = showUpToResultLimitPerCategory ? ENGAGEMENT_SUGGESTION_RESULT_LIMIT : 1;
    if (count >= categoryLimit) return false;
    countsByCategory.set(resolvedCategory, count + 1);
    return true;
  });
}

export function groupQuizSuggestions(
  suggestions: readonly EngagementSuggestion[],
): readonly QuizSuggestionCategoryGroup[] {
  const groups = new Map<
    EngagementCategoryId,
    {
      id: EngagementCategoryId;
      categoryId: EngagementCategoryId;
      label: string;
      suggestions: EngagementSuggestion[];
    }
  >();

  for (const suggestion of suggestions) {
    const categoryFallback =
      suggestion.categoryId && suggestion.categoryId !== 'all'
        ? getEngagementCategoryOption(suggestion.categoryId).label
        : 'General';
    const categoryId =
      suggestion.categoryId && suggestion.categoryId !== 'all'
        ? suggestion.categoryId
        : classifyCategoryFromLabel(suggestion.categoryLabel ?? suggestion.text);
    const label =
      categoryId === 'all'
        ? suggestion.categoryLabel?.trim() || categoryFallback
        : getEngagementCategoryOption(categoryId).label;
    const group = groups.get(categoryId);
    if (group) {
      group.suggestions.push(suggestion);
    } else {
      groups.set(categoryId, { id: categoryId, categoryId, label, suggestions: [suggestion] });
    }
  }

  return [...groups.values()];
}

export function twoTruthsShuffleKey(statements: readonly string[]): string {
  return statements.map(normalizeShuffleKey).sort().join('|');
}

export function pollShuffleKey(
  item: Pick<PollPackItem | SmartPollPreset, 'question' | 'optionA' | 'optionB'>,
): string {
  const options = [item.optionA, item.optionB].map(normalizeShuffleKey).sort();
  return `${normalizeShuffleKey(item.question)}|${options.join('|')}`;
}

export function suggestQuizPackForRoom(
  roomTitle: string,
  roomTopic: string,
  practiseLang: string,
): string | null {
  const haystack = `${roomTitle} ${roomTopic} ${practiseLang}`.toLowerCase();
  for (const candidate of QUIZ_PACK_KEYWORDS) {
    if (candidate.terms.some((term) => haystack.includes(term))) {
      return candidate.id;
    }
  }
  return null;
}
