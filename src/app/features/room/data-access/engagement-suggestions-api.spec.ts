import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { lastValueFrom } from 'rxjs';
import { EngagementSuggestionsApi } from './engagement-suggestions-api';

describe('EngagementSuggestionsApi', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), EngagementSuggestionsApi],
    });
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('fetches English quiz questions and normalizes answers for room activities', async () => {
    const api = TestBed.inject(EngagementSuggestionsApi);
    const http = TestBed.inject(HttpTestingController);
    const responsePromise = lastValueFrom(
      api.get('en', { mode: 'QUIZ_ROUND', categoryId: 'science', quizCount: 10 }),
    );
    const request = http.expectOne(
      'https://opentdb.com/api.php?type=multiple&encode=url3986&category=17&amount=10',
    );

    request.flush({
      response_code: 0,
      results: [
        {
          category: 'Science%20%26%20Nature',
          question: 'Which%20is%20correct%3F',
          correct_answer: 'Right%20answer',
          incorrect_answers: ['Wrong%20one', 'Wrong%20two', 'Wrong%20three'],
        },
      ],
    });

    const { suggestions } = await responsePromise;
    const quiz = suggestions[0];

    expect(suggestions).toHaveLength(1);
    expect(quiz?.mode).toBe('QUIZ_ROUND');
    expect(quiz?.text).toBe('Which is correct?');
    expect(quiz?.options).toHaveLength(4);
    expect(quiz?.options?.[quiz?.answerIndex ?? -1]).toBe('Right answer');
    expect(quiz?.categoryId).toBe('science');
    expect(quiz?.categoryLabel).toBe('Science & Nature');
    expect(suggestions.every((suggestion) => !('sourceUrl' in suggestion))).toBe(true);
    expect(suggestions.every((suggestion) => !('provider' in suggestion))).toBe(true);
  });

  it('does not request external questions for other languages, modes, or unsupported categories', async () => {
    const api = TestBed.inject(EngagementSuggestionsApi);
    const http = TestBed.inject(HttpTestingController);

    await expect(
      lastValueFrom(api.get('es-MX', { mode: 'QUIZ_ROUND', categoryId: 'science' })),
    ).resolves.toEqual({ suggestions: [] });
    await expect(
      lastValueFrom(api.get('en', { mode: 'HOT_SEAT', categoryId: 'science' })),
    ).resolves.toEqual({ suggestions: [] });
    await expect(
      lastValueFrom(api.get('en', { mode: 'QUIZ_ROUND', categoryId: 'daily_life' })),
    ).resolves.toEqual({ suggestions: [] });
    await expect(
      lastValueFrom(api.get('en', { mode: 'QUIZ_ROUND', categoryId: 'all', query: 'jazz' })),
    ).resolves.toEqual({ suggestions: [] });

    http.expectNone(() => true);
  });
});
