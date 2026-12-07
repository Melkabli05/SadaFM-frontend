import type { EngagementSuggestion } from '../models/engagement-suggestion.model';
import {
  groupQuizSuggestions,
  pollShuffleKey,
  QUIZ_PACK_LANGUAGES,
  suggestionPreview,
  suggestQuizPackForRoom,
  twoTruthsShuffleKey,
} from './engagement-studio-content.utils';

function quizSuggestion(
  id: string,
  categoryId: EngagementSuggestion['categoryId'],
  categoryLabel: string,
): EngagementSuggestion {
  return {
    id,
    mode: 'QUIZ_ROUND',
    text: `${categoryLabel} question ${id}`,
    categoryId,
    categoryLabel,
    options: ['A', 'B', 'C', 'D'],
    answerIndex: 0,
  };
}

describe('engagement-studio-content.utils', () => {
  it('shows a compact sample by default and up to the shared limit when expanded', () => {
    const suggestions = [
      ...Array.from({ length: 55 }, (_, index) =>
        quizSuggestion(`science-${index}`, 'science', 'Science & Nature'),
      ),
      quizSuggestion('food-1', 'food', 'Food & Everyday'),
    ];

    expect(suggestionPreview(suggestions, 'all', '')).toHaveLength(2);
    expect(suggestionPreview(suggestions, 'all', '', true)).toHaveLength(51);
    expect(suggestionPreview(suggestions, 'science', '')).toHaveLength(50);
  });

  it('groups quiz suggestions in their first-seen category order', () => {
    const groups = groupQuizSuggestions([
      quizSuggestion('geo-1', 'geography', 'Geography'),
      quizSuggestion('history-1', 'all', 'History & Culture'),
      quizSuggestion('geo-2', 'geography', 'Geography'),
    ]);

    expect(groups.map(({ id, label, suggestions: items }) => [id, label, items.length])).toEqual([
      ['geography', 'Geography & Travel', 2],
      ['history', 'History & Culture', 1],
    ]);
  });

  it('normalizes truth and poll keys without treating reordered items as new', () => {
    expect(twoTruthsShuffleKey([' “Coffee” ', 'Tea', 'Water'])).toBe(
      twoTruthsShuffleKey(['Water', 'tea', '"coffee"']),
    );
    expect(pollShuffleKey({ question: ' Morning? ', optionA: 'Early', optionB: ' Late ' })).toBe(
      pollShuffleKey({ question: 'morning?', optionA: 'late', optionB: 'early' }),
    );
  });

  it('suggests a relevant ready-made pack and exposes the supported language choices', () => {
    expect(suggestQuizPackForRoom('Kyoto travel stories', '', '')).toBe('landmarks');
    expect(suggestQuizPackForRoom('Open chat', '', '')).toBeNull();
    expect(QUIZ_PACK_LANGUAGES.map(({ code }) => code)).toEqual(['en', 'fr', 'ar']);
  });
});
