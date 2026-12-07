import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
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

describe('ProfilePage (routed profile, per-section editing & redirects)', () => {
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

  it('renders single-destination profile without tab bar and redirects legacy URLs', async () => {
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
    expect(harness.routeNativeElement?.textContent).toContain('1 follower');
    expect(harness.routeNativeElement?.textContent).not.toContain('1 Followers');
    expect(harness.routeNativeElement?.querySelector('#addBioPromptBtn')).toBeTruthy();

    await harness.navigateByUrl('/profile/edit');
    await vi.waitFor(() => expect(router.url).toBe('/profile'));
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('app-profile-header')).toBeTruthy();

    await harness.navigateByUrl('/profile?tab=account');
    await vi.waitFor(() => expect(router.url).toBe('/profile/account'));
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('app-profile-header')).toBeNull();
    expect(
      harness.routeNativeElement?.querySelector('app-profile-preferences #preferences-h'),
    ).toBeTruthy();
  });

  it('edits About, Identity, Languages, and Location independently with partial PATCH payloads, Saved status, and error retention', async () => {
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
    await harness.navigateByUrl('/profile');
    harness.detectChanges();

    // 1. About section via empty prompt -> sends ONLY { bio }
    const bioPrompt = harness.routeNativeElement?.querySelector('#addBioPromptBtn') as HTMLButtonElement;
    bioPrompt.click();
    harness.detectChanges();

    const bioArea = harness.routeNativeElement?.querySelector('#profileAbout') as HTMLTextAreaElement;
    bioArea.value = 'Practising Spanish';
    bioArea.dispatchEvent(new Event('input'));
    harness.detectChanges();

    const bioSave = Array.from(
      harness.routeNativeElement?.querySelectorAll('#aboutSection button') ?? [],
    ).find((b) => b.textContent?.includes('Save')) as HTMLButtonElement;
    bioSave.click();

    const bioReq = http.expectOne('/api/v1/users/me');
    expect(bioReq.request.method).toBe('PATCH');
    expect(bioReq.request.body).toEqual({ bio: 'Practising Spanish' });
    bioReq.flush({
      ...identity.me()!,
      bio: 'Practising Spanish',
    });

    await vi.waitFor(() => {
      harness.detectChanges();
      expect(
        harness.routeNativeElement?.querySelector('#aboutSection [role="status"]')?.textContent,
      ).toContain('Saved');
    });

    // 2. Identity section: edit display name -> error keeps edit open & input intact, Retry succeeds
    const editIdBtn = harness.routeNativeElement?.querySelector(
      '#identitySection button[aria-label="Edit Identity"]',
    ) as HTMLButtonElement;
    editIdBtn.click();
    harness.detectChanges();

    const nameInput = harness.routeNativeElement?.querySelector(
      '#identityDisplayNameInput',
    ) as HTMLInputElement;
    nameInput.value = 'Yuki Tanaka';
    nameInput.dispatchEvent(new Event('input'));
    harness.detectChanges();

    // Verify unsavedProfileGuard prompts when dirty
    dialogSpy.open.mockReturnValueOnce({ afterClosed: () => of(false) });
    await harness.navigateByUrl('/profile/account');
    expect(dialogSpy.open).toHaveBeenCalledTimes(1);
    expect(router.url).toBe('/profile');

    const idSave = Array.from(
      harness.routeNativeElement?.querySelectorAll('#identitySection button') ?? [],
    ).find((b) => b.textContent?.includes('Save')) as HTMLButtonElement;
    idSave.click();

    const idErrReq = http.expectOne('/api/v1/users/me');
    expect(idErrReq.request.body).toEqual({ displayName: 'Yuki Tanaka' });
    idErrReq.flush(
      { detail: 'Temporary issue' },
      { status: 500, statusText: 'Server Error' },
    );

    await vi.waitFor(() => {
      harness.detectChanges();
      expect(
        harness.routeNativeElement?.querySelector('#identitySection [role="alert"]')?.textContent,
      ).toContain("Can't reach SadaFM right now");
    });
    expect(
      (harness.routeNativeElement?.querySelector('#identityDisplayNameInput') as HTMLInputElement)
        .value,
    ).toBe('Yuki Tanaka');

    const idRetry = Array.from(
      harness.routeNativeElement?.querySelectorAll('#identitySection [role="alert"] button') ?? [],
    ).find((b) => b.textContent?.includes('Retry')) as HTMLButtonElement;
    idRetry.click();

    const idConflictReq = http.expectOne('/api/v1/users/me');
    idConflictReq.flush(
      {
        type: 'urn:SadaFM:user:problem:username-taken',
        detail: 'Username is taken',
      },
      { status: 409, statusText: 'Conflict' },
    );

    await vi.waitFor(() => {
      harness.detectChanges();
      expect(
        harness.routeNativeElement?.querySelector('#identitySection [role="alert"]')?.textContent,
      ).toContain('Username is taken');
    });
    expect(idRetry.disabled).toBe(true);

    const handleInput = harness.routeNativeElement?.querySelector(
      '#identityUsernameInput',
    ) as HTMLInputElement;
    handleInput.value = 'yuki_t';
    handleInput.dispatchEvent(new Event('input'));
    harness.detectChanges();

    const idSaveAfterFix = Array.from(
      harness.routeNativeElement?.querySelectorAll('#identitySection button') ?? [],
    ).find((b) => b.textContent?.includes('Save')) as HTMLButtonElement;
    expect(idSaveAfterFix.disabled).toBe(false);
    idSaveAfterFix.click();

    const idOkReq = http.expectOne('/api/v1/users/me');
    expect(idOkReq.request.body).toEqual({ displayName: 'Yuki Tanaka', username: 'yuki_t' });
    idOkReq.flush({ ...identity.me()!, displayName: 'Yuki Tanaka', username: 'yuki_t' });
    await vi.waitFor(() => {
      harness.detectChanges();
      expect(
        harness.routeNativeElement?.querySelector('#identitySection [role="status"]')?.textContent,
      ).toContain('Saved');
    });

    // 3. Languages section: inline add learning language -> POST /me/languages
    const editLangBtn = harness.routeNativeElement?.querySelector(
      '#languagesSection button[aria-label="Edit Languages"]',
    ) as HTMLButtonElement;
    editLangBtn.click();
    harness.detectChanges();

    const addLangInput = harness.routeNativeElement?.querySelector(
      '#addLanguageInput',
    ) as HTMLInputElement;
    addLangInput.value = 'es';
    addLangInput.dispatchEvent(new Event('input'));
    harness.detectChanges();

    const addLangBtn = harness.routeNativeElement?.querySelector('#addLanguageBtn') as HTMLButtonElement;
    addLangBtn.click();
    harness.detectChanges();

    const langSave = Array.from(
      harness.routeNativeElement?.querySelectorAll('#languagesSection button') ?? [],
    ).find((b) => b.textContent?.includes('Save')) as HTMLButtonElement;
    langSave.click();

    const addLangReq = http.expectOne('/api/v1/users/me/languages');
    expect(addLangReq.request.method).toBe('POST');
    expect(addLangReq.request.body).toEqual({
      languageCode: 'es',
      languageType: 'LEARNING',
      proficiencyLevel: 'BEGINNER',
    });
    addLangReq.flush({
      userId: 'me-1',
      nativeLanguages: ['ja'],
      learningLanguages: [{ languageCode: 'es', proficiencyLevel: 'BEGINNER' }],
    });

    await vi.waitFor(() => {
      harness.detectChanges();
      expect(
        harness.routeNativeElement?.querySelector('#languagesSection [role="status"]')?.textContent,
      ).toContain('Saved');
    });
    expect(harness.routeNativeElement?.querySelector('#languagesSection')?.textContent).toContain(
      'Spanish',
    );

    // 4. Location section: PATCH { countryCode }
    const editLocationBtn = harness.routeNativeElement?.querySelector(
      '#locationSection button[aria-label="Edit Location"]',
    ) as HTMLButtonElement;
    editLocationBtn.click();
    harness.detectChanges();

    const countryInput = harness.routeNativeElement?.querySelector(
      '#profileCountryInput',
    ) as HTMLInputElement;
    countryInput.value = 'Morocco';
    countryInput.dispatchEvent(new Event('input'));
    harness.detectChanges();

    const locSave = Array.from(
      harness.routeNativeElement?.querySelectorAll('#locationSection button') ?? [],
    ).find((b) => b.textContent?.includes('Save')) as HTMLButtonElement;
    locSave.click();

    const locReq = http.expectOne('/api/v1/users/me');
    expect(locReq.request.method).toBe('PATCH');
    expect(locReq.request.body).toEqual({ countryCode: 'MA' });
    locReq.flush({ ...identity.me()!, countryCode: 'MA' });

    await vi.waitFor(() => {
      harness.detectChanges();
      expect(
        harness.routeNativeElement?.querySelector('#locationSection [role="status"]')?.textContent,
      ).toContain('Saved');
    });
    http.verify();
  });

  it('opens connections dialog from follower count click, handles errors, recovers via Retry, and closes cleanly', async () => {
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
    const http = TestBed.inject(HttpTestingController);
    await harness.navigateByUrl('/profile');
    harness.detectChanges();

    expect(harness.routeNativeElement?.querySelector('#profileConnectionsPanel')).toBeNull();

    const followersBtn = harness.routeNativeElement?.querySelector(
      '#followersCountBtn',
    ) as HTMLButtonElement;
    followersBtn.click();
    harness.detectChanges();
    TestBed.tick();

    http
      .expectOne('/api/v1/users/me-1/followers?page=0&size=30')
      .flush({ message: 'Unavailable' }, { status: 500, statusText: 'Server Error' });

    await vi.waitFor(() => {
      harness.detectChanges();
      const alert = document.querySelector('#profileConnectionsPanel [role="alert"]');
      expect(alert?.textContent).toContain("Couldn't load accounts.");
    });

    const retryBtn = document.querySelector(
      '#profileConnectionsPanel [role="alert"] button',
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
      expect(document.querySelector('#profileConnectionsPanel')?.textContent).toContain('Amira');
    });

    (document.querySelector('#connectionsDialogCloseBtn') as HTMLButtonElement).click();
    await vi.waitFor(() => {
      harness.detectChanges();
      expect(document.querySelector('#profileConnectionsPanel')).toBeNull();
    });
    http.verify();
  });

  it('renders loading skeleton, error state with Retry/Sign out, and onboarding form without fake Speaker profile', async () => {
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
      .expectOne('/api/v1/users/me')
      .flush({ message: 'Server error' }, { status: 500, statusText: 'Server Error' });
    await vi.waitFor(() =>
      expect(harness.routeNativeElement?.querySelector('#profileLoadError')).toBeTruthy(),
    );
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain("Couldn't load your profile");
    expect(harness.routeNativeElement?.textContent).toContain('Retry');
    expect(harness.routeNativeElement?.textContent).toContain('Sign out');

    const retryBtn = harness.routeNativeElement?.querySelector(
      '#profileLoadError button',
    ) as HTMLButtonElement;
    retryBtn.click();
    TestBed.tick();
    http
      .expectOne('/api/v1/users/me')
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

  it('deep-links /profile/edit#bio to open About, uploads cropped avatar, and syncs primary language swap', async () => {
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
    await harness.navigateByUrl('/profile/edit#bio');
    await vi.waitFor(() => expect(router.url).toBe('/profile#bio'));
    harness.detectChanges();

    expect(harness.routeNativeElement?.querySelector('#profileAbout')).toBeTruthy();

    // Trigger avatar selection -> crop -> Save photo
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
      expect(harness.routeNativeElement?.querySelector('#avatarSaveBtn')).toBeTruthy();
    });
    (harness.routeNativeElement?.querySelector('#avatarSaveBtn') as HTMLButtonElement).click();

    const avatarReq = http.expectOne('/api/v1/users/me/avatar');
    expect(avatarReq.request.method).toBe('PUT');
    expect(avatarReq.request.body instanceof Blob).toBe(true);
    expect(avatarReq.request.headers.get('Content-Type')).toBe('image/jpeg');
    avatarReq.flush({ ...identity.me()!, avatarUrl: '/avatars/new.jpg' });

    await vi.waitFor(() => {
      harness.detectChanges();
      expect(
        harness.routeNativeElement?.querySelector('app-profile-header .phead-avatar-saved')
          ?.textContent,
      ).toContain('Saved');
    });

    // Primary language switch + removal via Languages section store sync
    const editLangBtn = harness.routeNativeElement?.querySelector(
      '#languagesSection button[aria-label="Edit Languages"]',
    ) as HTMLButtonElement;
    editLangBtn.click();
    harness.detectChanges();

    const langEditDe = harness.fixture.debugElement
      .queryAll(By.directive(ProfileLanguagesSection))
      .find((de) => (de.componentInstance as ProfileLanguagesSection).editing());
    const langComp = langEditDe?.componentInstance as ProfileLanguagesSection;
    langComp.changeRowRole('en', 'NATIVE');
    langComp.makePrimary('en');
    langComp.removeRow('ja');
    harness.detectChanges();

    const langSaveBtn = Array.from(
      harness.routeNativeElement?.querySelectorAll('#languagesSection button') ?? [],
    ).find((b) => b.textContent?.includes('Save')) as HTMLButtonElement;
    langSaveBtn.click();

    const delEnReq = http.expectOne('/api/v1/users/me/languages/en');
    expect(delEnReq.request.method).toBe('DELETE');
    delEnReq.flush({
      userId: 'me-1',
      nativeLanguages: ['ja'],
      learningLanguages: [],
    });

    const patchPrimaryReq = http.expectOne('/api/v1/users/me');
    expect(patchPrimaryReq.request.method).toBe('PATCH');
    expect(patchPrimaryReq.request.body).toEqual({ nativeLanguage: 'en' });
    patchPrimaryReq.flush({
      ...identity.me()!,
      nativeLanguage: 'en',
      nativeLanguages: ['en'],
      learningLanguages: [],
    });

    const delOldPrimaryReq = http.expectOne('/api/v1/users/me/languages/ja');
    expect(delOldPrimaryReq.request.method).toBe('DELETE');
    delOldPrimaryReq.flush({
      userId: 'me-1',
      nativeLanguages: ['en'],
      learningLanguages: [],
    });

    await vi.waitFor(() => {
      harness.detectChanges();
      expect(
        harness.routeNativeElement?.querySelector('#languagesSection [role="status"]')?.textContent,
      ).toContain('Saved');
    });
    http.verify();
  });

  it('reflects real-time follower/following updates, displays new follower callout, and marks New in Followers dialog', async () => {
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
    await harness.navigateByUrl('/profile');
    harness.detectChanges();

    // Real-time following increment updates #followingCountBtn without refresh
    identity.adjustFollowingCount(1);
    harness.detectChanges();
    expect(
      harness.routeNativeElement?.querySelector('#followingCountBtn')?.textContent,
    ).toContain('3 following');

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

    // Opening Followers marks notices acknowledged and highlights Amira with "New" inside dialog
    followersBtn.click();
    harness.detectChanges();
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
      expect(document.querySelector('#profileConnectionsPanel .cdlg-new-badge')?.textContent).toBe(
        'New',
      );
    });

    (document.querySelector('#connectionsDialogCloseBtn') as HTMLButtonElement).click();
    await vi.waitFor(() => {
      harness.detectChanges();
      expect(document.querySelector('#profileConnectionsPanel')).toBeNull();
    });
    http.verify();
  });
});
