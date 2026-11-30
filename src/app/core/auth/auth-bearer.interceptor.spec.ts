import { httpErrorInterceptor } from '../http/http-error.interceptor';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthService, UseDpopNonceError } from '@auth0/auth0-angular';
import { lastValueFrom, from, throwError } from 'rxjs';
import { vi } from 'vitest';
import { RoomsApi } from '../../features/rooms/data-access/rooms-api';
import { roomFeedTransport } from '../http/room-feed-transport';
import { SessionExpiryHandler } from '../http/session-expiry';
import { authBearerInterceptor, DPOP_NONCE_ID } from './auth-bearer.interceptor';

describe('authenticated HTTP requests', () => {
  const bearerTokenResponse = { access_token: 'test-token', token_type: 'Bearer' };
  const dpopTokenResponse = { access_token: 'dpop-token', token_type: 'DPoP' };
  const token = vi.fn(() => from([bearerTokenResponse]));
  const getDpopNonce = vi.fn((_id: string) => from([undefined]));
  const generateDpopProof = vi.fn(
    (_params: { accessToken: string; method: string; nonce?: string; url: string }) =>
      from(['test-dpop-proof']),
  );
  const setDpopNonce = vi.fn((_nonce: string, _id: string) => from([undefined]));

  /**
   * The interceptor acquires tokens through async Auth0 calls, so the request
   * only reaches the backend after the pending microtasks drain. Wait a
   * macrotask before expecting it.
   */
  const flushMicrotasks = (): Promise<void> =>
    new Promise((resolve) => setTimeout(resolve, 0));

  beforeEach(() => {
    token.mockReset().mockReturnValue(from([bearerTokenResponse]));
    getDpopNonce.mockReset().mockReturnValue(from([undefined]));
    generateDpopProof.mockReset().mockReturnValue(from(['test-dpop-proof']));
    setDpopNonce.mockReset().mockReturnValue(from([undefined]));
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
            getDpopNonce,
            generateDpopProof,
            setDpopNonce,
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
    await flushMicrotasks();
    const request = TestBed.inject(HttpTestingController).expectOne('/api/v1/voice-rooms/feed');
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-token');
    expect(request.request.headers.get('Accept')).toBe('text/event-stream');
    stream.unsubscribe();
    expect(request.cancelled).toBe(true);
  });

  it('delivers a failed authenticated write exactly once', async () => {
    const url = '/api/v1/voice-rooms';
    const result = lastValueFrom(TestBed.inject(HttpClient).post(url, { title: 'Practice' }));
    await flushMicrotasks();
    const request = TestBed.inject(HttpTestingController).expectOne(url);
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-token');
    request.flush({ detail: 'Room limit reached' }, { status: 409, statusText: 'Conflict' });
    await expect(result).rejects.toMatchObject({ status: 409 });
  });

  it('triggers session expiry when a bearer-authenticated request returns 401', async () => {
    const sessionExpiry = TestBed.inject(SessionExpiryHandler);
    const handleSpy = vi.spyOn(sessionExpiry, 'handle');
    const result = lastValueFrom(TestBed.inject(HttpClient).get('/api/v1/users/me'));
    await flushMicrotasks();
    const request = TestBed.inject(HttpTestingController).expectOne('/api/v1/users/me');
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-token');
    request.flush(null, { status: 401, statusText: 'Unauthorized' });
    await expect(result).rejects.toMatchObject({ status: 401 });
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
      await flushMicrotasks();
      const request = TestBed.inject(HttpTestingController).expectOne(url);
      expect(request.request.headers.has('Authorization')).toBe(false);
      request.flush({});
      await result;
    }
    expect(token).not.toHaveBeenCalled();
  });

  it('attaches a DPoP proof when the token is DPoP-bound', async () => {
    token.mockReturnValueOnce(from([dpopTokenResponse]));
    getDpopNonce.mockReturnValueOnce(from(['server-nonce']));
    const result = lastValueFrom(TestBed.inject(HttpClient).get('/api/v1/users/me'));
    await flushMicrotasks();
    const request = TestBed.inject(HttpTestingController).expectOne('/api/v1/users/me');
    expect(request.request.headers.get('Authorization')).toBe('DPoP dpop-token');
    expect(request.request.headers.get('DPoP')).toBe('test-dpop-proof');
    expect(getDpopNonce).toHaveBeenCalledWith(DPOP_NONCE_ID);
    expect(generateDpopProof).toHaveBeenCalledWith(
      expect.objectContaining({
        accessToken: 'dpop-token',
        method: 'GET',
        nonce: 'server-nonce',
      }),
    );
    const proofUrl = generateDpopProof.mock.calls[0][0].url;
    expect(proofUrl.startsWith('http')).toBe(true);
    expect(proofUrl.endsWith('/api/v1/users/me')).toBe(true);
    request.flush({});
    await result;
  });

  it('does not generate a DPoP proof for Bearer tokens', async () => {
    const result = lastValueFrom(TestBed.inject(HttpClient).get('/api/v1/users/me'));
    await flushMicrotasks();
    const request = TestBed.inject(HttpTestingController).expectOne('/api/v1/users/me');
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-token');
    expect(request.request.headers.has('DPoP')).toBe(false);
    expect(getDpopNonce).not.toHaveBeenCalled();
    expect(generateDpopProof).not.toHaveBeenCalled();
    request.flush({});
    await result;
  });

  it('retries once with the fresh nonce when the server rejects the proof', async () => {
    token.mockReturnValue(from([dpopTokenResponse]));
    getDpopNonce
      .mockReturnValueOnce(from([undefined]))
      .mockReturnValueOnce(from(['fresh-nonce']));
    const result = lastValueFrom(TestBed.inject(HttpClient).get('/api/v1/users/me'));
    const http = TestBed.inject(HttpTestingController);
    await flushMicrotasks();
    const first = http.expectOne('/api/v1/users/me');
    expect(first.request.headers.get('Authorization')).toBe('DPoP dpop-token');
    first.flush(
      { error: 'use_dpop_nonce', error_description: 'DPoP proof nonce is stale' },
      { status: 400, statusText: 'Bad Request', headers: { 'DPoP-Nonce': 'fresh-nonce' } },
    );
    await flushMicrotasks();
    const retry = http.expectOne('/api/v1/users/me');
    expect(setDpopNonce).toHaveBeenCalledWith('fresh-nonce', DPOP_NONCE_ID);
    expect(generateDpopProof).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ nonce: 'fresh-nonce' }),
    );
    expect(retry.request.headers.get('Authorization')).toBe('DPoP dpop-token');
    expect(retry.request.headers.get('DPoP')).toBe('test-dpop-proof');
    retry.flush({ id: 'me' });
    await expect(result).resolves.toEqual({ id: 'me' });
  });

  it('gives up after one nonce retry', async () => {
    token.mockReturnValue(from([dpopTokenResponse]));
    const result = lastValueFrom(TestBed.inject(HttpClient).get('/api/v1/users/me'));
    const http = TestBed.inject(HttpTestingController);
    await flushMicrotasks();
    const first = http.expectOne('/api/v1/users/me');
    first.flush(
      { error: 'use_dpop_nonce' },
      { status: 400, statusText: 'Bad Request', headers: { 'DPoP-Nonce': 'fresh-nonce' } },
    );
    await flushMicrotasks();
    const retry = http.expectOne('/api/v1/users/me');
    retry.flush(
      { error: 'use_dpop_nonce' },
      { status: 400, statusText: 'Bad Request', headers: { 'DPoP-Nonce': 'newer-nonce' } },
    );
    await expect(result).rejects.toMatchObject({ status: 400 });
    expect(setDpopNonce).toHaveBeenCalledTimes(1);
    expect(setDpopNonce).toHaveBeenCalledWith('fresh-nonce', DPOP_NONCE_ID);
  });

  it('retries once when token acquisition throws UseDpopNonceError', async () => {
    token
      .mockReturnValueOnce(throwError(() => new UseDpopNonceError('sdk-nonce')))
      .mockReturnValue(from([dpopTokenResponse]));
    const result = lastValueFrom(TestBed.inject(HttpClient).get('/api/v1/users/me'));
    await flushMicrotasks();
    const request = TestBed.inject(HttpTestingController).expectOne('/api/v1/users/me');
    expect(setDpopNonce).toHaveBeenCalledWith('sdk-nonce', DPOP_NONCE_ID);
    expect(request.request.headers.get('Authorization')).toBe('DPoP dpop-token');
    expect(request.request.headers.get('DPoP')).toBe('test-dpop-proof');
    request.flush({ id: 'me' });
    await expect(result).resolves.toEqual({ id: 'me' });
  });
});
