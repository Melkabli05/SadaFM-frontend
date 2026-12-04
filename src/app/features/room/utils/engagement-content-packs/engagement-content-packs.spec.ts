import { describe, expect, it } from 'vitest';
import { firstValueFrom } from 'rxjs';
import { EngagementContentCatalog } from '../../data-access/engagement-content-catalog';
import { ENGAGEMENT_CATEGORY_DEFINITIONS } from './category-definitions';

const modes = [
  'HOT_SEAT',
  'TWO_TRUTHS',
  'QUIZ_ROUND',
  'WORD_CHALLENGE',
  'FINISH_SENTENCE',
] as const;
const locales = ['en', 'fr', 'ar'] as const;

describe('engagement content packs', () => {
  it('contains twenty localized suggestions for every game and category', async () => {
    const catalog = new EngagementContentCatalog();
    for (const locale of locales) {
      for (const category of ENGAGEMENT_CATEGORY_DEFINITIONS) {
        for (const mode of modes) {
          const response = await firstValueFrom(
            catalog.get(locale, { categoryId: category.id, mode }),
          );
          expect(response.suggestions, `${locale}/${category.id}/${mode}`).toHaveLength(20);
          expect(new Set(response.suggestions.map((item) => item.id)).size).toBe(20);
          expect(
            new Set(response.suggestions.map((item) => item.text)).size,
            `${locale}/${category.id}/${mode} unique text`,
          ).toBe(20);
          if (mode === 'WORD_CHALLENGE') {
            expect(
              new Set(response.suggestions.map((item) => item.answerText)).size,
              `${locale}/${category.id}/${mode} unique answers`,
            ).toBe(20);
          }
          expect(response.suggestions.every((item) => item.text.trim().length > 0)).toBe(true);
        }
      }
    }
  });

  it('includes complete answer data for quizzes and two truths', async () => {
    const catalog = new EngagementContentCatalog();
    for (const locale of locales) {
      const [quizResponse, truthsResponse] = await Promise.all([
        firstValueFrom(catalog.get(locale, { categoryId: 'all', mode: 'QUIZ_ROUND' })),
        firstValueFrom(catalog.get(locale, { categoryId: 'all', mode: 'TWO_TRUTHS' })),
      ]);
      const quizzes = quizResponse.suggestions;
      const truths = truthsResponse.suggestions;

      expect(
        quizzes.every(
          (quiz) =>
            quiz.options?.length === 4 &&
            quiz.answerIndex !== undefined &&
            quiz.answerIndex >= 0 &&
            quiz.answerIndex < 4,
        ),
      ).toBe(true);
      expect(
        truths.every(
          (round) =>
            round.statements?.length === 3 &&
            round.oddIndex !== undefined &&
            round.oddIndex >= 0 &&
            round.oddIndex < 3,
        ),
      ).toBe(true);
    }
  });

  it('serves category and search results from the local catalog', async () => {
    const catalog = new EngagementContentCatalog();
    const response = await firstValueFrom(
      catalog.get('fr', { categoryId: 'food', query: 'encas' }),
    );

    expect(response.suggestions.length).toBeGreaterThanOrEqual(4);
    expect(
      response.suggestions.find((suggestion) => suggestion.mode === 'WORD_CHALLENGE'),
    ).toMatchObject({
      id: 'fr-food-word_challenge-1',
      mode: 'WORD_CHALLENGE',
      answerText: 'encas',
    });
  });
});
