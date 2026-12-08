import { httpErrorInterceptor } from '../http/http-error.interceptor';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '@auth0/auth0-angular';
import { lastValueFrom, from, throwError } from 'rxjs';
import { vi } from 'vitest';
import { RoomsApi } from '../../features/rooms/data-access/rooms-api';
import { API_BASE_URL } from '../http/api-base-url.token';
import { roomFeedTransport } from '../http/room-feed-transport';
import { SessionExpiryHandler } from '../http/session-expiry';
import { authBearerInterceptor } from './auth-bearer.interceptor';

describe('authenticated HTTP requests', () => {
  const token = vi.fn(() => from(['test-token']));

  beforeEach(() => {
    token.mockReset().mockReturnValue(from(['test-token']));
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
            logout: () => from([undefined]),
          },
        },
      ],
    });
  });
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('authenticates the room feed and releases the request on unsubscribe', () => {
    const stream = TestBed.inject(RoomsApi)
      .roomFeed({ activity: vi.fn(), disconnected: vi.fn() })
      .subscribe();
    const request = TestBed.inject(HttpTestingController).expectOne('/api/v1/voice-rooms/feed');
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-token');
    expect(request.request.headers.get('Accept')).toBe('text/event-stream');
    stream.unsubscribe();
    expect(request.cancelled).toBe(true);
  });

  it('delivers a failed authenticated write exactly once', async () => {
    const url = '/api/v1/voice-rooms';
    const result = lastValueFrom(TestBed.inject(HttpClient).post(url, { title: 'Practice' }));
    const request = TestBed.inject(HttpTestingController).expectOne(url);
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-token');
    request.flush({ detail: 'Room limit reached' }, { status: 409, statusText: 'Conflict' });
    await expect(result).rejects.toMatchObject({ status: 409 });
  });

  it('triggers session expiry when a bearer-authenticated request returns 401', async () => {
    const sessionExpiry = TestBed.inject(SessionExpiryHandler);
    const handleSpy = vi.spyOn(sessionExpiry, 'handle');
    const result = lastValueFrom(TestBed.inject(HttpClient).get('/api/v1/users/me'));
    const request = TestBed.inject(HttpTestingController).expectOne('/api/v1/users/me');
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-token');
    request.flush(null, { status: 401, statusText: 'Unauthorized' });
    await expect(result).rejects.toMatchObject({ status: 401 });
    expect(handleSpy).toHaveBeenCalledTimes(1);
  });

  it('attaches bearer auth to absolute API URLs and leaves nearby external paths anonymous', async () => {
    TestBed.overrideProvider(API_BASE_URL, { useValue: 'https://sadafm.com/api' });
    const apiUrl = 'https://sadafm.com/api/v1/users/me';
    const result = lastValueFrom(TestBed.inject(HttpClient).get(apiUrl));
    const request = TestBed.inject(HttpTestingController).expectOne(apiUrl);
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-token');
    request.flush({});
    await result;

    const externalUrl = 'https://sadafm.com/api-elsewhere/v1/users/me';
    const externalResult = lastValueFrom(TestBed.inject(HttpClient).get(externalUrl));
    const externalRequest = TestBed.inject(HttpTestingController).expectOne(externalUrl);
    expect(externalRequest.request.headers.has('Authorization')).toBe(false);
    externalRequest.flush({});
    await externalResult;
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

  it('attaches Bearer auth without DPoP headers for notification endpoints', async () => {
    const result = lastValueFrom(TestBed.inject(HttpClient).get('/api/v1/notifications?size=20'));
    const request = TestBed.inject(HttpTestingController).expectOne(
      '/api/v1/notifications?size=20',
    );
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-token');
    expect(request.request.headers.has('DPoP')).toBe(false);
    request.flush({ content: [] });
    await result;
  });
});
