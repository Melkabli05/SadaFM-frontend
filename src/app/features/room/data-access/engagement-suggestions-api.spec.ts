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

  it('fetches browser suggestions and normalizes quiz answers for the room API', async () => {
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
    const sentencePrompt = suggestions.find((suggestion) => suggestion.id.startsWith('sentence-'));
    const articlePrompt = suggestions.find((suggestion) => suggestion.id.startsWith('article-'));
    const wordChallenge = suggestions.find((suggestion) => suggestion.mode === 'WORD_CHALLENGE');

    expect(quiz?.text).toBe('Which is correct?');
    expect(quiz?.options).toHaveLength(4);
    expect(quiz?.options?.[quiz?.answerIndex ?? -1]).toBe('Right answer');
    expect(sentencePrompt?.text).toContain('A short sentence.');
    expect(articlePrompt?.text).toContain('Random Article');
    expect(wordChallenge?.text).toContain('…');
    expect(wordChallenge?.text).not.toContain('Random Article');
    expect(wordChallenge?.answerText).toBe('Random Article');
    expect(suggestions.every((suggestion) => !('sourceUrl' in suggestion))).toBe(true);
    expect(suggestions.every((suggestion) => !('provider' in suggestion))).toBe(true);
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
    expect(suggestions.some((suggestion) => suggestion.mode === 'QUIZ_ROUND')).toBe(false);
    expect(suggestions.find((suggestion) => suggestion.mode === 'HOT_SEAT')?.text).toContain(
      'Conversación',
    );
  });

  it('searches Wikipedia and Open Trivia DB by category, keyword query, and quiz count, returning multiple topics', async () => {
    const api = TestBed.inject(EngagementSuggestionsApi);
    const http = TestBed.inject(HttpTestingController);
    const responsePromise = lastValueFrom(
      api.get('en', { categoryId: 'science', query: 'quantum', quizCount: 10 }),
    );
    const requests = http.match(() => true);

    expect(requests).toHaveLength(3);
    const wikiReq = requests[1]!.request;
    const triviaReq = requests[2]!.request;
    expect(wikiReq.params.get('generator')).toBe('search');
    expect(wikiReq.params.get('gsrsearch')).toBe('quantum');
    expect(wikiReq.params.get('gsrlimit')).toBe('6');
    expect(wikiReq.params.get('exlimit')).toBe('max');
    expect(triviaReq.params.get('category')).toBe('17');
    expect(triviaReq.params.get('amount')).toBe('10');

    requests[0]!.flush({ data: [] });
    requests[1]!.flush({
      query: {
        pages: {
          '101': {
            index: 1,
            title: 'Quantum mechanics',
            extract: 'Quantum mechanics is a fundamental theory in physics.',
          },
          '102': {
            index: 2,
            title: 'Quantum computing',
            extract: 'Quantum computing uses collective properties of quantum states.',
          },
        },
      },
    });
    requests[2]!.flush({
      response_code: 0,
      results: [
        {
          category: 'Science%20%26%20Nature',
          question: 'What%20is%20a%20qubit%3F',
          correct_answer: 'Quantum%20bit',
          incorrect_answers: ['Classical%20byte', 'Photon%20lens', 'Proton%20beam'],
        },
      ],
    });

    const { suggestions } = await responsePromise;
    const wordClues = suggestions.filter((s) => s.mode === 'WORD_CHALLENGE');
    const hotSeats = suggestions.filter((s) => s.mode === 'HOT_SEAT');
    const quizzes = suggestions.filter((s) => s.mode === 'QUIZ_ROUND');

    expect(wordClues.map((w) => w.answerText)).toEqual(['Quantum mechanics', 'Quantum computing']);
    expect(hotSeats).toHaveLength(2);
    expect(wordClues[0]?.categoryId).toBe('science');
    expect(quizzes[0]?.categoryId).toBe('science');
    expect(quizzes[0]?.categoryLabel).toBe('Science & Nature');
  });
});
