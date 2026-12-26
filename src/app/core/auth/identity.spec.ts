import { httpErrorInterceptor } from '../http/http-error.interceptor';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '@auth0/auth0-angular';
import { from } from 'rxjs';
import { vi } from 'vitest';
import { IdentityStore } from './identity';

describe('IdentityStore profile edits', () => {
  const flushResources = async (): Promise<void> => {
    TestBed.tick();
    await Promise.resolve();
    TestBed.tick();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([httpErrorInterceptor])),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            isLoading$: from([false]),
            isAuthenticated$: from([true]),
            user$: from([null]),
            error$: from([null]),
            logout: () => from([undefined]),
          },
        },
      ],
    });
  });

  it('preserves a regional native language and an empty learning list when editing the bio', async () => {
    const identity = TestBed.inject(IdentityStore);
    const http = TestBed.inject(HttpTestingController);
    const profile = {
      id: 'person',
      username: 'person',
      displayName: 'Person',
      gender: 'MALE' as const,
      nativeLanguage: 'pt-BR',
      nativeLanguages: ['pt-BR'],
      learningLanguages: [],
      createdAt: '2026-01-01T00:00:00Z',
    };
    identity.setProfile({ ...profile, bio: null, avatarUrl: null, countryCode: null });

    let saveResult: { ok: boolean } | undefined;
    identity.saveProfile(
      {
        displayName: 'Person',
        username: 'person',
        nativeLanguage: 'pt',
        gender: 'MALE',
        learningLanguage: null,
        countryCode: null,
        bio: 'Updated bio',
      },
      null,
      (res) => {
        saveResult = res;
      },
    );
    const request = http.expectOne((req) => req.method === 'PATCH' && req.url === '/api/v1/users/me');
    expect(request.request.params.get('utcOffsetMinutes')).toBe(String(-new Date().getTimezoneOffset()));
    expect(request.request.body).toEqual({
      bio: 'Updated bio',
    });
    request.flush({ ...profile, bio: 'Updated bio' });
    expect(saveResult?.ok).toBe(true);
    expect(identity.userDirectory().get('person')?.displayName).toBe('Person');

    identity.updateCachedAvatar('person', '/api/v1/users/person/avatar/42');
    expect(identity.me()?.avatarUrl).toBe('/api/v1/users/person/avatar/42');
    expect(identity.userDirectory().get('person')?.avatarUrl).toBe(
      '/api/v1/users/person/avatar/42',
    );
    http.verify();
  });

  it('starts onboarding only for the user service missing-profile problem', async () => {
    const identity = TestBed.inject(IdentityStore);
    const http = TestBed.inject(HttpTestingController);
    const url = '/api/v1/users/me';
    await flushResources();
    http.expectOne((req) => req.method === 'GET' && req.url === url).flush('Not found', { status: 404, statusText: 'Not Found' });
    await flushResources();
    expect(identity.profileStatus()).toBe('error');

    identity.loadMe();
    await flushResources();
    http
      .expectOne((req) => req.method === 'GET' && req.url === url)
      .flush(
        { type: 'urn:SadaFM:user:problem:user-not-found' },
        { status: 404, statusText: 'Not Found' },
      );
    await flushResources();
    expect(identity.needsOnboarding()).toBe(true);
    http.verify();
  });

  it.each([undefined, null, 'FEMALE', 'MALE'] as const)(
    'does not repeat onboarding for an existing profile with gender %s',
    async (gender) => {
      const identity = TestBed.inject(IdentityStore);
      const http = TestBed.inject(HttpTestingController);
      const url = '/api/v1/users/me';
      await flushResources();
      http.expectOne((req) => req.method === 'GET' && req.url === url).flush({
        id: 'person',
        username: 'person',
        displayName: 'Person',
        nativeLanguage: 'en',
        nativeLanguages: ['en'],
        learningLanguages: [],
        createdAt: '2026-01-01T00:00:00Z',
        ...(gender !== undefined ? { gender } : {}),
      });
      await flushResources();

      expect(identity.profileStatus()).toBe('ready');
      expect(identity.hasProfile()).toBe(true);
      expect(identity.needsOnboarding()).toBe(false);
      expect(identity.me()?.gender).toBe(gender);
      http.verify();
    },
  );

  it('posts optional onboarding details in the existing profile creation request', async () => {
    const identity = TestBed.inject(IdentityStore);
    const http = TestBed.inject(HttpTestingController);
    const url = '/api/v1/users/me';
    await flushResources();
    http.expectOne((req) => req.method === 'GET' && req.url === url).flush(
      { type: 'urn:SadaFM:user:problem:user-not-found' },
      { status: 404, statusText: 'Not Found' },
    );
    await flushResources();
    identity.saveProfile({
      displayName: 'Amina',
      gender: 'FEMALE',
      nativeLanguage: 'ar',
      learningLanguage: null,
      countryCode: 'MA',
      bio: 'I enjoy talking about food.',
      interests: ['COOKING'],
      learningObjectives: ['CONFIDENCE_SPEAKING'],
      availability: [{ dayOfWeek: 6, slot: 'EVENING' }],
      timezone: 'Africa/Casablanca',
    }, null);
    const request = http.expectOne((req) => req.method === 'POST' && req.url === url);
    expect(request.request.body).toEqual({
      displayName: 'Amina',
      gender: 'FEMALE',
      nativeLanguage: 'ar',
      countryCode: 'MA',
      bio: 'I enjoy talking about food.',
      interests: ['COOKING'],
      learningObjectives: ['CONFIDENCE_SPEAKING'],
      availability: [{ dayOfWeek: 6, slot: 'EVENING' }],
      timezone: 'Africa/Casablanca',
    });
    request.flush({
      ...request.request.body,
      id: 'onboard-user',
      username: 'amina',
      nativeLanguages: ['ar'],
      learningLanguages: [],
      createdAt: '2026-12-14T00:00:00Z',
    });
    expect(identity.me()?.interests).toEqual(['COOKING']);
    http.verify();
  });

  it('finishes onboarding with the created profile when its optional photo upload fails', async () => {
    const identity = TestBed.inject(IdentityStore);
    const http = TestBed.inject(HttpTestingController);
    const url = '/api/v1/users/me';
    await flushResources();
    http.expectOne((req) => req.method === 'GET' && req.url === url).flush(
      { type: 'urn:SadaFM:user:problem:user-not-found' },
      { status: 404, statusText: 'Not Found' },
    );
    await flushResources();
    const complete = vi.fn();
    identity.saveProfile(
      { displayName: 'Amina', nativeLanguage: 'ar', gender: 'FEMALE', learningLanguage: null, countryCode: null, bio: '' },
      new Blob(['test-photo'], { type: 'image/jpeg' }),
      complete,
    );
    const saved = {
      id: 'new-1', username: 'amina', displayName: 'Amina', gender: 'FEMALE',
      nativeLanguage: 'ar', nativeLanguages: ['ar'], learningLanguages: [],
      createdAt: '2026-01-01T00:00:00Z',
    };
    http.expectOne((req) => req.method === 'POST' && req.url === url).flush(saved);
    expect(complete).not.toHaveBeenCalled();
    expect(identity.needsOnboarding()).toBe(true);
    http.expectOne({ method: 'PUT', url: url + '/avatar' }).flush(
      {}, { status: 503, statusText: 'Unavailable' },
    );
    expect(complete).toHaveBeenCalledExactlyOnceWith({
      ok: true, profile: saved, avatarUploadFailed: true,
    });
    expect(identity.me()?.username).toBe('amina');
    expect(identity.needsOnboarding()).toBe(false);
    http.verify();
  });

  it('recovers the existing profile when another session completes onboarding first', async () => {
    const identity = TestBed.inject(IdentityStore);
    const http = TestBed.inject(HttpTestingController);
    const url = '/api/v1/users/me';
    await flushResources();
    http
      .expectOne((req) => req.method === 'GET' && req.url === url)
      .flush(
        { type: 'urn:SadaFM:user:problem:user-not-found' },
        { status: 404, statusText: 'Not Found' },
      );
    await flushResources();
    expect(identity.needsOnboarding()).toBe(true);

    let saveResult: { ok: boolean } | undefined;
    identity.saveProfile(
      {
        displayName: 'Person',
        nativeLanguage: 'en',
        gender: 'FEMALE',
        learningLanguage: 'fr',
        countryCode: null,
        bio: '',
      },
      null,
      (res) => {
        saveResult = res;
      },
    );
    const createRequest = http.expectOne((req) => req.method === 'POST' && req.url === url);
    expect(createRequest.request.body).not.toHaveProperty('username');
    createRequest.flush(
      {
        type: 'urn:SadaFM:user:problem:profile-already-exists',
        detail: 'You already have a profile',
      },
      { status: 409, statusText: 'Conflict' },
    );
    expect(saveResult?.ok).toBe(false);
    await flushResources();
    http.expectOne((req) => req.method === 'GET' && req.url === url).flush({
      id: 'person',
      username: 'existing',
      displayName: 'Person',
      nativeLanguage: 'en',
      nativeLanguages: ['en'],
      learningLanguages: [],
      createdAt: '2026-01-01T00:00:00Z',
      socialStats: {
        followerCount: 0,
        followingCount: 0,
        followedByMe: false,
        followsMe: false,
      },
    });
    await flushResources();
    expect(identity.me()?.username).toBe('existing');
    expect(identity.hasProfile()).toBe(true);
    expect(identity.socialStats()?.followerCount).toBe(0);
    http.verify();
  });

  it('reads socialStats from /me, keeps counts during refresh, and preserves them across PATCH saves', async () => {
    const identity = TestBed.inject(IdentityStore);
    const http = TestBed.inject(HttpTestingController);
    const stats = {
      followerCount: 7,
      followingCount: 3,
      followedByMe: false,
      followsMe: false,
    };
    const profile = {
      id: 'first',
      username: 'first',
      displayName: 'First',
      gender: 'FEMALE' as const,
      nativeLanguage: 'en',
      nativeLanguages: ['en'],
      learningLanguages: [],
      createdAt: '2026-01-01T00:00:00Z',
      socialStats: stats,
    };
    await flushResources();
    http.expectOne((req) => req.method === 'GET' && req.url === '/api/v1/users/me').flush(profile);
    await flushResources();
    expect(identity.socialStats()?.followerCount).toBe(7);

    let saveResult: { ok: boolean } | undefined;
    identity.saveProfile(
      {
        displayName: 'First Updated',
        username: 'first',
        nativeLanguage: 'en',
        gender: 'FEMALE',
        learningLanguage: null,
        countryCode: null,
        bio: '',
      },
      null,
      (res) => {
        saveResult = res;
      },
    );
    http.expectOne((req) => req.method === 'PATCH' && req.url === '/api/v1/users/me').flush({
      id: 'first',
      username: 'first',
      displayName: 'First Updated',
      nativeLanguage: 'en',
      nativeLanguages: ['en'],
      learningLanguages: [],
      createdAt: '2026-01-01T00:00:00Z',
    });
    expect(saveResult?.ok).toBe(true);
    expect(identity.socialStats()?.followerCount).toBe(7);

    identity.refreshSocialStats();
    TestBed.tick();
    const refresh = http.expectOne((req) => req.method === 'GET' && req.url === '/api/v1/users/me');
    expect(identity.socialStats()?.followerCount).toBe(7);
    refresh.flush({
      ...profile,
      displayName: 'First Updated',
      socialStats: { ...stats, followerCount: 9 },
    });
    await flushResources();
    expect(identity.socialStats()?.followerCount).toBe(9);
    http.verify();
  });

  it('clears cached profile and user directory on signOut and guards deleteAccount against double submit', () => {
    const identity = TestBed.inject(IdentityStore);
    const http = TestBed.inject(HttpTestingController);
    identity.setProfile({
      id: 'u-1',
      username: 'amina',
      displayName: 'Amina',
      nativeLanguage: 'en',
      nativeLanguages: ['en'],
      learningLanguages: [],
      createdAt: '2026-01-01T00:00:00Z',
    });
    identity.mergeUserSummaries([
      { id: 'u-2', username: 'karim', displayName: 'Karim', nativeLanguage: 'ar' },
    ]);
    expect(identity.userDirectory().size).toBe(2);

    const results: { ok: boolean; error?: string }[] = [];
    identity.deleteAccount((r) => results.push(r));
    identity.deleteAccount((r) => results.push(r));
    expect(results).toEqual([{ ok: false, error: 'Already deleting your account.' }]);

    const req = http.expectOne({ method: 'DELETE', url: '/api/v1/users/me' });
    req.flush(null, { status: 204, statusText: 'No Content' });
    expect(results[1]?.ok).toBe(true);
    expect(identity.me()).toBeNull();
    expect(identity.userDirectory().size).toBe(0);
    http.verify();
  });

  it('automatically retries transient 504 cold-start failures on /me and recovers cleanly', async () => {
    vi.useFakeTimers();
    try {
      const identity = TestBed.inject(IdentityStore);
      const http = TestBed.inject(HttpTestingController);
      const url = '/api/v1/users/me';

      expect(identity.profileStatus()).toBe('loading');
      await flushResources();

      http.expectOne((req) => req.method === 'GET' && req.url === url).flush(null, { status: 504, statusText: 'Gateway Timeout' });
      await flushResources();

      // Stays in loading state while bounded cold-start retry is scheduled.
      expect(identity.meRetrying()).toBe(true);
      expect(identity.profileStatus()).toBe('loading');

      await vi.advanceTimersByTimeAsync(2000);
      await flushResources();

      http.expectOne((req) => req.method === 'GET' && req.url === url).flush({
        id: 'u-retry',
        username: 'mohammed',
        displayName: 'Mohammed',
        nativeLanguage: 'ar',
        nativeLanguages: ['ar'],
        learningLanguages: [{ languageCode: 'en', proficiencyLevel: 'INTERMEDIATE' }],
        createdAt: '2026-01-01T00:00:00Z',
      });
      await flushResources();

      expect(identity.meRetrying()).toBe(false);
      expect(identity.profileStatus()).toBe('ready');
      expect(identity.me()?.displayName).toBe('Mohammed');
      http.verify();
    } finally {
      vi.useRealTimers();
    }
  });

  it('resolveUsers skips cached users by default and force-refreshes batch summaries when requested', async () => {
    const identity = TestBed.inject(IdentityStore);
    const http = TestBed.inject(HttpTestingController);
    await flushResources();
    http.expectOne((req) => req.method === 'GET' && req.url === '/api/v1/users/me').flush({
      id: 'me-1',
      username: 'me',
      displayName: 'Me',
      nativeLanguage: 'en',
      nativeLanguages: ['en'],
      learningLanguages: [],
      createdAt: '2026-01-01T00:00:00Z',
    });

    identity.mergeUserSummaries([
      {
        id: 'actor-2',
        username: 'omar',
        displayName: 'Omar',
        avatarUrl: null,
        nativeLanguage: 'ar',
      },
    ]);

    identity.resolveUsers(['actor-2']);
    http.expectNone('/api/v1/users/batch');

    identity.resolveUsers(['actor-2'], true);
    const req = http.expectOne('/api/v1/users/batch');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ ids: ['actor-2'] });
    req.flush([
      {
        id: 'actor-2',
        username: 'omar',
        displayName: 'Omar',
        avatarUrl: 'https://cdn.example/omar.png',
        nativeLanguage: 'ar',
      },
    ]);

    expect(identity.userDirectory().get('actor-2')?.avatarUrl).toBe(
      'https://cdn.example/omar.png',
    );
    http.verify();
  });

  it('updates followingCount optimistically and polls lightweight /social snapshot on syncSocialStatsSnapshot', async () => {
    const identity = TestBed.inject(IdentityStore);
    const http = TestBed.inject(HttpTestingController);
    await flushResources();
    http.expectOne((req) => req.method === 'GET' && req.url === '/api/v1/users/me').flush({
      id: 'me-1',
      username: 'me',
      displayName: 'Me',
      nativeLanguage: 'en',
      nativeLanguages: ['en'],
      learningLanguages: [],
      createdAt: '2026-01-01T00:00:00Z',
      socialStats: {
        followerCount: 4,
        followingCount: 2,
        followedByMe: false,
        followsMe: false,
      },
    });
    await flushResources();

    identity.adjustFollowingCount(1);
    expect(identity.socialStats()?.followingCount).toBe(3);

    identity.adjustFollowingCount(-10);
    expect(identity.socialStats()?.followingCount).toBe(0);

    identity.syncSocialStatsSnapshot();
    const socialReq = http.expectOne('/api/v1/users/me-1/social');
    expect(socialReq.request.method).toBe('GET');
    socialReq.flush({
      followerCount: 5,
      followingCount: 3,
      followedByMe: false,
      followsMe: false,
    });
    expect(identity.socialStats()?.followerCount).toBe(5);
    expect(identity.socialStats()?.followingCount).toBe(3);
    http.verify();
  });
});
