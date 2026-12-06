import type { EngagementCategoryId } from '../utils/engagement-categories';

export const TRIVIA_CATEGORY_IDS: Readonly<Partial<Record<EngagementCategoryId, number>>> = {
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
};

export function supportsTriviaCategory(categoryId: EngagementCategoryId): boolean {
  return categoryId === 'all' || TRIVIA_CATEGORY_IDS[categoryId] !== undefined;
}
