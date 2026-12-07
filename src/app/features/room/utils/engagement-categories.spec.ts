import { describe, expect, it } from 'vitest';
import { ENGAGEMENT_CATEGORIES, getEngagementCategoryOption } from './engagement-categories';

describe('getEngagementCategoryOption', () => {
  it('returns the matching category and falls back for unknown ids', () => {
    expect(getEngagementCategoryOption('science').id).toBe('science');
    expect(getEngagementCategoryOption('unknown').id).toBe(ENGAGEMENT_CATEGORIES[0].id);
  });
});
