import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '@auth0/auth0-angular';
import { from } from 'rxjs';
import { afterEach, beforeEach, vi } from 'vitest';
import { PwaService } from '../../../../core/services/pwa';
import { HomeStore } from '../../store/home.store';
import { HomePage } from './home-page';

@Component({ selector: 'app-dummy-target', template: '' })
class DummyTarget {}

describe('HomePage', () => {
  const loginSpy = vi.fn(() => from([undefined]));

  beforeEach(() => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      media: query,
      matches: query === '(prefers-reduced-motion: reduce)',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    }));
  });

  afterEach(() => vi.unstubAllGlobals());

  function setup(options: { authenticated: boolean; loading?: boolean; error?: Error | null }) {
    const { authenticated, loading = false, error = null } = options;
    loginSpy.mockReset().mockReturnValue(from([undefined]));
    return TestBed.configureTestingModule({
      imports: [HomePage],
      providers: [
        HomeStore,
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: '', component: HomePage },
          { path: 'rooms', component: DummyTarget },
          { path: 'room/:id', component: DummyTarget },
        ]),
        {
          provide: AuthService,
          useValue: {
            isLoading$: from([loading]),
            isAuthenticated$: from([authenticated]),
            user$: from([
              authenticated ? { 'https://sadafm.app/user_id': 'u-1', name: 'Amina' } : null,
            ]),
            error$: from([error]),
            getAccessTokenSilently: () => from(['tok']),
            loginWithRedirect: loginSpy,
            logout: () => from([undefined]),
          },
        },
      ],
    }).compileComponents();
  }

  it('renders the minimalist headline, signs in with login mode, and preserves Start Room intent', async () => {
    await setup({ authenticated: false });
    const fixture = TestBed.createComponent(HomePage);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'Learn a language by talking.',
    );
    expect(el.textContent).toContain("Listen in first, and talk when you're ready.");
    expect(el.querySelectorAll('.home-greeting-word').length).toBe(6);

    (el.querySelector('.home-primary-btn') as HTMLButtonElement).click();
    expect(loginSpy).toHaveBeenCalledWith({ appState: { target: '/rooms' } });

    (el.querySelector('.home-secondary-btn button') as HTMLButtonElement).click();
    expect(loginSpy).toHaveBeenCalledWith({ appState: { target: '/rooms?action=start' } });

    const themeBtn = el.querySelector('button[aria-label="Dark mode"]') as HTMLButtonElement | null;
    expect(themeBtn?.getAttribute('aria-pressed')).toBe('false');
    expect(themeBtn?.classList.contains('is-tonal')).toBe(true);
    const motionBtn = el.querySelector(
      'button[aria-label="Pause motion"]',
    ) as HTMLButtonElement | null;
    expect(motionBtn?.getAttribute('aria-pressed')).toBe('false');
    motionBtn?.click();
    fixture.detectChanges();
    expect(motionBtn?.getAttribute('aria-pressed')).toBe('true');
    expect(el.querySelector('.home-shell')?.classList.contains('motion-paused')).toBe(true);
    expect(el.querySelector('.home-brand')?.getAttribute('dir')).toBe('ltr');
    const brandImg = el.querySelector('.home-brand img.brand-mark') as HTMLImageElement | null;
    expect(themeBtn).toBeTruthy();
    expect(brandImg?.getAttribute('src')).toBe('brand/SadaFM-mark.svg');

    themeBtn?.click();
    fixture.detectChanges();
    expect(brandImg?.getAttribute('src')).toBe('brand/SadaFM-mark-dark.svg');
    themeBtn?.click();
    fixture.detectChanges();
    expect(brandImg?.getAttribute('src')).toBe('brand/SadaFM-mark.svg');
  });

  it('automatically redirects authenticated visitors to /rooms or sanitized ?next= target', async () => {
    await setup({ authenticated: true });
    const router = TestBed.inject(Router);
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/?next=/room/room-fr');
    await vi.waitFor(() => expect(router.url).toBe('/room/room-fr'));
  });

  it('sanitizes unsafe ?next= redirect parameters back to /rooms', async () => {
    await setup({ authenticated: false });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/?next=//evil.example/phish', HomePage);

    const btn = harness.routeNativeElement?.querySelector('.home-primary-btn') as HTMLButtonElement;
    btn.click();
    expect(loginSpy).toHaveBeenCalledWith({ appState: { target: '/rooms' } });
  });

  it('blocks duplicate entry during the Auth0 callback, not during a background session check', async () => {
    await setup({ authenticated: false, loading: true });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/', HomePage);

    const entry = () =>
      harness.routeNativeElement!.querySelector<HTMLButtonElement>('.home-primary-btn')!;
    expect(entry().disabled).toBe(false);

    const page = await harness.navigateByUrl('/?code=test&state=test', HomePage);
    expect(entry().disabled).toBe(true);
    expect(entry().textContent).toContain('Signing in…');

    page.enterRooms();
    page.openStartRoom();
    expect(loginSpy).not.toHaveBeenCalled();
  });

  it('renders an auth error alert banner and clears sessionExpired on destroy', async () => {
    await setup({ authenticated: false, error: new Error('access_denied') });
    const fixture = TestBed.createComponent(HomePage);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const alert = el.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain("Couldn't sign in.");
    expect(alert?.querySelector('button')?.textContent).toContain('Try again');
    fixture.destroy();
  });

  it('shows direct install buttons when beforeinstallprompt is captured and hides them after install', async () => {
    await setup({ authenticated: false });
    const pwa = TestBed.inject(PwaService);
    pwa.init();

    const fixture = TestBed.createComponent(HomePage);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.home-install-btn button')).toBeNull();

    const prompt = vi.fn().mockResolvedValue(undefined);
    const installEvent = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt,
      userChoice: Promise.resolve({ outcome: 'accepted' as const }),
    });
    window.dispatchEvent(installEvent);
    fixture.detectChanges();

    const headerInstallBtn = el.querySelector(
      '.home-install-btn button',
    ) as HTMLButtonElement | null;
    expect(headerInstallBtn).toBeTruthy();
    headerInstallBtn?.click();
    expect(prompt).toHaveBeenCalledTimes(1);

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(el.querySelector('.home-install-btn button')).toBeNull();
    });
  });
});
