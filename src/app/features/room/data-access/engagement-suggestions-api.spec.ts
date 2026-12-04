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

  it('fetches sources from the browser and normalizes quiz answers for the room API', async () => {
    const api = TestBed.inject(EngagementSuggestionsApi);
    const http = TestBed.inject(HttpTestingController);
    const responsePromise = lastValueFrom(api.get('en'));
    const requests = http.match(() => true);

    expect(requests).toHaveLength(3);
    expect(requests.map((request) => request.request.url)).toEqual([
      'https://api.tatoeba.org/v1/sentences',
      'https://en.wikipedia.org/w/api.php',
      'https://opentdb.com/api.php',
    ]);

    requests[0]!.flush({
      data: [
        {
          id: 123,
          text: 'A short sentence.',
          owner: 'Contributor',
          license: 'CC BY 2.0 FR',
          is_unapproved: false,
        },
      ],
    });
    requests[1]!.flush({
      query: {
        pages: {
          '456': {
            title: 'Random Article',
            extract: 'Random Article is a useful topic described in this article.',
          },
        },
      },
    });
    requests[2]!.flush({
      response_code: 0,
      results: [
        {
          question: 'Which%20is%20correct%3F',
          correct_answer: 'Right%20answer',
          incorrect_answers: ['Wrong%20one', 'Wrong%20two', 'Wrong%20three'],
        },
      ],
    });

    const { suggestions } = await responsePromise;
    const quiz = suggestions.find((suggestion) => suggestion.mode === 'QUIZ_ROUND');
    const sentencePrompt = suggestions.find((suggestion) => suggestion.provider === 'TATOEBA');
    const wikipediaPrompt = suggestions.find((suggestion) => suggestion.provider === 'WIKIPEDIA');
    const wordChallenge = suggestions.find((suggestion) => suggestion.mode === 'WORD_CHALLENGE');

    expect(quiz?.text).toBe('Which is correct?');
    expect(quiz?.options).toHaveLength(4);
    expect(quiz?.options?.[quiz?.answerIndex ?? -1]).toBe('Right answer');
    expect(sentencePrompt?.attribution).toContain('Contributor');
    expect(wikipediaPrompt?.language).toBe('en');
    expect(wordChallenge?.text).toContain('…');
    expect(wordChallenge?.text).not.toContain('Random Article');
    expect(wordChallenge?.answerText).toBe('Random Article');
  });

  it('uses only localized prompt sources outside English rooms', async () => {
    const api = TestBed.inject(EngagementSuggestionsApi);
    const http = TestBed.inject(HttpTestingController);
    const responsePromise = lastValueFrom(api.get('es-MX'));
    const requests = http.match(() => true);

    expect(requests.map((request) => request.request.url)).toEqual([
      'https://api.tatoeba.org/v1/sentences',
      'https://es.wikipedia.org/w/api.php',
    ]);
    requests[0]!.flush({ data: [] });
    requests[1]!.flush({ query: { pages: { '789': { title: 'Conversación' } } } });

    const { suggestions } = await responsePromise;
    expect(suggestions.some((suggestion) => suggestion.provider === 'OPEN_TRIVIA_DB')).toBe(false);
    expect(
      suggestions.find((suggestion) => suggestion.provider === 'WIKIPEDIA')?.sourceUrl,
    ).toContain('es.wikipedia.org');
  });
});
