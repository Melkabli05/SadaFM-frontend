import { httpErrorInterceptor } from '../http/http-error.interceptor';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '@auth0/auth0-angular';
import { lastValueFrom, from, throwError, type Observable } from 'rxjs';
import { vi } from 'vitest';
import { RoomsApi } from '../../features/rooms/data-access/rooms-api';
import { roomFeedTransport } from '../http/room-feed-transport';
import { SessionExpiryHandler } from '../http/session-expiry';
import { authBearerInterceptor } from './auth-bearer.interceptor';

describe('authenticated HTTP requests', () => {
  const tokenResponse = { access_token: 'test-token', token_type: 'DPoP' };
  const token = vi.fn<(options?: { cacheMode?: string }) => Observable<typeof tokenResponse>>(
    () => from([tokenResponse]),
  );
  const proof = vi.fn(() => from(['proof-1']));
  const requestFor = (url: string) => vi.waitFor(() => TestBed.inject(HttpTestingController).expectOne(url));

  beforeEach(() => {
    token.mockReset().mockReturnValue(from([tokenResponse]));
    proof.mockReset().mockReturnValue(from(['proof-1']));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(
          withInterceptors([httpErrorInterceptor, authBearerInterceptor, roomFeedTransport]),
        ),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            isAuthenticated$: from([true]),
            getAccessTokenSilently: token,
            generateDpopProof: proof,
            logout: () => from([undefined]),
          },
        },
      ],
    });
  });
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('authenticates the room feed and releases the request on unsubscribe', async () => {
    const stream = TestBed.inject(RoomsApi)
      .roomFeed({ activity: vi.fn(), disconnected: vi.fn() })
      .subscribe();
    const request = await requestFor('/api/v1/voice-rooms/feed');
    expect(request.request.headers.get('Authorization')).toBe('DPoP test-token');
    expect(request.request.headers.get('Accept')).toBe('text/event-stream');
    stream.unsubscribe();
    expect(request.cancelled).toBe(true);
  });

  it('delivers a failed authenticated write exactly once', async () => {
    const url = '/api/v1/voice-rooms';
    const result = lastValueFrom(TestBed.inject(HttpClient).post(url, { title: 'Practice' }));
    const request = await requestFor(url);
    expect(request.request.headers.get('Authorization')).toBe('DPoP test-token');
    request.flush({ detail: 'Room limit reached' }, { status: 409, statusText: 'Conflict' });
    await expect(result).rejects.toMatchObject({ status: 409 });
  });

  it('triggers session expiry only after a refreshed DPoP token is rejected', async () => {
    const sessionExpiry = TestBed.inject(SessionExpiryHandler);
    const handleSpy = vi.spyOn(sessionExpiry, 'handle');
    const result = lastValueFrom(TestBed.inject(HttpClient).get('/api/v1/users/me'));
    const rejected = expect(result).rejects.toMatchObject({ status: 401 });
    const request = await requestFor('/api/v1/users/me');
    expect(request.request.headers.get('Authorization')).toBe('DPoP test-token');
    request.flush(null, { status: 401, statusText: 'Unauthorized' });
    const retry = await requestFor('/api/v1/users/me');
    retry.flush(null, { status: 401, statusText: 'Unauthorized' });
    await rejected;
    expect(handleSpy).toHaveBeenCalledTimes(1);
  });

  it('propagates a token acquisition failure before sending the request', async () => {
    token.mockReturnValueOnce(throwError(() => new Error('login required')));
    await expect(lastValueFrom(TestBed.inject(HttpClient).get('/api/v1/users/me'))).rejects.toThrow(
      'login required',
    );
  });

  it('leaves public avatar and external requests anonymous', async () => {
    for (const url of ['/api/v1/users/user-id/avatar/2', 'https://example.org/api/profile']) {
      const result = lastValueFrom(TestBed.inject(HttpClient).get(url));
      const request = TestBed.inject(HttpTestingController).expectOne(url);
      expect(request.request.headers.has('Authorization')).toBe(false);
      request.flush({});
      await result;
    }
    expect(token).not.toHaveBeenCalled();
  });

  it('attaches a fresh DPoP proof and bypasses the service worker for private messaging', async () => {
    const url = '/api/v1/conversations/example';
    const result = lastValueFrom(TestBed.inject(HttpClient).get(url));
    const request = await requestFor(url);
    expect(request.request.headers.get('Authorization')).toBe('DPoP test-token');
    expect(request.request.headers.get('DPoP')).toBe('proof-1');
    expect(request.request.headers.get('ngsw-bypass')).toBe('true');
    expect(request.request.transferCache).toBe(false);
    expect(request.request.cache).toBe('no-store');
    request.flush({});
    await result;
  });

  it('lets DPoP refresh run before the final DM error is normalized', async () => {
    proof.mockReturnValueOnce(from(['proof-1'])).mockReturnValueOnce(from(['proof-2']));
    const url = '/api/v1/dm/conversations/id/messages';
    const result = lastValueFrom(TestBed.inject(HttpClient).post(url, { body: 'hello' }));
    const rejected = expect(result).rejects.toMatchObject({
      status: 429, message: 'Too many requests. Try again shortly.',
    });
    const first = await requestFor(url);
    expect(first.request.headers.get('DPoP')).toBe('proof-1');
    first.flush(null, { status: 401, statusText: 'Unauthorized' });
    const retry = await requestFor(url);
    expect(retry.request.headers.get('DPoP')).toBe('proof-2');
    expect(token.mock.calls[1]?.[0]?.cacheMode).toBe('off');
    retry.flush({ detail: 'Private message body' }, { status: 429, statusText: 'Rate limited' });
    await rejected;
    await expect(result).rejects.not.toHaveProperty('cause');
    expect(token).toHaveBeenCalledTimes(2);
  });

  it('renews a rejected socket proof before forcing an Auth0 token refresh', async () => {
    proof.mockReturnValueOnce(from(['proof-1'])).mockReturnValueOnce(from(['proof-2']));
    const url = '/api/v1/conversations/socket-ticket';
    const result = lastValueFrom(TestBed.inject(HttpClient).post(url, null));
    const first = await requestFor(url);
    expect(first.request.headers.get('DPoP')).toBe('proof-1');
    first.flush(null, { status: 401, statusText: 'Unauthorized' });
    const retry = await requestFor(url);
    expect(retry.request.headers.get('DPoP')).toBe('proof-2');
    expect(token).toHaveBeenCalledTimes(2);
    expect(token.mock.calls.every(([options]) => options?.cacheMode !== 'off')).toBe(true);
    retry.flush({ ticket: 'ticket' });
    await expect(result).resolves.toEqual({ ticket: 'ticket' });
  });
});
