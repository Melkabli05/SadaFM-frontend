import {
  HttpClient,
  HttpErrorResponse,
  httpResource,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { lastValueFrom } from 'rxjs';
import { vi } from 'vitest';
import { ApiError, errorMessage, httpErrorInterceptor } from './http-error.interceptor';
import { SessionExpiryHandler } from './session-expiry';
import { GoogleAnalyticsService } from '../services/google-analytics';
import { countryNameFor, languageNameFor } from '../utils/language-codes';

describe('httpErrorInterceptor', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([httpErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    }),
  );
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('does not resolve session-expiry or analytics services for successful requests or expected private failures', async () => {
    const expiryFactory = vi.fn(() => ({ handle: vi.fn() }));
    const analyticsFactory = vi.fn(() => ({ sendEvent: vi.fn() }));
    TestBed.overrideProvider(SessionExpiryHandler, { useFactory: expiryFactory });
    TestBed.overrideProvider(GoogleAnalyticsService, { useFactory: analyticsFactory });
    const http = TestBed.inject(HttpClient);
    const requests = TestBed.inject(HttpTestingController);
    const success = lastValueFrom(http.get('/api/v1/dm/unread-count'));
    requests.expectOne('/api/v1/dm/unread-count').flush({ unreadConversations: 2 });
    await expect(success).resolves.toEqual({ unreadConversations: 2 });

    const failed = lastValueFrom(http.get('/api/v1/dm/conversations'));
    const rejected = expect(failed).rejects.toMatchObject({ status: 503 });
    requests.expectOne('/api/v1/dm/conversations').flush(null, { status: 503, statusText: 'Unavailable' });
    await rejected;
    expect(expiryFactory).not.toHaveBeenCalled();
    expect(analyticsFactory).not.toHaveBeenCalled();

    const publicFailure = lastValueFrom(http.get('/api/v1/users'));
    const publicRejected = expect(publicFailure).rejects.toMatchObject({ status: 503 });
    requests.expectOne('/api/v1/users').flush(null, { status: 503, statusText: 'Unavailable' });
    await publicRejected;
    expect(analyticsFactory).toHaveBeenCalledOnce();
    expect(analyticsFactory.mock.results[0]?.value.sendEvent).toHaveBeenCalledOnce();
    expect(expiryFactory).not.toHaveBeenCalled();
  });

  it('rejects with the normalized problem and preserves the original response', async () => {
    const result = lastValueFrom(TestBed.inject(HttpClient).get('/api/profile'));
    const body = JSON.stringify({
      type: 'urn:SadaFM:user:problem:user-not-found',
      detail: 'User 550e8400-e29b-41d4-a716-446655440000 was not found',
    });
    TestBed.inject(HttpTestingController)
      .expectOne('/api/profile')
      .flush(body, { status: 404, statusText: 'Not Found' });
    await expect(result).rejects.toMatchObject({
      type: 'urn:SadaFM:user:problem:user-not-found',
      message: 'Profile not found.',
      status: 404,
      cause: expect.objectContaining({ error: body, url: '/api/profile' }),
    });
  });

  it.each([
    ['urn:SadaFM:user:problem:username-taken', 409, "The username 'mona' is taken"],
    ['urn:SadaFM:live-communication:problem:stage-full', 409, 'All 8 stage seats are taken'],
    [
      'urn:SadaFM:live-communication:problem:not-room-host',
      403,
      'Only the room host can kick participants',
    ],
    ['urn:SadaFM:user:problem:cannot-follow-self', 422, 'Users cannot follow themselves'],
  ])('passes through backend RFC 9457 detail for %s', async (type, status, detail) => {
    const result = lastValueFrom(TestBed.inject(HttpClient).post('/api/action', {}));
    TestBed.inject(HttpTestingController)
      .expectOne('/api/action')
      .flush({ type, title: 'Error', status, detail }, { status, statusText: 'Error' });
    await expect(result).rejects.toMatchObject({ type, status, message: detail });
  });

  it('exposes a normalized failure through httpResource and recovers on reload', async () => {
    const resource = TestBed.runInInjectionContext(() =>
      httpResource<string[]>(() => '/api/users'),
    );
    const http = TestBed.inject(HttpTestingController);
    TestBed.tick();
    http
      .expectOne('/api/users')
      .flush({ message: 'Invalid search' }, { status: 400, statusText: 'Bad Request' });
    await vi.waitFor(() => expect(resource.status()).toBe('error'));
    expect(resource.error()).toMatchObject({ status: 400, message: 'Invalid search' });

    resource.reload();
    TestBed.tick();
    http.expectOne('/api/users').flush(['person']);
    await vi.waitFor(() => expect(resource.value()).toEqual(['person']));
  });

  it('includes the server retry delay', async () => {
    const result = lastValueFrom(TestBed.inject(HttpClient).get('/api/profile'));
    TestBed.inject(HttpTestingController)
      .expectOne('/api/profile')
      .flush(null, {
        status: 429,
        statusText: 'Too Many Requests',
        headers: { 'Retry-After': '15' },
      });
    await expect(result).rejects.toThrow('Too many tries. Wait 15s');
  });

  it('preserves backend RFC 9457 detail on 429 when Retry-After is absent', async () => {
    const result = lastValueFrom(
      TestBed.inject(HttpClient).post('/api/v1/voice-rooms/1/reactions', {}),
    );
    TestBed.inject(HttpTestingController).expectOne('/api/v1/voice-rooms/1/reactions').flush(
      {
        type: 'urn:SadaFM:live-communication:problem:reacting-too-fast',
        status: 429,
        detail: 'Wait a moment before reacting again',
      },
      { status: 429, statusText: 'Too Many Requests' },
    );
    await expect(result).rejects.toMatchObject({
      status: 429,
      message: 'Wait a moment before reacting again',
    });
  });

  it.each([
    ['error', "Can't reach SadaFM right now"],
    ['timeout', 'Timed out. Try again.'],
  ])('normalizes a network %s', async (event, message) => {
    const result = lastValueFrom(TestBed.inject(HttpClient).get('/api/profile'));
    TestBed.inject(HttpTestingController).expectOne('/api/profile').error(new ProgressEvent(event));
    await expect(result).rejects.toMatchObject({
      status: 0,
      message: expect.stringContaining(message),
      cause: expect.any(HttpErrorResponse),
    });
  });

  it.each([
    [
      'urn:SadaFM:user:problem:no-learning-language',
      422,
      'Add a language you are learning, or say which one to match with (learningLang)',
      'Add a language you’re learning to see matches.',
    ],
    [
      'urn:SadaFM:live-communication:problem:not-a-participant',
      409,
      'User 550e8400-e29b-41d4-a716-446655440000 is not in this room',
      'They left the room.',
    ],
    [
      'urn:SadaFM:live-communication:problem:comment-not-found',
      404,
      "Comment 550e8400-e29b-41d4-a716-446655440000 is not in this room's chat",
      'Message not found.',
    ],
    [
      'urn:SadaFM:live-communication:problem:media-server-unreachable',
      503,
      'LiveKit unreachable while trying to createRoom',
      "Audio isn't available right now. Try again soon.",
    ],
    [
      'urn:SadaFM:live-communication:problem:not-in-room',
      403,
      '550e8400-e29b-41d4-a716-446655440000 has not joined room room-1',
      'You left this room. Rejoin to continue.',
    ],
  ])('sanitizes technical or UUID-bearing detail for %s', async (type, status, detail, expected) => {
    const result = lastValueFrom(TestBed.inject(HttpClient).post('/api/action', {}));
    TestBed.inject(HttpTestingController)
      .expectOne('/api/action')
      .flush({ type, title: 'Error', status, detail }, { status, statusText: 'Error' });
    await expect(result).rejects.toMatchObject({ type, status, message: expected });
  });

  it('normalizes F-09 failures without forwarding private details or response headers', async () => {
    const url = '/api/v1/dm/messages/private-id';
    const result = lastValueFrom(TestBed.inject(HttpClient).patch(url, {}));
    const verification = expect(result).rejects.toMatchObject({
      status: 409, type: 'https://sadafm.com/problems/message-conflict',
      statusText: '', message: 'Something went wrong.',
    });
    TestBed.inject(HttpTestingController).expectOne(url).flush({
      type: 'https://sadafm.com/problems/message-conflict', status: 200,
      detail: 'Private message body', instance: '/api/v1/dm/messages/private-id',
    }, { status: 409, statusText: 'Private details', headers: {
      'Content-Type': 'application/problem+json; charset=utf-8',
      'X-Debug': 'Secret',
    } });
    await verification;
    await expect(result).rejects.toBeInstanceOf(ApiError);
    await expect(result).rejects.not.toHaveProperty('cause');
  });

  it('maps the known DM request-limit code and ignores arbitrary 403 copy', async () => {
    const url = '/api/v1/dm/conversations/id/messages';
    for (const [message, expected] of [
      ['REQUEST_PENDING_LIMIT', 'Wait for this person to accept your message request.'],
      ['User data from the server', 'Messaging unavailable.'],
    ]) {
      const result = lastValueFrom(TestBed.inject(HttpClient).post(url, {}));
      const verification = expect(result).rejects.toMatchObject({ status: 403, message: expected });
      TestBed.inject(HttpTestingController).expectOne(url).flush({ message },
        { status: 403, statusText: 'Forbidden' });
      await verification;
    }
  });

  it('recognizes a safe DM code even with separate, untrusted problem detail', async () => {
    const url = '/api/v1/dm/conversations/id/messages';
    const result = lastValueFrom(TestBed.inject(HttpClient).post(url, {}));
    const verification = expect(result).rejects.toMatchObject({
      status: 403, message: 'Wait for this person to accept your message request.',
    });
    TestBed.inject(HttpTestingController).expectOne(url).flush({
      code: 'REQUEST_PENDING_LIMIT', detail: 'Private backend detail',
    }, { status: 403, statusText: 'Forbidden' });
    await verification;
  });

  it.each([['15', 'Too many tries. Wait 15s.'], ['999999999', 'Too many requests. Try again shortly.']])(
    'uses only a bounded Retry-After value for DM rate limits (%s)',
    async (retryAfter, message) => {
      const url = '/api/v1/dm/conversations/id/messages';
      const result = lastValueFrom(TestBed.inject(HttpClient).post(url, {}));
      const verification = expect(result).rejects.toMatchObject({ status: 429, message });
      TestBed.inject(HttpTestingController).expectOne(url).flush({ detail: 'Private body' },
        { status: 429, statusText: 'Rate limited', headers: { 'Retry-After': retryAfter } });
      await verification;
    },
  );

  it('keeps private DM server failures out of analytics', async () => {
    const analytics = TestBed.inject(GoogleAnalyticsService);
    const sendEvent = vi.spyOn(analytics, 'sendEvent');
    const url = '/api/v1/dm/inbox';
    const result = lastValueFrom(TestBed.inject(HttpClient).get(url));
    const verification = expect(result).rejects.toMatchObject({ status: 503 });
    TestBed.inject(HttpTestingController).expectOne(url).flush(null, { status: 503, statusText: 'Unavailable' });
    await verification;
    await expect(result).rejects.not.toHaveProperty('cause');
    expect(sendEvent).not.toHaveBeenCalled();
  });

  it('triggers session expiry when an authenticated request returns 401', async () => {
    const sessionExpiry = TestBed.inject(SessionExpiryHandler);
    const handleSpy = vi.spyOn(sessionExpiry, 'handle');
    const result = lastValueFrom(
      TestBed.inject(HttpClient).get('/api/v1/users/me', {
        headers: { Authorization: 'Bearer expired-token' },
      }),
    );
    TestBed.inject(HttpTestingController)
      .expectOne('/api/v1/users/me')
      .flush(null, { status: 401, statusText: 'Unauthorized' });
    await expect(result).rejects.toMatchObject({ status: 401 });
    expect(handleSpy).toHaveBeenCalledTimes(1);
  });

  it('reports an offline message when navigator.onLine is false on network error', async () => {
    const onlineSpy = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    try {
      const result = lastValueFrom(TestBed.inject(HttpClient).get('/api/profile'));
      TestBed.inject(HttpTestingController)
        .expectOne('/api/profile')
        .error(new ProgressEvent('error'));
      await expect(result).rejects.toMatchObject({
        status: 0,
        message: "You're offline. Check your connection and try again.",
      });
    } finally {
      onlineSpy.mockRestore();
    }
  });

  it('hides technical SDK and runtime error messages behind friendly fallbacks', () => {
    expect(
      errorMessage(
        new Error(
          "Missing Refresh Token (audience: 'https://api.jtalk.app', scope: 'openid profile email offline_access')",
        ),
        "Couldn't load your profile.",
      ),
    ).toBe('You were signed out. Sign in again.');

    expect(
      errorMessage(new Error('TypeError: Cannot read properties of undefined'), 'Could not save.'),
    ).toBe('Could not save.');
  });
});

describe('Language codes', () => {
  it('maps ISO codes to display names', () => {
    expect(languageNameFor('ar')).toBe('Arabic');
    expect(countryNameFor('JP')).toBe('Japan');
  });
});
