import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { afterEach, expect, it, vi } from 'vitest';
import { IdentityStore } from '../auth/identity';
import { ThemeService } from '../services/theme';
import { ToastNotifier } from '../services/toast-notifier';
import { PreferencesStore, type UserPreferences } from './preferences.store';

const url = '/api/v1/users/me/preferences';
const defaults: UserPreferences = {
  theme: 'SYSTEM',
  uiLanguage: 'en',
  roomLanguages: [],
  notifications: {
    hostWentLive: true,
    roomDirectInvite: true,
    commentMentions: true,
    commentReply: true,
    newFollower: true,
    stageHandRaiseSound: true,
    stageHandRaiseVibration: false,
    privateMessages: true,
    messageRequests: true,
    messagePreviews: false,
    messageSounds: false,
  },
  privacy: {
    allowRoomInvites: 'EVERYONE',
    showOnlineStatus: true,
    messagingContactPolicy: 'ALLOW_REQUESTS',
  },
  engagement: { personalizationEnabled: false, preferredCategories: [] },
};

afterEach(() => {
  vi.useRealTimers();
  localStorage.removeItem('SadaFM:ui-language');
  document.documentElement.lang = '';
  document.documentElement.dir = '';
});

it('batches optimistic changes and restores the saved preferences after a failed write', async () => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'],
  });
  const showAction = vi.fn();
  const preferenceChanges = new Subject<string>();
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      {
        provide: IdentityStore,
        useValue: { isAuthenticated: signal(true), me: signal({ id: 'alice' }) },
      },
      { provide: ThemeService, useValue: { preferenceChanges, applySyncedPreference: vi.fn() } },
      { provide: ToastNotifier, useValue: { showAction } },
    ],
  });
  const store = TestBed.inject(PreferencesStore);
  const http = TestBed.inject(HttpTestingController);
  TestBed.tick();
  const { roomLanguages, ...response } = defaults;
  http.expectOne({ method: 'GET', url }).flush(response);
  await Promise.resolve();
  TestBed.tick();

  expect(store.preferences()?.roomLanguages).toEqual(roomLanguages);
  expect(document.documentElement.lang).toBe('en');
  expect(document.documentElement.dir).toBe('ltr');
  expect(store.update({ notifications: { newFollower: false } })).toBe(true);
  expect(store.update({ notifications: { hostWentLive: false } })).toBe(true);
  expect(store.update({ privacy: { messagingContactPolicy: 'MUTUALS' } })).toBe(true);
  expect(store.preferences()?.privacy.messagingContactPolicy).toBe('MUTUALS');
  expect(store.preferences()?.notifications.newFollower).toBe(false);
  await vi.advanceTimersByTimeAsync(300);

  const write = http.expectOne({ method: 'PATCH', url });
  expect(write.request.body).toEqual({
    notifications: { newFollower: false, hostWentLive: false },
    privacy: { messagingContactPolicy: 'MUTUALS' },
  });
  write.flush(null, { status: 503, statusText: 'Unavailable' });
  expect(store.preferences()?.notifications).toEqual(defaults.notifications);
  expect(store.preferences()?.privacy).toEqual(defaults.privacy);
  expect(showAction).toHaveBeenCalledOnce();
  http.verify();
});

it('loads and saves the real legacy policy only from Privacy & safety without disturbing other preferences', async () => {
  const messagingUrl = '/api/v1/conversations/privacy';
  const showAction = vi.fn();
  const me = signal({ id: 'alice' });
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: IdentityStore, useValue: { isAuthenticated: signal(true), me } },
      {
        provide: ThemeService,
        useValue: { preferenceChanges: new Subject<string>(), applySyncedPreference: vi.fn() },
      },
      { provide: ToastNotifier, useValue: { showAction } },
    ],
  });
  const store = TestBed.inject(PreferencesStore);
  const http = TestBed.inject(HttpTestingController);
  const legacyDefaults = {
    ...defaults,
    privacy: { allowRoomInvites: 'FOLLOWING', showOnlineStatus: true },
  };
  TestBed.tick();
  http.expectOne({ method: 'GET', url }).flush(legacyDefaults);
  await Promise.resolve();
  TestBed.tick();
  expect(store.preferences()?.privacy.messagingContactPolicy).toBeUndefined();
  http.expectNone(messagingUrl);

  store.setPrivacyPanel(true);
  TestBed.tick();
  await Promise.resolve();
  TestBed.tick();
  http.expectOne({ method: 'GET', url: messagingUrl }).flush({
    eligible: true,
    contactPolicy: 'OFF',
  });
  await Promise.resolve();
  TestBed.tick();
  expect(store.preferences()?.privacy.messagingContactPolicy).toBe('OFF');
  store.setMessagingPolicy('MUTUALS');
  expect(store.preferences()?.privacy.messagingContactPolicy).toBe('MUTUALS');
  expect(store.messagingPolicySaving()).toBe(true);
  const first = http.expectOne({ method: 'PUT', url: messagingUrl });
  expect(first.request.body).toEqual({ contactPolicy: 'MUTUALS' });
  first.flush(null, { status: 503, statusText: 'Unavailable' });
  expect(store.preferences()?.privacy.messagingContactPolicy).toBe('OFF');
  expect(store.messagingPolicySaving()).toBe(false);
  expect(showAction).toHaveBeenCalledOnce();

  store.setMessagingPolicy('ALLOW_REQUESTS');
  http.expectOne({ method: 'PUT', url: messagingUrl }).flush(null);
  expect(store.preferences()?.privacy).toEqual({
    ...legacyDefaults.privacy,
    messagingContactPolicy: 'ALLOW_REQUESTS',
  });
  http.expectNone({ method: 'PATCH', url });
  me.set({ id: 'bob' });
  TestBed.tick();
  expect(store.preferences()?.privacy.messagingContactPolicy).toBeUndefined();
  http.expectOne({ method: 'GET', url }).flush(defaults);
  TestBed.tick();
  http.expectNone(messagingUrl);
  http.verify();
});
