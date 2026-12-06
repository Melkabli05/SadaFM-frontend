import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { lastValueFrom, of } from 'rxjs';
import type { EngagementSuggestion } from '../models/engagement-suggestion.model';
import { EngagementContentCatalog } from './engagement-content-catalog';
import { EngagementSuggestionsApi } from './engagement-suggestions-api';
import { EngagementTopicSearchApi } from './engagement-topic-search-api';

describe('EngagementContentCatalog', () => {
  let suggestions: readonly EngagementSuggestion[];

  beforeEach(() => {
    suggestions = (['science', 'geography'] as const).flatMap((categoryId) =>
      Array.from({ length: 24 }, (_, index) => ({
        id: `${categoryId}-quiz-${index}`,
        mode: 'QUIZ_ROUND' as const,
        text: `${categoryId} question ${index + 1}`,
        options: ['A', 'B', 'C', 'D'],
        answerIndex: 0,
        categoryId,
        categoryLabel: categoryId === 'science' ? 'Science & Nature' : 'Geography & Travel',
      })),
    );

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: EngagementSuggestionsApi,
          useValue: { get: () => of({ suggestions }) },
        },
        {
          provide: EngagementTopicSearchApi,
          useValue: { search: () => of([]) },
        },
      ],
    });
  });

  it('keeps the full quiz pool for All topics so each category can fill its own result limit', async () => {
    const response = await lastValueFrom(
      TestBed.inject(EngagementContentCatalog).get('en', {
        categoryId: 'all',
        mode: 'QUIZ_ROUND',
      }),
    );

    expect(
      response.suggestions.filter((item) => item.categoryId === 'science').length,
    ).toBeGreaterThanOrEqual(24);
    expect(
      response.suggestions.filter((item) => item.categoryId === 'geography').length,
    ).toBeGreaterThanOrEqual(24);
  });

  it('limits a selected category to the shared result limit', async () => {
    const response = await lastValueFrom(
      TestBed.inject(EngagementContentCatalog).get('en', {
        categoryId: 'science',
        mode: 'QUIZ_ROUND',
      }),
    );

    expect(response.suggestions).toHaveLength(20);
    expect(response.suggestions.every((item) => item.categoryId === 'science')).toBe(true);
  });
});
