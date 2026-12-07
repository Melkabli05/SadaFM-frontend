import type {
  EngagementSuggestionMode,
  EngagementSuggestion,
} from '../models/engagement-suggestion.model';
import {
  classifyCategoryFromLabel,
  getEngagementCategoryOption,
  inferEngagementDifficulty,
  type EngagementCategoryId,
} from '../utils/engagement-categories';
import { getSmartEngagementSuggestions } from '../utils/room-engagement-suggestions';
import type { RoomTheme } from '../models/room-engagement-suggestions.model';

export interface EngagementEditorialContext {
  readonly roomTitle?: string;
  readonly roomTopic?: string;
  readonly practiseLang?: string;
  readonly categoryId: EngagementCategoryId;
  readonly mode?: EngagementSuggestionMode;
}

const CATEGORY_BY_THEME: Readonly<Partial<Record<RoomTheme, EngagementCategoryId>>> = {
  coffee_food: 'food',
  travel: 'geography',
  culture_slang: 'books_language',
  career_study: 'work_study',
  books_language: 'books_language',
  film_tv: 'film_tv',
  music: 'music',
  technology: 'tech',
  science: 'science',
  history: 'history',
  sports: 'sports',
  animals: 'animals',
  relationships: 'relationships',
  hobbies: 'hobbies',
  wellness: 'wellness',
  daily_life: 'daily_life',
};

export function getEditorialEngagementSuggestions(
  context: EngagementEditorialContext,
): readonly EngagementSuggestion[] {
  const suggestions = getSmartEngagementSuggestions({
    roomTitle: context.roomTitle,
    roomTopic: context.roomTopic,
    practiseLang: context.practiseLang,
    categoryId: context.categoryId,
  });
  const themeCategory = CATEGORY_BY_THEME[suggestions.theme] ?? 'all';
  const categoryId = context.categoryId === 'all' ? themeCategory : context.categoryId;
  const categoryLabel =
    categoryId === 'all' ? undefined : getEngagementCategoryOption(categoryId).label;

  switch (context.mode) {
    case 'HOT_SEAT': {
      const total = suggestions.hotSeatPrompts.length;
      return suggestions.hotSeatPrompts.map((text, index) => ({
        id: `editorial-hot-seat-${suggestions.theme}-${index}`,
        mode: 'HOT_SEAT',
        text,
        difficulty: inferEngagementDifficulty(index, total),
        ...(categoryId !== 'all' ? { categoryId, categoryLabel } : {}),
      }));
    }
    case 'FINISH_SENTENCE': {
      const total = suggestions.finishSentenceStems.length;
      return suggestions.finishSentenceStems.map((text, index) => ({
        id: `editorial-story-${suggestions.theme}-${index}`,
        mode: 'FINISH_SENTENCE',
        text,
        difficulty: inferEngagementDifficulty(index, total),
        ...(categoryId !== 'all' ? { categoryId, categoryLabel } : {}),
      }));
    }
    case 'QUIZ_ROUND':
      return suggestions.quizPresets.map((preset) => {
        const presetCategory = classifyCategoryFromLabel(preset.label);
        return {
          id: preset.id,
          mode: 'QUIZ_ROUND',
          text: preset.question,
          options: preset.options,
          answerIndex: preset.answerIndex,
          ...(preset.difficulty ? { difficulty: preset.difficulty } : {}),
          ...(presetCategory !== 'all' ? { categoryId: presetCategory } : {}),
          categoryLabel: preset.label,
        };
      });
    case 'WORD_CHALLENGE': {
      const total = suggestions.wordCluePresets.length;
      return suggestions.wordCluePresets.map((preset, index) => {
        const presetCategory =
          context.categoryId === 'all'
            ? classifyCategoryFromLabel(preset.category)
            : context.categoryId;
        return {
          id: preset.id,
          mode: 'WORD_CHALLENGE',
          text: preset.clue,
          answerText: preset.answerText,
          difficulty: preset.difficulty ?? inferEngagementDifficulty(index, total),
          ...(presetCategory !== 'all'
            ? {
                categoryId: presetCategory,
                categoryLabel:
                  context.categoryId === 'all'
                    ? preset.category
                    : getEngagementCategoryOption(presetCategory).label,
              }
            : { categoryLabel: preset.category }),
        };
      });
    }
    default:
      return [];
  }
}
