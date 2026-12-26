import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { BreakpointObserver } from '@angular/cdk/layout';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { EMPTY, type Observable, of } from 'rxjs';
import { vi } from 'vitest';
import { provideNoopAuthForTests } from '../../../../core/auth/auth.providers';
import { IdentityStore } from '../../../../core/auth/identity';
import { httpErrorInterceptor } from '../../../../core/http/http-error.interceptor';
import { ToastNotifier } from '../../../../core/services/toast-notifier';
import { EngagementGamificationApi } from '../../../../shared/data-access/engagement-gamification-api';
import { PROFILE_ROUTES } from '../../profile.routes';
import { ProfileLanguagesSection } from '../../ui/profile-languages-section/profile-languages-section';
import { ProfilePage } from './profile-page';

describe('ProfilePage (profile summary, unified editing & settings routes)', () => {
  const toastSpy = { show: vi.fn() };
  const dialogSpy = {
    open: vi.fn<() => { afterClosed: () => Observable<unknown> }>(() => ({
      afterClosed: () => of(true),
    })),
  };

  beforeEach(async () => {
    toastSpy.show.mockReset();
    dialogSpy.open.mockReset();
    dialogSpy.open.mockReturnValue({ afterClosed: () => of(true) });
    await TestBed.configureTestingModule({
      imports: [ProfilePage],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAuthForTests(),
        provideRouter([{ path: 'profile', children: PROFILE_ROUTES }]),
        { provide: ToastNotifier, useValue: toastSpy },
        { provide: MatDialog, useValue: dialogSpy },
        { provide: EngagementGamificationApi, useValue: { getMyProgress: () => EMPTY } },
      ],
    }).compileComponents();
  });

  it('renders the social profile, opens its unified editor, and routes settings categories', async () => {
    const identity = TestBed.inject(IdentityStore);
    identity.setProfile({
      id: 'me-1',
      displayName: 'Yuki',
      username: 'yuki',
      gender: 'FEMALE',
      avatarUrl: null,
      nativeLanguage: 'ja',
      nativeLanguages: ['ja'],
      learningLanguages: [{ languageCode: 'en', proficiencyLevel: 'INTERMEDIATE' }],
      countryCode: 'JP',
      bio: '',
      createdAt: '2026-01-01T00:00:00Z',
      socialStats: {
        followerCount: 1,
        followingCount: 3,
        followedByMe: false,
        followsMe: false,
      },
    });

    const harness = await RouterTestingHarness.create();
    const router = TestBed.inject(Router);

    await harness.navigateByUrl('/profile');
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('nav[mat-tab-nav-bar]')).toBeNull();
    expect(harness.routeNativeElement?.querySelector('app-profile-header')).toBeTruthy();
    expect(harness.routeNativeElement?.querySelector('app-profile-achievements')).toBeTruthy();
    expect(harness.routeNativeElement?.querySelector('#myProfileHeading')?.textContent).toContain(
      'My profile',
    );
    expect(harness.routeNativeElement?.querySelector('#profileSettingsLink')).toBeTruthy();
    expect(harness.routeNativeElement?.querySelector('.profile-page-shell')).toBeTruthy();
    expect(harness.routeNativeElement?.textContent).toContain('Member since January 2026');
    expect(harness.routeNativeElement?.querySelector('#previewProfileBtn')).toBeTruthy();
    expect(harness.routeNativeElement?.querySelector('#previewProfileBtn')?.textContent).toContain(
      'Preview profile',
    );
    expect(harness.routeNativeElement?.textContent).toContain('1 follower');
    expect(harness.routeNativeElement?.textContent).not.toContain('1 Followers');
    expect(
      harness.routeNativeElement?.querySelector('#profileCompletionTitle')?.textContent,
    ).toContain('Help people get to know you');
    expect(harness.routeNativeElement?.querySelector('.profile-completion')?.textContent).toContain(
      'a short bio',
    );
    expect(harness.routeNativeElement?.querySelector('.profile-completion')?.textContent).toContain(
      'conversation interests',
    );
    expect(harness.routeNativeElement?.querySelector('.profile-completion')?.textContent).toContain(
      'availability',
    );
    expect(harness.routeNativeElement?.textContent).not.toContain('Add a bio');
    expect(harness.routeNativeElement?.querySelector('#profileSpeakChip')?.textContent).toContain(
      'Japanese',
    );
    expect(harness.routeNativeElement?.querySelector('#profileLearnChip')?.textContent).toContain(
      'English',
    );

    await harness.navigateByUrl('/profile/edit');
    harness.detectChanges();
    expect(router.url).toBe('/profile/edit');
    expect(harness.routeNativeElement?.querySelector('#profileEditorForm')).toBeTruthy();
    expect(harness.routeNativeElement?.querySelector('#identityDisplayNameInput')).toBeTruthy();
    expect(harness.routeNativeElement?.querySelector('#profileAbout')).toBeTruthy();
    expect(
      (harness.routeNativeElement?.querySelector('#saveProfileChangesBtn') as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect(harness.routeNativeElement?.querySelector('#profilePersonalHeading')?.textContent).toBe(
      'Personal information',
    );

    await harness.navigateByUrl('/profile?tab=account');
    await vi.waitFor(() => expect(router.url).toBe('/profile/account'));
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('app-profile-header')).toBeNull();
    expect(
      harness.routeNativeElement?.querySelector('#settingsCategoryTitle')?.textContent,
    ).toContain('Appearance');
    expect(harness.routeNativeElement?.querySelectorAll('.settings-nav a')).toHaveLength(6);
    expect(
      harness.routeNativeElement?.querySelector('.settings-nav .category-notifications'),
    ).toBeTruthy();

    await harness.navigateByUrl('/profile/account/notifications');
    harness.detectChanges();
    expect(
      harness.routeNativeElement?.querySelector('app-profile-preferences #preferences-h'),
    ).toBeTruthy();
  });

  it.each([undefined, null] as const)(
    'renders the normal profile and editor when an existing account has gender %s',
    async (gender) => {
      const identity = TestBed.inject(IdentityStore);
      identity.setProfile({
        id: 'legacy-1',
        displayName: 'Yuki',
        username: 'yuki',
        nativeLanguage: 'ja',
        nativeLanguages: ['ja'],
        learningLanguages: [],
        createdAt: '2026-01-01T00:00:00Z',
        ...(gender !== undefined ? { gender } : {}),
      });

      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/profile');
      harness.detectChanges();
      expect(harness.routeNativeElement?.querySelector('#myProfileHeading')).toBeTruthy();
      expect(harness.routeNativeElement?.querySelector('app-profile-onboarding-form')).toBeNull();
      expect(harness.routeNativeElement?.textContent).not.toContain(
        'Finish setting up your profile',
      );

      await harness.navigateByUrl('/profile/edit');
      harness.detectChanges();
      expect(harness.routeNativeElement?.querySelector('#profileEditorForm')).toBeTruthy();
      expect(identity.me()?.gender).toBe(gender);
    },
  );

  it('uses a mobile settings index and a focused category detail route', async () => {
    TestBed.overrideProvider(BreakpointObserver, {
      useValue: {
        observe: () => of({ matches: true, breakpoints: { '(max-width: 55.99rem)': true } }),
      },
    });
    const identity = TestBed.inject(IdentityStore);
    identity.setProfile({
      id: 'me-1',
      displayName: 'Yuki',
      username: 'yuki',
      gender: 'FEMALE',
      avatarUrl: null,
      nativeLanguage: 'ja',
      nativeLanguages: ['ja'],
      learningLanguages: [],
      countryCode: 'JP',
      bio: '',
      createdAt: '2026-01-01T00:00:00Z',
    });

    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/profile/account');
    harness.detectChanges();
    const host = harness.routeNativeElement as HTMLElement;
    expect(host.querySelector('.settings-page')?.classList.contains('is-mobile-index')).toBe(true);
    expect(host.querySelectorAll('.settings-mobile-index a')).toHaveLength(6);
    expect(host.querySelector('.settings-mobile-index .category-appearance')).toBeTruthy();
    expect((host.querySelector('.settings-content') as HTMLElement).hidden).toBe(true);

    await harness.navigateByUrl('/profile/account/appearance');
    harness.detectChanges();
    const detailHost = harness.routeNativeElement as HTMLElement;
    expect(detailHost.querySelector('.settings-page')?.classList.contains('is-mobile-detail')).toBe(
      true,
    );
    expect((detailHost.querySelector('.settings-content') as HTMLElement).hidden).toBe(false);
    expect(detailHost.querySelector('#settingsCategoryTitle')?.textContent).toContain('Appearance');
    expect(detailHost.querySelector('[aria-label="Back to settings categories"]')).toBeTruthy();
  });

  it('lets the conversation summary use the full row when there is no bio beside it', async () => {
    const identity = TestBed.inject(IdentityStore);
    identity.setProfile({
      id: 'me-1',
      displayName: 'Yuki',
      username: 'yuki',
      gender: 'FEMALE',
      avatarUrl: null,
      nativeLanguage: 'ja',
      nativeLanguages: ['ja'],
      learningLanguages: [],
      countryCode: 'JP',
      bio: '',
      interests: ['MUSIC'],
      availability: [{ dayOfWeek: 1, slot: 'EVENING' }],
      timezone: 'Asia/Tokyo',
      createdAt: '2026-01-01T00:00:00Z',
    });

    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/profile');
    harness.detectChanges();

    expect(
      harness.routeNativeElement
        ?.querySelector('.profile-conversation-summary')
        ?.classList.contains('profile-conversation-summary-wide'),
    ).toBe(true);
  });

  it('preserves a country draft when the profile refreshes in the unified editor', async () => {
    const identity = TestBed.inject(IdentityStore);
    identity.setProfile({
      id: 'me-1',
      displayName: 'Yuki',
      username: 'yuki',
      gender: 'FEMALE',
      avatarUrl: null,
      nativeLanguage: 'ja',
      nativeLanguages: ['ja'],
      learningLanguages: [],
      countryCode: 'JP',
      bio: '',
      createdAt: '2026-01-01T00:00:00Z',
    });

    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/profile/edit');
    const page = harness.routeDebugElement?.componentInstance as ProfilePage;
    page.locationDraft.set('FR');
    identity.setProfile({ ...identity.me()!, countryCode: 'US' });
    harness.detectChanges();

    expect(page.locationDraft()).toBe('FR');
  });

  it('saves consolidated profile changes in one request and preserves values after failure', async () => {
    TestBed.resetTestingModule();
    const { withInterceptors } = await import('@angular/common/http');
    await TestBed.configureTestingModule({
      imports: [ProfilePage],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(withInterceptors([httpErrorInterceptor])),
        provideHttpClientTesting(),
        provideNoopAuthForTests(),
        provideRouter([{ path: 'profile', children: PROFILE_ROUTES }]),
        { provide: ToastNotifier, useValue: toastSpy },
        { provide: MatDialog, useValue: dialogSpy },
        { provide: EngagementGamificationApi, useValue: { getMyProgress: () => EMPTY } },
      ],
    }).compileComponents();

    const identity = TestBed.inject(IdentityStore);
    const http = TestBed.inject(HttpTestingController);
    identity.setProfile({
      id: 'me-1',
      displayName: 'Yuki',
      username: 'yuki',
      gender: 'FEMALE',
      avatarUrl: null,
      nativeLanguage: 'ja',
      nativeLanguages: ['ja'],
      learningLanguages: [],
      countryCode: 'JP',
      bio: '',
      createdAt: '2026-01-01T00:00:00Z',
    });

    const harness = await RouterTestingHarness.create();
    const router = TestBed.inject(Router);
    await harness.navigateByUrl('/profile/edit');
    harness.detectChanges();

    const bioArea = harness.routeNativeElement?.querySelector(
      '#profileAbout',
    ) as HTMLTextAreaElement;
    bioArea.value = 'Practising Spanish';
    bioArea.dispatchEvent(new Event('input'));
    harness.detectChanges();

    const saveButton = harness.routeNativeElement?.querySelector(
      '#saveProfileChangesBtn',
    ) as HTMLButtonElement;
    await vi.waitFor(() => {
      harness.detectChanges();
      expect(saveButton.disabled).toBe(false);
    });
    dialogSpy.open.mockClear();
    saveButton.click();

    const saveRequest = http.expectOne((req) => req.url === '/api/v1/users/me');
    expect(saveRequest.request.method).toBe('PATCH');
    expect(saveRequest.request.body).toEqual({ bio: 'Practising Spanish' });
    saveRequest.flush({ ...identity.me()!, bio: 'Practising Spanish' });

    await vi.waitFor(() => {
      harness.detectChanges();
      expect(router.url).toBe('/profile');
    });
    expect(dialogSpy.open).not.toHaveBeenCalled();
    expect(harness.routeNativeElement?.textContent).toContain('Practising Spanish');

    await harness.navigateByUrl('/profile/edit');
    harness.detectChanges();
    const retryBio = harness.routeNativeElement?.querySelector(
      '#profileAbout',
    ) as HTMLTextAreaElement;
    retryBio.value = 'Keep this draft if saving fails';
    retryBio.dispatchEvent(new Event('input'));
    harness.detectChanges();

    const retryButton = harness.routeNativeElement?.querySelector(
      '#saveProfileChangesBtn',
    ) as HTMLButtonElement;
    await vi.waitFor(() => {
      harness.detectChanges();
      expect(retryButton.disabled).toBe(false);
    });
    retryButton.click();

    const failedRequest = http.expectOne((req) => req.url === '/api/v1/users/me');
    failedRequest.flush({ detail: 'Temporary issue' }, { status: 500, statusText: 'Server Error' });
    await vi.waitFor(() => {
      harness.detectChanges();
      expect(
        harness.routeNativeElement?.querySelector('#profileEditorForm [role="alert"]')?.textContent,
      ).toContain("Can't reach SadaFM right now");
    });
    expect(
      (harness.routeNativeElement?.querySelector('#profileAbout') as HTMLTextAreaElement).value,
    ).toBe('Keep this draft if saving fails');
    expect(router.url).toBe('/profile/edit');
    http.verify();
  });

  it('navigates to connections from follower count, handles errors, retries, and returns to profile', async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [ProfilePage],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAuthForTests(),
        provideRouter([{ path: 'profile', children: PROFILE_ROUTES }]),
        { provide: ToastNotifier, useValue: toastSpy },
        { provide: EngagementGamificationApi, useValue: { getMyProgress: () => EMPTY } },
      ],
    }).compileComponents();

    const identity = TestBed.inject(IdentityStore);
    identity.setProfile({
      id: 'me-1',
      displayName: 'Yuki',
      username: 'yuki',
      gender: 'FEMALE',
      avatarUrl: null,
      nativeLanguage: 'ja',
      nativeLanguages: ['ja'],
      learningLanguages: [],
      countryCode: 'JP',
      bio: '',
      createdAt: '2026-01-01T00:00:00Z',
      socialStats: {
        followerCount: 2,
        followingCount: 1,
        followedByMe: false,
        followsMe: false,
      },
    });

    const harness = await RouterTestingHarness.create();
    const router = TestBed.inject(Router);
    const http = TestBed.inject(HttpTestingController);
    await harness.navigateByUrl('/profile');
    harness.detectChanges();

    const followersBtn = harness.routeNativeElement?.querySelector(
      '#followersCountBtn',
    ) as HTMLButtonElement;
    followersBtn.click();
    harness.detectChanges();
    await vi.waitFor(() => expect(router.url).toBe('/profile/connections?list=followers'));
    TestBed.tick();

    http
      .expectOne('/api/v1/users/me-1/followers?page=0&size=30')
      .flush({ message: 'Unavailable' }, { status: 500, statusText: 'Server Error' });

    await vi.waitFor(() => {
      harness.detectChanges();
      const alert = harness.routeNativeElement?.querySelector('.connections-state[role="alert"]');
      expect(alert?.textContent).toContain("Couldn't load accounts.");
    });

    const retryBtn = harness.routeNativeElement?.querySelector(
      '.connections-state[role="alert"] button',
    ) as HTMLButtonElement;
    retryBtn.click();
    TestBed.tick();

    http.expectOne('/api/v1/users/me-1/followers?page=0&size=30').flush({
      content: [
        {
          id: 'u-2',
          displayName: 'Amira',
          username: 'amira',
          avatarUrl: null,
          nativeLanguage: 'ar',
        },
      ],
      page: 0,
      size: 30,
      total: 1,
    });

    await vi.waitFor(() => {
      harness.detectChanges();
      expect(harness.routeNativeElement?.textContent).toContain('Amira');
    });

    (harness.routeNativeElement?.querySelector('.connection-person') as HTMLButtonElement).click();
    await vi.waitFor(() =>
      expect(router.url).toBe('/profile/connections?list=followers&profile=u-2'),
    );
    TestBed.tick();
    http.expectOne('/api/v1/users/u-2?expand=socialStats').flush({
      id: 'u-2',
      displayName: 'Amira',
      username: 'amira',
      avatarUrl: null,
      nativeLanguage: 'ar',
      nativeLanguages: ['ar'],
      learningLanguages: [{ languageCode: 'fr', proficiencyLevel: 'BEGINNER' }],
      countryCode: 'MA',
      bio: 'Practising languages.',
      createdAt: '2026-01-01T00:00:00Z',
      socialStats: { followerCount: 2, followingCount: 2, followedByMe: false, followsMe: true },
    });

    await vi.waitFor(() => {
      harness.detectChanges();
      expect(harness.routeNativeElement?.querySelector('.member-detail h3')?.textContent).toContain(
        'Amira',
      );
      expect(harness.routeNativeElement?.querySelector('.member-languages')?.textContent).toContain(
        'French',
      );
    });

    expect(harness.routeNativeElement?.querySelector('.detail-heading')).toBeNull();
    expect(
      harness.routeNativeElement?.querySelector('.connections-page-header h1')?.textContent,
    ).toContain('Profile');
    (harness.routeNativeElement?.querySelector('.connections-back') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(router.url).toBe('/profile/connections?list=followers'));

    (harness.routeNativeElement?.querySelector('.connections-back') as HTMLButtonElement).click();
    await vi.waitFor(() => {
      harness.detectChanges();
      expect(router.url).toBe('/profile');
    });

    await harness.navigateByUrl('/profile/connections?list=blocks');
    harness.detectChanges();
    TestBed.tick();
    http.expectOne('/api/v1/users/me/blocks').flush([
      {
        id: 'blocked-1',
        displayName: 'Blocked member',
        username: 'blocked_member',
        avatarUrl: null,
        countryCode: 'MA',
        nativeLanguage: 'ar',
      },
    ]);
    await vi.waitFor(() => {
      harness.detectChanges();
      expect(harness.routeNativeElement?.textContent).toContain('Blocked member');
    });

    (harness.routeNativeElement?.querySelector('.connection-person') as HTMLButtonElement).click();
    await vi.waitFor(() =>
      expect(router.url).toBe('/profile/connections?list=blocks&profile=blocked-1'),
    );
    TestBed.tick();
    http.expectNone('/api/v1/users/blocked-1?expand=socialStats');
    await vi.waitFor(() => {
      harness.detectChanges();
      expect(harness.routeNativeElement?.querySelector('.member-detail h3')?.textContent).toContain(
        'Blocked member',
      );
      expect(harness.routeNativeElement?.querySelector('.member-languages')?.textContent).toContain(
        'Arabic',
      );
      expect(harness.routeNativeElement?.textContent).toContain('Unblock');
    });

    (
      harness.routeNativeElement?.querySelector('.member-follow-button') as HTMLButtonElement
    ).click();
    const unblockRequest = http.expectOne({
      method: 'DELETE',
      url: '/api/v1/users/blocked-1/block',
    });
    unblockRequest.flush(null);
    await vi.waitFor(() => expect(router.url).toBe('/profile/connections?list=blocks'));
    http.expectOne('/api/v1/users/me/blocks').flush([]);
    await vi.waitFor(() => {
      harness.detectChanges();
      expect(harness.routeNativeElement?.textContent).toContain('No blocked people.');
    });
    http.verify();
  });

  it('renders loading skeleton, error state with Try again/Sign out, and onboarding form without fake Speaker profile', async () => {
    TestBed.resetTestingModule();
    const { AuthService } = await import('@auth0/auth0-angular');
    const { withInterceptors } = await import('@angular/common/http');
    await TestBed.configureTestingModule({
      imports: [ProfilePage],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(withInterceptors([httpErrorInterceptor])),
        provideHttpClientTesting(),
        provideRouter([{ path: 'profile', children: PROFILE_ROUTES }]),
        { provide: ToastNotifier, useValue: toastSpy },
        { provide: MatDialog, useValue: dialogSpy },
        {
          provide: AuthService,
          useValue: {
            isLoading$: of(false),
            isAuthenticated$: of(true),
            user$: of({ name: 'Mohammed' }),
            error$: of(null),
            logout: () => of(undefined),
          },
        },
      ],
    }).compileComponents();

    const harness = await RouterTestingHarness.create();
    const http = TestBed.inject(HttpTestingController);
    await harness.navigateByUrl('/profile');
    harness.detectChanges();

    expect(harness.routeNativeElement?.querySelector('#profileLoadingState')).toBeTruthy();
    expect(harness.routeNativeElement?.querySelector('app-profile-header')).toBeNull();

    http
      .expectOne((req) => req.url === '/api/v1/users/me')
      .flush({ message: 'Server error' }, { status: 500, statusText: 'Server Error' });
    await vi.waitFor(() =>
      expect(harness.routeNativeElement?.querySelector('#profileLoadError')).toBeTruthy(),
    );
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain("Couldn't load your profile");
    expect(harness.routeNativeElement?.textContent).toContain('Try again');
    expect(harness.routeNativeElement?.textContent).toContain('Sign out');

    const retryBtn = harness.routeNativeElement?.querySelector(
      '#profileLoadError button',
    ) as HTMLButtonElement;
    retryBtn.click();
    TestBed.tick();
    http
      .expectOne((req) => req.url === '/api/v1/users/me')
      .flush(
        { type: 'urn:SadaFM:user:problem:user-not-found' },
        { status: 404, statusText: 'Not Found' },
      );
    await vi.waitFor(() =>
      expect(harness.routeNativeElement?.querySelector('#profileOnboardingBanner')).toBeTruthy(),
    );
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('app-profile-header')).toBeNull();
    expect(harness.routeNativeElement?.querySelector('app-profile-onboarding-form')).toBeTruthy();
    http.verify();
  });

  it('saves a cropped avatar and native-language changes through the unified editor', async () => {
    const identity = TestBed.inject(IdentityStore);
    const http = TestBed.inject(HttpTestingController);
    identity.setProfile({
      id: 'me-1',
      displayName: 'Yuki',
      username: 'yuki',
      gender: 'FEMALE',
      avatarUrl: null,
      nativeLanguage: 'ja',
      nativeLanguages: ['ja'],
      learningLanguages: [{ languageCode: 'en', proficiencyLevel: 'INTERMEDIATE' }],
      countryCode: 'JP',
      bio: 'Hello world',
      createdAt: '2026-01-01T00:00:00Z',
    });

    const blob = new Blob(['img'], { type: 'image/jpeg' });
    dialogSpy.open.mockReturnValue({
      afterClosed: () => of({ blob, previewUrl: 'blob:cropped-avatar' }),
    });

    const harness = await RouterTestingHarness.create();
    const router = TestBed.inject(Router);
    await harness.navigateByUrl('/profile/edit#about');
    harness.detectChanges();

    expect(router.url).toBe('/profile/edit#about');
    expect(harness.routeNativeElement?.querySelector('#profileAbout')).toBeTruthy();

    const fileInput = harness.routeNativeElement?.querySelector(
      'app-profile-header input[type="file"]',
    ) as HTMLInputElement;
    const file = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])], 'photo.jpg', {
      type: 'image/jpeg',
    });
    Object.defineProperty(fileInput, 'files', { value: [file], configurable: true });
    fileInput.dispatchEvent(new Event('change'));

    await vi.waitFor(() => {
      harness.detectChanges();
      expect(
        harness.routeNativeElement?.querySelector(
          'app-profile-header img[src="blob:cropped-avatar"]',
        ),
      ).toBeTruthy();
    });

    const langDebugElement = harness.fixture.debugElement
      .queryAll(By.directive(ProfileLanguagesSection))
      .find((de) => (de.componentInstance as ProfileLanguagesSection).editing());
    const langSection = langDebugElement?.componentInstance as ProfileLanguagesSection;
    expect(langSection).toBeTruthy();
    langSection.changeRowRole('en', 'NATIVE');
    langSection.makePrimary('en');
    langSection.removeRow('ja');
    harness.detectChanges();

    const saveButton = harness.routeNativeElement?.querySelector(
      '#saveProfileChangesBtn',
    ) as HTMLButtonElement;
    await vi.waitFor(() => {
      harness.detectChanges();
      expect(saveButton.disabled).toBe(false);
    });
    dialogSpy.open.mockClear();
    saveButton.click();

    const removeLearning = http.expectOne('/api/v1/users/me/languages/en');
    expect(removeLearning.request.method).toBe('DELETE');
    removeLearning.flush({ userId: 'me-1', nativeLanguages: ['ja'], learningLanguages: [] });

    const updatePrimary = http.expectOne((req) => req.url === '/api/v1/users/me');
    expect(updatePrimary.request.method).toBe('PATCH');
    expect(updatePrimary.request.body).toEqual({ nativeLanguage: 'en' });
    updatePrimary.flush({ ...identity.me()!, nativeLanguage: 'en' });

    const removeOldPrimary = http.expectOne('/api/v1/users/me/languages/ja');
    expect(removeOldPrimary.request.method).toBe('DELETE');
    removeOldPrimary.flush({ userId: 'me-1', nativeLanguages: ['en'], learningLanguages: [] });

    const avatarRequest = http.expectOne('/api/v1/users/me/avatar');
    expect(avatarRequest.request.method).toBe('PUT');
    expect(avatarRequest.request.body instanceof Blob).toBe(true);
    expect(avatarRequest.request.headers.get('Content-Type')).toBe('image/jpeg');
    avatarRequest.flush({ ...identity.me()!, avatarUrl: '/avatars/new.jpg' });

    await vi.waitFor(() => {
      harness.detectChanges();
      expect(router.url).toBe('/profile');
    });
    expect(dialogSpy.open).not.toHaveBeenCalled();
    expect(identity.me()?.nativeLanguage).toBe('en');
    expect(identity.me()?.avatarUrl).toBe('/avatars/new.jpg');
    http.verify();
  });

  it('reflects real-time follower updates and marks new followers in the routed connections list', async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [ProfilePage],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAuthForTests(),
        provideRouter([{ path: 'profile', children: PROFILE_ROUTES }]),
        { provide: ToastNotifier, useValue: toastSpy },
        { provide: EngagementGamificationApi, useValue: { getMyProgress: () => EMPTY } },
      ],
    }).compileComponents();

    const identity = TestBed.inject(IdentityStore);
    const http = TestBed.inject(HttpTestingController);
    const ackSpy = vi.fn();
    identity.registerFollowerNoticeAckHandler(ackSpy);

    identity.setProfile({
      id: 'me-1',
      displayName: 'Yuki',
      username: 'yuki',
      gender: 'FEMALE',
      avatarUrl: null,
      nativeLanguage: 'ja',
      nativeLanguages: ['ja'],
      learningLanguages: [],
      countryCode: 'JP',
      bio: '',
      createdAt: '2026-01-01T00:00:00Z',
      socialStats: {
        followerCount: 1,
        followingCount: 2,
        followedByMe: false,
        followsMe: false,
      },
    });

    const harness = await RouterTestingHarness.create();
    const router = TestBed.inject(Router);
    await harness.navigateByUrl('/profile');
    harness.detectChanges();

    // Real-time following increment updates #followingCountBtn without refresh
    identity.adjustFollowingCount(1);
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('#followingCountBtn')?.textContent).toContain(
      '3 following',
    );

    // New unread follower notice + stat increment reflects in #followersCountBtn
    identity.syncNewFollowerNotices([
      { id: 'u-2', notificationId: 'n-2', displayName: 'Amira', avatarUrl: null },
    ]);
    identity.setProfile({
      ...identity.me()!,
      socialStats: {
        followerCount: 2,
        followingCount: 3,
        followedByMe: false,
        followsMe: false,
      },
    });
    harness.detectChanges();

    const followersBtn = harness.routeNativeElement?.querySelector(
      '#followersCountBtn',
    ) as HTMLButtonElement;
    expect(followersBtn.textContent).toContain('2 followers');
    expect(
      harness.routeNativeElement?.querySelector('#newFollowersCallout')?.textContent,
    ).toContain('+1 · Amira');

    // Opening Followers acknowledges the notice and keeps its session-level New marker visible.
    followersBtn.click();
    harness.detectChanges();
    await vi.waitFor(() => expect(router.url).toBe('/profile/connections?list=followers'));
    TestBed.tick();
    expect(ackSpy).toHaveBeenCalledTimes(1);

    http.expectOne('/api/v1/users/me-1/followers?page=0&size=30').flush({
      content: [
        {
          id: 'u-2',
          displayName: 'Amira',
          username: 'amira',
          avatarUrl: null,
          nativeLanguage: 'ar',
          followedByMe: false,
          followsMe: true,
        },
      ],
      page: 0,
      size: 30,
      total: 2,
    });

    await vi.waitFor(() => {
      harness.detectChanges();
      expect(harness.routeNativeElement?.querySelector('.connection-new-badge')?.textContent).toBe(
        'New',
      );
    });

    http.verify();
  });
});
