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
    showReadReceipts: false,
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

it('saves contact preferences through the account API without messaging requests', async () => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'],
  });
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
      { provide: ToastNotifier, useValue: { showAction: vi.fn() } },
    ],
  });
  const store = TestBed.inject(PreferencesStore);
  const http = TestBed.inject(HttpTestingController);
  TestBed.tick();
  http.expectOne({ method: 'GET', url }).flush(defaults);
  await Promise.resolve();
  TestBed.tick();

  store.setMessagingPolicy('OFF');
  expect(store.preferences()?.privacy.messagingContactPolicy).toBe('OFF');
  expect(store.messagingPolicySaving()).toBe(true);
  await vi.advanceTimersByTimeAsync(300);
  const write = http.expectOne({ method: 'PATCH', url });
  expect(write.request.body).toEqual({ privacy: { messagingContactPolicy: 'OFF' } });
  write.flush({ ...defaults, privacy: { ...defaults.privacy, messagingContactPolicy: 'OFF' } });
  expect(store.messagingPolicySaving()).toBe(false);
  expect(store.preferences()?.privacy.messagingContactPolicy).toBe('OFF');

  me.set({ id: 'bob' });
  TestBed.tick();
  http.expectOne({ method: 'GET', url }).flush(defaults);
  await Promise.resolve();
  TestBed.tick();
  expect(store.preferences()?.privacy.messagingContactPolicy).toBe('ALLOW_REQUESTS');
  http.expectNone(request => request.url.includes('/conversations/'));
  http.verify();
});

it('does not share read receipts before server-confirmed consent and suppresses them during opt-out', async () => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'],
  });
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      {
        provide: IdentityStore,
        useValue: {
          isAuthenticated: signal(true),
          me: signal({ id: 'alice' }),
        },
      },
      {
        provide: ThemeService,
        useValue: {
          preferenceChanges: new Subject<string>(),
          applySyncedPreference: vi.fn(),
        },
      },
      { provide: ToastNotifier, useValue: { showAction: vi.fn() } },
    ],
  });
  const store = TestBed.inject(PreferencesStore);
  const http = TestBed.inject(HttpTestingController);
  TestBed.tick();
  http.expectOne({ method: 'GET', url }).flush({
    ...defaults,
    privacy: { ...defaults.privacy, showReadReceipts: undefined },
  });
  await Promise.resolve();
  TestBed.tick();

  expect(store.readReceiptsAvailable()).toBe(false);
  expect(store.readReceiptSharingConfirmed()).toBe(false);
  expect(store.update({ privacy: { showReadReceipts: true } })).toBe(true);
  expect(store.readReceiptSaving()).toBe(true);
  expect(store.readReceiptSharingConfirmed()).toBe(false);
  await vi.advanceTimersByTimeAsync(300);
  const enable = http.expectOne({ method: 'PATCH', url });
  expect(enable.request.body).toEqual({ privacy: { showReadReceipts: true } });
  enable.flush({
    ...defaults,
    privacy: { ...defaults.privacy, showReadReceipts: true },
  });
  expect(store.readReceiptsAvailable()).toBe(true);
  expect(store.readReceiptSharingConfirmed()).toBe(true);

  expect(store.update({ privacy: { showReadReceipts: false } })).toBe(true);
  expect(store.readReceiptSharingConfirmed()).toBe(false);
  await vi.advanceTimersByTimeAsync(300);
  const disable = http.expectOne({ method: 'PATCH', url });
  expect(disable.request.body).toEqual({
    privacy: { showReadReceipts: false },
  });
  disable.flush(defaults);
  expect(store.readReceiptSaving()).toBe(false);
  expect(store.readReceiptSharingConfirmed()).toBe(false);
  http.verify();
});
