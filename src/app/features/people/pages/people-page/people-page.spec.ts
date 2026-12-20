import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';
import type { DiscoveredUserResponse } from '../../../../core/auth/auth.models';
import { provideNoopAuthForTests } from '../../../../core/auth/auth.providers';
import { IdentityStore } from '../../../../core/auth/identity';
import { httpErrorInterceptor } from '../../../../core/http/http-error.interceptor';
import { ToastNotifier } from '../../../../core/services/toast-notifier';
import { PROFILE_ROUTES } from '../../../profile/profile.routes';
import { ProfileConnectionsPage } from '../../../profile/pages/profile-connections-page/profile-connections-page';
import { PeopleFacade } from '../../store/people.facade';
import { PeopleStore } from '../../store/people.store';
import { PeoplePage } from './people-page';

function signedInIdentity() {
  return {
    isAuthenticated: () => true,
    userId: signal(null),
    me: signal(null),
    userDirectory: signal(new Map()),
    mergeUserSummaries: vi.fn(),
    refreshSocialStats: vi.fn(),
  };
}

describe('PeoplePage', () => {
  const toastSpy = { show: vi.fn() };

  beforeEach(async () => {
    toastSpy.show.mockReset();
    await TestBed.configureTestingModule({
      imports: [PeoplePage],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(withInterceptors([httpErrorInterceptor])),
        provideHttpClientTesting(),
        provideNoopAuthForTests(),
        PeopleStore,
        PeopleFacade,
        provideRouter([
          { path: 'people', component: PeoplePage },
          { path: 'profile', children: PROFILE_ROUTES },
        ]),
        { provide: ToastNotifier, useValue: toastSpy },
      ],
    }).compileComponents();
  });

  it('should render people directory search input and delegate follow toggle to PeopleFacade', async () => {
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/people', PeoplePage);
    const person: DiscoveredUserResponse = {
      id: 'u-1',
      displayName: 'Amira',
      username: 'amira',
      avatarUrl: null,
      nativeLanguage: 'ar',
      followedByMe: false,
    };

    const toggleSpy = vi.spyOn(page.facade, 'toggleFollow');
    harness.detectChanges();

    expect(harness.routeNativeElement?.querySelector('input[type="search"]')).toBeTruthy();

    page.facade.toggleFollow(person);
    expect(toggleSpy).toHaveBeenCalledWith(person);
  });

  it('returns to People when Connections was opened from People', async () => {
    const harness = await RouterTestingHarness.create();
    const router = TestBed.inject(Router);
    const page = await harness.navigateByUrl('/people', PeoplePage);
    page.facade.openConnections();
    await vi.waitFor(() => {
      const url = router.parseUrl(router.url);
      expect(url.root.children['primary']?.segments.map((segment) => segment.path)).toEqual([
        'profile',
        'connections',
      ]);
      expect(url.queryParamMap.get('from')).toBe('people');
    });
    const connections = await harness.navigateByUrl(router.url, ProfileConnectionsPage);
    expect(connections.backLabel()).toBe('People');
    connections.backToOrigin();
    await vi.waitFor(() => expect(router.url).toBe('/people'));

    const direct = await harness.navigateByUrl('/profile/connections', ProfileConnectionsPage);
    expect(direct.backLabel()).toBe('Profile');
  });

  it('hydrates search query from ?q= and syncs query changes to the URL', async () => {
    const harness = await RouterTestingHarness.create();
    const router = TestBed.inject(Router);
    const page = await harness.navigateByUrl('/people?q=amira', PeoplePage);

    expect(page.facade.query()).toBe('amira');

    page.facade.setQuery('kenji');
    await vi.waitFor(() => expect(router.url).toBe('/people?q=kenji'));
  });

  it('separates recommendations from explore search and keeps the selected view shareable', async () => {
    const harness = await RouterTestingHarness.create();
    const router = TestBed.inject(Router);
    const page = await harness.navigateByUrl('/people', PeoplePage);

    expect(page.facade.view()).toBe('for-you');
    page.facade.selectView('explore');
    await vi.waitFor(() => expect(router.url).toBe('/people?view=explore'));
    expect(page.facade.status()).toBe('idle');
    expect(page.facade.people()).toEqual([]);

    page.facade.setQuery('amira');
    await vi.waitFor(() => expect(router.url).toBe('/people?q=amira'));
    expect(page.facade.view()).toBe('explore');

    page.facade.selectView('for-you');
    await vi.waitFor(() => expect(router.url).toBe('/people'));
    expect(page.facade.view()).toBe('for-you');

    page.facade.selectView('explore');
    await vi.waitFor(() => expect(router.url).toBe('/people?q=amira'));
    expect(page.facade.query()).toBe('amira');
  });

  it('loads general Explore results without requesting recommendations for a signed-in user', async () => {
    TestBed.overrideProvider(IdentityStore, { useValue: signedInIdentity() });
    const harness = await RouterTestingHarness.create();
    const http = TestBed.inject(HttpTestingController);
    const page = await harness.navigateByUrl('/people?view=explore', PeoplePage);

    expect(page.facade.view()).toBe('explore');
    TestBed.tick();
    http.expectNone((request) => request.url.startsWith('/api/v1/users/matchmaking'));
    http.expectOne((request) => request.url === '/api/v1/users/explore').flush({
      content: [{
        id: 'explore-1',
        displayName: 'Amira',
        username: 'amira',
        avatarUrl: null,
        nativeLanguage: 'ar',
        followedByMe: false,
      }],
      hasNext: false,
      nextAfterCreatedAt: null,
      nextAfterId: null,
    });
    await vi.waitFor(() => {
      expect(page.facade.status()).toBe('resolved');
      expect(page.facade.people().map(({ id }) => id)).toEqual(['explore-1']);
    });
    harness.detectChanges();
    const row = harness.routeNativeElement!.querySelector('app-person-row')!;
    expect(row.querySelector('.user-name')?.textContent).toBe('Amira');
    expect(row.querySelector('.user-identity-detail')?.textContent).toBe('Speaks Arabic');
    expect(row.querySelectorAll('.user-actions button, .user-actions a')).toHaveLength(1);
    expect(row.querySelector('.user-actions button')?.getAttribute('aria-label')).toBe('Follow Amira');
    http.verify();
  });

  it('hydrates language filters and updates them without dropping search state', async () => {
    const harness = await RouterTestingHarness.create();
    const router = TestBed.inject(Router);
    const page = await harness.navigateByUrl('/people?q=amira&speaks=ar&learns=en', PeoplePage);

    expect(page.facade.spokenLanguageFilter()).toBe('ar');
    expect(page.facade.learningLanguageFilter()).toBe('en');
    page.facade.setLearningLanguageFilter('fr');

    await vi.waitFor(() => expect(router.url).toBe('/people?q=amira&speaks=ar&learns=fr'));

    page.facade.setLanguageFilters('en', 'ar');
    await vi.waitFor(() => expect(router.url).toBe('/people?q=amira&speaks=en&learns=ar'));
  });

  it('does not show recommendations as results for a one-character search', async () => {
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/people', PeoplePage);

    page.facade.setQuery('a');

    expect(page.facade.hasQuery()).toBe(true);
    expect(page.facade.searching()).toBe(false);
    expect(page.facade.status()).toBe('local');
    expect(page.facade.people()).toEqual([]);
  });

  it('shows a direct link to edit profile when matchmaking returns NO_LEARNING_LANGUAGE', async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [PeoplePage],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(withInterceptors([httpErrorInterceptor])),
        provideHttpClientTesting(),
        {
          provide: IdentityStore,
          useValue: signedInIdentity(),
        },
        PeopleStore,
        PeopleFacade,
        provideRouter([
          { path: 'people', component: PeoplePage },
          { path: 'profile', component: PeoplePage },
        ]),
        { provide: ToastNotifier, useValue: toastSpy },
      ],
    }).compileComponents();

    const harness = await RouterTestingHarness.create();
    const http = TestBed.inject(HttpTestingController);
    const page = await harness.navigateByUrl('/people', PeoplePage);
    TestBed.tick();

    http.expectOne('/api/v1/users/matchmaking?size=24').flush(
      {
        type: 'urn:SadaFM:user:problem:no-learning-language',
        detail: 'Add a learning language first.',
      },
      { status: 422, statusText: 'Unprocessable Entity' },
    );

    await vi.waitFor(() => expect(page.facade.status()).toBe('error'));
    harness.detectChanges();

    expect(page.facade.needsLearningLanguage()).toBe(true);
    const cta = harness.routeNativeElement?.querySelector<HTMLAnchorElement>('#addLearningLangCta');
    expect(cta).toBeTruthy();
    expect(cta?.getAttribute('href')).toBe('/profile#languages');
    http.verify();
  });
});
