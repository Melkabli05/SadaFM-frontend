import { describe, expect, it } from 'vitest';
import { ENGAGEMENT_CATEGORY_DEFINITIONS } from './category-definitions';
import { engagementSuggestionsForLanguage } from './index';
const locales = ['en', 'fr', 'ar'] as const;

describe('engagement content packs', () => {
  it('retains localized two-truth starters by category', async () => {
    for (const locale of locales) {
      for (const category of ENGAGEMENT_CATEGORY_DEFINITIONS) {
        const suggestions = await engagementSuggestionsForLanguage(
          locale,
          'TWO_TRUTHS',
          category.id,
        );
        expect(suggestions, `${locale}/${category.id}`).toHaveLength(20);
        expect(new Set(suggestions.map((item) => item.text)).size).toBe(20);
        expect(
          suggestions.every((item) => item.statements?.length === 3 && item.oddIndex !== undefined),
        ).toBe(true);
      }
    }
  });
});
