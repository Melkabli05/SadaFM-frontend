import { TestBed } from '@angular/core/testing';
import { NavigationEnd, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { vi } from 'vitest';
import { environment } from '../../../environments/environment';
import { GoogleAnalyticsService } from './google-analytics';

describe('Google Analytics transport', () => {
  const measurement = Object.getOwnPropertyDescriptor(environment, 'gaMeasurementId')!;
  const events = new Subject<NavigationEnd>();
  const router = { url: '/', events };
  const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();

  function hits(): URLSearchParams[] {
    return fetchMock.mock.calls.map(([url]) => new URL(url).searchParams);
  }

  beforeEach(() => {
    Object.defineProperty(environment, 'gaMeasurementId', { ...measurement, value: 'G-TEST' });
    localStorage.clear();
    sessionStorage.clear();
    router.url = '/';
    vi.useFakeTimers();
    fetchMock.mockReset().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    TestBed.configureTestingModule({
      providers: [{ provide: Router, useValue: router }],
    });
  });

  afterEach(() => {
    Object.defineProperty(environment, 'gaMeasurementId', measurement);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('removes legacy profile enrichment and sends one minimal page view per navigation', () => {
    localStorage.setItem('sadafm_ga_up', JSON.stringify({
      native_language: 'ar', target_language: 'en', level: 'intermediate',
      push_state: 'subscribed', auth_provider: 'external',
    }));
    vi.spyOn(document, 'referrer', 'get').mockReturnValue('https://referrer.example/private/path?token=hidden');
    const service = TestBed.inject(GoogleAnalyticsService);
    service.init();
    events.next(new NavigationEnd(1, '/', '/'));
    events.next(new NavigationEnd(2, '/notifications', '/notifications'));
    events.next(new NavigationEnd(3, '/notifications?tab=all', '/notifications?tab=all'));
    const records = hits();
    const pages = records.filter((params) => params.get('en') === 'page_view');
    expect(pages.map((params) => new URL(params.get('dl')!).pathname)).toEqual(['/', '/notifications']);
    expect(pages[0]?.get('dr')).toBe('https://referrer.example');
    expect(pages[1]?.get('dr')).toBe(location.origin + '/');
    expect(pages[1]?.get('ep.surface')).toBe('notifications');
    expect(records.every((params) => [...params.keys()].every((key) => !key.startsWith('up.')))).toBe(true);
    expect(records.every((params) => params.get('ngsw-bypass') === 'true')).toBe(true);
    expect(localStorage.getItem('sadafm_ga_up')).toBeNull();
    expect(fetchMock.mock.calls.every(([, options]) =>
      options?.referrerPolicy === 'no-referrer' && options.credentials === 'omit',
    )).toBe(true);
  });

  it('templates private navigation and never uses document titles or raw external link paths', () => {
    const title = document.title;
    document.title = 'Private display name';
    try {
      router.url = '/chats/private-conversation?search=hidden';
      const service = TestBed.inject(GoogleAnalyticsService);
      service.init();
      events.next(new NavigationEnd(1, '/profile/sample-person', '/profile/sample-person'));
      service.sendEvent('support_clicked', { link_url: 'https://help.example/private/account?token=hidden' });
      const requests = hits().map((params) => [...params.values()].join(' ')).join('\n');
      expect(requests).toContain(location.origin + '/chats');
      expect(requests).toContain(location.origin + '/profile/:profile_id');
      expect(requests).toContain('https://help.example');
      expect(requests).not.toMatch(/private-conversation|sample-person|Private display name|hidden|private\/account/);
    } finally {
      document.title = title;
    }
  });

  it('does not retry or pile on when the browser rejects a request, and resumes on a later event', async () => {
    const service = TestBed.inject(GoogleAnalyticsService);
    service.init();
    fetchMock.mockClear().mockRejectedValueOnce(new TypeError('Collector unavailable'));
    expect(service.sendEvent('example_action')).toBe(true);
    await Promise.resolve();
    expect(service.sendEvent('example_action')).toBe(false);
    events.next(new NavigationEnd(1, '/notifications', '/notifications'));
    await vi.advanceTimersByTimeAsync(59_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1_000);
    expect(service.sendEvent('example_action')).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not send page views or events when consent is already denied', () => {
    localStorage.setItem('sadafm_analytics_consent', 'denied');
    const service = TestBed.inject(GoogleAnalyticsService);
    service.init();
    events.next(new NavigationEnd(1, '/notifications', '/notifications'));
    expect(service.sendEvent('example_action')).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
