import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { lastValueFrom } from 'rxjs';
import { EngagementTopicSearchApi } from './engagement-topic-search-api';

describe('EngagementTopicSearchApi HTTP contract', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), EngagementTopicSearchApi],
    });
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('searches topic suggestions with the expected query and maps results in app format', async () => {
    const api = TestBed.inject(EngagementTopicSearchApi);
    const http = TestBed.inject(HttpTestingController);
    const suggestionsPromise = lastValueFrom(
      api.search('en', { mode: 'HOT_SEAT', categoryId: 'geography', query: 'Kyoto' }),
    );
    const request = http.expectOne(
      (candidate) => candidate.url === 'https://en.wikipedia.org/w/api.php',
    );

    expect(request.request.method).toBe('GET');
    expect(request.request.body).toBeNull();
    expect(request.request.params.get('action')).toBe('query');
    expect(request.request.params.get('generator')).toBe('search');
    expect(request.request.params.get('gsrsearch')).toBe('Kyoto');
    expect(request.request.params.get('gsrnamespace')).toBe('0');
    expect(request.request.params.get('gsrlimit')).toBe('6');
    expect(request.request.params.get('prop')).toBe('extracts');
    expect(request.request.params.get('exintro')).toBe('1');
    expect(request.request.params.get('exchars')).toBe('400');
    expect(request.request.params.get('explaintext')).toBe('1');
    expect(request.request.params.get('format')).toBe('json');
    expect(request.request.params.get('origin')).toBe('*');

    request.flush({
      query: {
        pages: {
          '42': {
            index: 1,
            title: 'Kyoto',
            extract: 'Kyoto is a city in Japan, known for its temples and gardens.',
          },
        },
      },
    });

    const suggestions = await suggestionsPromise;
    expect(suggestions).toHaveLength(2);
    expect(suggestions[0]?.text).toContain('Kyoto');
    expect(suggestions[0]?.categoryId).toBe('geography');
    expect(suggestions.every((suggestion) => !('sourceUrl' in suggestion))).toBe(true);
    expect(suggestions.every((suggestion) => !('provider' in suggestion))).toBe(true);
  });

  it('skips requests for unsupported languages, modes, and empty queries', async () => {
    const api = TestBed.inject(EngagementTopicSearchApi);
    const http = TestBed.inject(HttpTestingController);

    await expect(
      lastValueFrom(api.search('fr', { mode: 'HOT_SEAT', query: 'Kyoto' })),
    ).resolves.toEqual([]);
    await expect(
      lastValueFrom(api.search('en', { mode: 'QUIZ_ROUND', query: 'Kyoto' })),
    ).resolves.toEqual([]);
    await expect(
      lastValueFrom(api.search('en', { mode: 'HOT_SEAT', query: '  ' })),
    ).resolves.toEqual([]);
    http.expectNone(() => true);
  });
});
