import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';
import type { MessagePayload } from 'firebase/messaging';
import { vi } from 'vitest';
import { Subject } from 'rxjs';
import { ChatsApi } from '../../chats/data-access/chats.api';
import { PwaService } from '../../../core/services/pwa';
import { environment } from '../../../../environments/environment';
import {
  FIREBASE_MESSAGING_SDK,
  type FirebaseMessagingSdk,
  PushNotificationsService,
} from './push-notifications.service';

const getToken = vi.fn<FirebaseMessagingSdk['getToken']>();
const getMessaging = vi.fn(() => ({}));
const deleteToken = vi.fn<FirebaseMessagingSdk['deleteToken']>().mockResolvedValue(true);
const onMessage = vi.fn<FirebaseMessagingSdk['onMessage']>(() => () => undefined);
const mockSdk = {
  getApps: vi.fn(() => []),
  getApp: vi.fn(),
  initializeApp: vi.fn(() => ({ name: '[DEFAULT]' })),
  getMessaging,
  getToken,
  deleteToken,
  onMessage,
} as unknown as FirebaseMessagingSdk;

const TEST_FIREBASE_CONFIG = {
  apiKey: 'test-api-key',
  authDomain: 'test.firebaseapp.com',
  projectId: 'sadafm-push-test',
  storageBucket: 'test.firebasestorage.app',
  messagingSenderId: '123456',
  appId: '1:123456:web:abcdef',
  vapidKey: 'BTestFcmVapidKey',
};

describe('PushNotificationsService', () => {
  const navigateByUrl = vi.fn().mockResolvedValue(true);
  const isStandalone = signal(false);
  const mockNotification = {
    permission: 'default' as NotificationPermission,
    requestPermission: vi.fn(),
  };

  const originalFirebase = environment.firebase;
  const originalNotification = globalThis.Notification;

  const fcmRegistration = { scope: '/firebase-cloud-messaging-push-scope' };
  const pmGetSubscription = vi.fn().mockResolvedValue(null);
  const mockRegister = vi.fn().mockResolvedValue(fcmRegistration);
  const mockGetRegistration = vi.fn((scope?: string) =>
    scope === '/firebase-cloud-messaging-push-scope'
      ? Promise.resolve(undefined)
      : Promise.resolve({ pushManager: { getSubscription: pmGetSubscription } }),
  );
  const swListeners = new Map<string, Set<(event: MessageEvent<unknown>) => void>>();
  const mockServiceWorker = {
    controller: null,
    ready: Promise.resolve({ pushManager: { getSubscription: pmGetSubscription } }),
    getRegistration: mockGetRegistration,
    register: mockRegister,
    addEventListener: (type: string, cb: (event: MessageEvent<unknown>) => void) => {
      const set = swListeners.get(type) ?? new Set();
      set.add(cb);
      swListeners.set(type, set);
    },
    removeEventListener: (type: string, cb: (event: MessageEvent<unknown>) => void) => {
      swListeners.get(type)?.delete(cb);
    },
  };

  let onMessageCb: ((payload: MessagePayload) => void) | null = null;
  let restoreServiceWorker: (() => void) | null = null;
  const emitSwMessage = (data: unknown) => {
    swListeners.get('message')?.forEach((cb) => cb({ data } as MessageEvent<unknown>));
  };

  beforeEach(() => {
    localStorage.clear();
    swListeners.clear();
    onMessageCb = null;
    navigateByUrl.mockReset().mockResolvedValue(true);
    mockNotification.permission = 'default';
    mockNotification.requestPermission.mockReset().mockImplementation(async () => {
      // Like the real API, granting flips the permission flag.
      mockNotification.permission = 'granted';
      return 'granted';
    });
    pmGetSubscription.mockReset().mockResolvedValue(null);
    mockRegister.mockReset().mockResolvedValue(fcmRegistration);
    mockGetRegistration.mockClear();
    isStandalone.set(false);
    Object.assign(environment, { firebase: { ...TEST_FIREBASE_CONFIG } });
    Reflect.set(globalThis, 'Notification', mockNotification);

    getToken.mockReset().mockResolvedValue('fcm-test-token-1');
    getMessaging.mockClear();
    deleteToken.mockReset().mockResolvedValue(true);
    onMessage.mockReset().mockImplementation((_msg, cb) => {
      onMessageCb = cb as (payload: MessagePayload) => void;
      return () => undefined;
    });

    const originalSwDescriptor = Object.getOwnPropertyDescriptor(navigator, 'serviceWorker');
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: mockServiceWorker,
    });
    Object.defineProperty(window, 'PushManager', {
      configurable: true,
      value: class {},
    });
    // Restore the real navigator.serviceWorker after each test.
    restoreServiceWorker = () => {
      if (originalSwDescriptor) {
        Object.defineProperty(navigator, 'serviceWorker', originalSwDescriptor);
      } else {
        Reflect.deleteProperty(navigator, 'serviceWorker');
      }
      Reflect.deleteProperty(window, 'PushManager');
    };

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: FIREBASE_MESSAGING_SDK, useValue: mockSdk },
        { provide: PwaService, useValue: { isStandalone: isStandalone.asReadonly() } },
        { provide: Router, useValue: { navigateByUrl } },
      ],
    });
  });

  afterEach(() => {
    Object.assign(environment, { firebase: originalFirebase });
    if (originalNotification === undefined) {
      Reflect.deleteProperty(globalThis, 'Notification');
    } else {
      Reflect.set(globalThis, 'Notification', originalNotification);
    }
    restoreServiceWorker?.();
    restoreServiceWorker = null;
    TestBed.inject(HttpTestingController).verify();
  });

  describe('cold messaging push navigation', () => {
    const handoffPath = '/__sadafm_messaging_push_handoff__';
    const route = {
      url: '/chats',
      navigate: vi.fn().mockResolvedValue(true),
      events: new Subject<NavigationEnd | NavigationStart>(),
    };
    const chats = { details: vi.fn(), pendingRequest: vi.fn() };
    let pending: Record<string, unknown> | null;
    let lockDescriptor: PropertyDescriptor | undefined;
    let cacheRead: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      route.url = '/chats';
      route.navigate.mockClear();
      chats.details
        .mockReset()
        .mockResolvedValue({ conversationId: 'thread-1', status: 'ACTIVE' });
      chats.pendingRequest.mockReset().mockResolvedValue({
        conversationId: 'thread-1',
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      });
      TestBed.overrideProvider(Router, { useValue: route });
      TestBed.overrideProvider(ChatsApi, { useValue: chats });
      pending = {
        accountId: 'account-a',
        conversationId: 'thread-1',
        kind: 'MESSAGE',
        expiresAt: Date.now() + 30_000,
      };
      cacheRead = vi.fn(async (key: URL) =>
        pending && key.pathname === handoffPath ? new Response(JSON.stringify(pending)) : undefined,
      );
      vi.stubGlobal('caches', {
        open: async () => ({
          match: cacheRead,
          put: async () => undefined,
          delete: async (key: URL) => {
            if (key.pathname === handoffPath) pending = null;
            return true;
          },
        }),
      });
      lockDescriptor = Object.getOwnPropertyDescriptor(navigator, 'locks');
      let queue: Promise<unknown> = Promise.resolve();
      Object.defineProperty(navigator, 'locks', {
        configurable: true,
        value: {
          request: <T>(_name: string, operation: () => Promise<T>) => {
            const result = queue.then(operation);
            queue = result.catch(() => undefined);
            return result;
          },
        },
      });
    });

    afterEach(() => {
      vi.unstubAllGlobals();
      if (lockDescriptor) Object.defineProperty(navigator, 'locks', lockDescriptor);
      else Reflect.deleteProperty(navigator, 'locks');
    });

    it('claims once for the signed-in account and opens the authorized active thread', async () => {
      route.url = '/';
      const push = TestBed.inject(PushNotificationsService);
      push.setMessagingPushAccount('account-a');
      expect(chats.details).not.toHaveBeenCalled();
      route.events.next(new NavigationStart(1, '/chats'));
      route.url = '/chats';
      route.events.next(new NavigationEnd(1, '/chats', '/chats'));
      push.setMessagingPushAccount('account-a');
      await vi.waitFor(() => expect(route.navigate).toHaveBeenCalledWith(['/chats', 'thread-1']));
      expect(chats.details).toHaveBeenCalledTimes(1);
      expect(route.navigate).toHaveBeenCalledTimes(1);
      expect(pending).toBeNull();
    });

    it('revalidates pending requests before opening the Requests view', async () => {
      pending!['kind'] = 'REQUEST';
      chats.details.mockResolvedValue({ conversationId: 'thread-1', status: 'PENDING' });
      TestBed.inject(PushNotificationsService).setMessagingPushAccount('account-a');
      await vi.waitFor(() =>
        expect(route.navigate).toHaveBeenCalledWith(['/chats', 'thread-1'], {
          queryParams: { view: 'requests' },
        }),
      );
      expect(chats.pendingRequest).toHaveBeenCalledWith('thread-1', { timeoutMs: 8000 });
    });

    it('stays in Chats if the request is no longer available', async () => {
      pending!['kind'] = 'REQUEST';
      chats.details.mockResolvedValue({ conversationId: 'thread-1', status: 'PENDING' });
      chats.pendingRequest.mockRejectedValue(new Error('Request expired'));
      TestBed.inject(PushNotificationsService).setMessagingPushAccount('account-a');
      await vi.waitFor(() => expect(chats.pendingRequest).toHaveBeenCalledWith('thread-1', { timeoutMs: 8000 }));
      expect(route.navigate).not.toHaveBeenCalled();
    });

    it.each(['expired', 'other account'])('ignores a handoff for %s', async (reason) => {
      if (reason === 'expired') pending!['expiresAt'] = Date.now() - 1;
      else pending!['accountId'] = 'account-b';
      TestBed.inject(PushNotificationsService).setMessagingPushAccount('account-a');
      await vi.waitFor(() => expect(pending).toBeNull());
      expect(chats.details).not.toHaveBeenCalled();
      expect(route.navigate).not.toHaveBeenCalled();
    });

    it('does not open a thread if the account switches while checking access', async () => {
      let resolveDetails!: (detail: { conversationId: string; status: string }) => void;
      chats.details.mockReturnValue(new Promise((resolve) => { resolveDetails = resolve; }));
      const push = TestBed.inject(PushNotificationsService);
      push.setMessagingPushAccount('account-a');
      await vi.waitFor(() => expect(chats.details).toHaveBeenCalled());
      push.setMessagingPushAccount('account-b');
      resolveDetails({ conversationId: 'thread-1', status: 'ACTIVE' });
      await Promise.resolve();
      expect(route.navigate).not.toHaveBeenCalled();
    });
  });

  it('tracks high intent and permanent dismissal for soft-ask prompt', () => {
    const push = TestBed.inject(PushNotificationsService);
    expect(push.shouldShowSoftAsk()).toBe(false);

    push.recordHighIntent();
    expect(push.shouldShowSoftAsk()).toBe(true);

    push.dismissSoftAsk();
    expect(push.shouldShowSoftAsk()).toBe(false);
  });

  it('reports push as unsupported without Firebase config', () => {
    Object.assign(environment, {
      firebase: {
        apiKey: '',
        authDomain: '',
        projectId: '',
        storageBucket: '',
        messagingSenderId: '',
        appId: '',
        vapidKey: '',
      },
    });
    const push = TestBed.inject(PushNotificationsService);
    expect(push.capability()).toBe('unsupported');
    expect(push.shouldShowSoftAsk()).toBe(false);
  });

  it('does not initialize Firebase Messaging when browser push APIs are unavailable', () => {
    Reflect.deleteProperty(navigator, 'serviceWorker');
    Reflect.deleteProperty(window, 'PushManager');

    const push = TestBed.inject(PushNotificationsService);

    expect(push.capability()).toBe('unsupported');
    expect(getMessaging).not.toHaveBeenCalled();
  });

  it('subscribes via FCM getToken, auto-heals granted tokens once, and cleans up on logout', async () => {
    const push = TestBed.inject(PushNotificationsService);
    const http = TestBed.inject(HttpTestingController);

    let okResult: boolean | undefined;
    push.requestAndSubscribe((ok) => {
      okResult = ok;
    });
    // Permission is requested synchronously so the user gesture is preserved.
    expect(mockNotification.requestPermission).toHaveBeenCalledTimes(1);

    await vi.waitFor(() => {
      expect(getToken).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          vapidKey: 'BTestFcmVapidKey',
          serviceWorkerRegistration: fcmRegistration,
        }),
      );
      const req = http.expectOne('/api/v1/notifications/push-subscriptions');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ token: 'fcm-test-token-1', platform: 'web' });
      req.flush(null);
    });
    await vi.waitFor(() => expect(okResult).toBe(true));
    expect(push.isSubscribed()).toBe(true);

    // Permission was already flipped to granted by the requestPermission mock.
    // When already synced in session, syncIfGranted avoids redundant POSTs
    await push.syncIfGranted(true);
    http.expectNone('/api/v1/notifications/push-subscriptions');

    const logoutPromise = push.unsubscribeOnLogout();
    await vi.waitFor(() => {
      const req = http.expectOne('/api/v1/notifications/push-subscriptions');
      expect(req.request.method).toBe('DELETE');
      expect(req.request.body).toEqual({ token: 'fcm-test-token-1' });
      req.flush(null);
    });
    await logoutPromise;
    expect(deleteToken).toHaveBeenCalledTimes(1);
    expect(push.isSubscribed()).toBe(false);

    // After logout cleared the synced token, syncIfGranted re-registers once
    const syncPromise = push.syncIfGranted(true);
    await vi.waitFor(() => {
      const req = http.expectOne('/api/v1/notifications/push-subscriptions');
      expect(req.request.method).toBe('POST');
      req.flush(null);
    });
    await syncPromise;
  });

  it('routes FCM foreground messages and worker clicks, derives type routes', () => {
    const push = TestBed.inject(PushNotificationsService);

    expect(onMessageCb).not.toBeNull();
    onMessageCb?.({
      from: 'fcm-test',
      collapseKey: 'test',
      messageId: 'm-101',
      notification: { title: 'Sami went live', body: 'French café' },
      data: {
        notificationId: 'n-101',
        type: 'HOST_WENT_LIVE',
        referenceId: 'r-101',
        actorName: 'Sami',
      },
    });
    expect(push.incomingPush()?.item?.id).toBe('n-101');
    expect(push.incomingPush()?.item?.type).toBe('HOST_WENT_LIVE');
    expect(push.incomingPush()?.item?.actorName).toBe('Sami');

    emitSwMessage({
      type: 'SADA_PUSH_CLICK',
      notificationId: 'n-99',
      url: '/room/r-99',
      data: { type: 'ROOM_DIRECT_INVITE', referenceId: 'r-99' },
    });
    expect(navigateByUrl).toHaveBeenCalledWith('/room/r-99');
    expect(push.clickedNotification()?.id).toBe('n-99');

    emitSwMessage({
      type: 'SADA_PUSH_CLICK',
      notificationId: 'n-100',
      data: { type: 'NEW_FOLLOWER', actorName: 'Nadia' },
    });
    expect(navigateByUrl).toHaveBeenCalledWith('/people?q=Nadia');
    expect(push.clickedNotification()?.type).toBe('NEW_FOLLOWER');
  });

  it('recreates missing token when permission is already granted and respects disablePush opt-out', async () => {
    mockNotification.permission = 'granted';

    const push = TestBed.inject(PushNotificationsService);
    const http = TestBed.inject(HttpTestingController);

    expect(push.isSubscribed()).toBe(false);

    const syncPromise = push.syncIfGranted(true);
    await vi.waitFor(() => {
      expect(getToken).toHaveBeenCalled();
      const req = http.expectOne('/api/v1/notifications/push-subscriptions');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toMatchObject({
        token: 'fcm-test-token-1',
        platform: 'web',
      });
      req.flush(null);
    });
    await syncPromise;
    expect(push.isSubscribed()).toBe(true);

    // Pausing push sets opt-out flag, deletes the token server-side, and
    // blocks auto syncIfGranted until explicit re-enable
    const disablePromise = push.disablePush();
    await vi.waitFor(() => {
      const req = http.expectOne('/api/v1/notifications/push-subscriptions');
      expect(req.request.method).toBe('DELETE');
      expect(req.request.body).toEqual({ token: 'fcm-test-token-1' });
      req.flush(null);
    });
    expect(await disablePromise).toBe(true);
    expect(deleteToken).toHaveBeenCalledTimes(1);
    expect(push.isSubscribed()).toBe(false);
    expect(push.optedOut()).toBe(true);

    await push.syncIfGranted(true);
    http.expectNone('/api/v1/notifications/push-subscriptions');

    // Re-enabling via requestAndSubscribe clears opt-out synchronously
    getToken.mockResolvedValue('fcm-test-token-2');
    let reenabled = false;
    push.requestAndSubscribe((ok) => {
      reenabled = ok;
    });
    await vi.waitFor(() => {
      const req = http.expectOne('/api/v1/notifications/push-subscriptions');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toMatchObject({ token: 'fcm-test-token-2' });
      req.flush(null);
    });
    await vi.waitFor(() => expect(reenabled).toBe(true));
    expect(push.optedOut()).toBe(false);
    expect(push.isSubscribed()).toBe(true);
  });

  it('registers the FCM worker under its own scope and unsubscribes legacy VAPID subscriptions', async () => {
    const legacyUnsubscribe = vi.fn().mockResolvedValue(true);
    pmGetSubscription.mockResolvedValue({ unsubscribe: legacyUnsubscribe });
    getToken.mockResolvedValue('fcm-test-token-9');

    const push = TestBed.inject(PushNotificationsService);
    const http = TestBed.inject(HttpTestingController);

    let okResult: boolean | undefined;
    push.requestAndSubscribe((ok) => {
      okResult = ok;
    });
    await vi.waitFor(() => {
      expect(mockRegister).toHaveBeenCalledWith('/firebase-messaging-sw.js', {
        scope: '/firebase-cloud-messaging-push-scope',
      });
      expect(legacyUnsubscribe).toHaveBeenCalledTimes(1);
      expect(getToken).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ serviceWorkerRegistration: fcmRegistration }),
      );
      const req = http.expectOne('/api/v1/notifications/push-subscriptions');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toMatchObject({ token: 'fcm-test-token-9' });
      req.flush(null);
    });
    await vi.waitFor(() => expect(okResult).toBe(true));
    expect(push.isSubscribed()).toBe(true);
  });
});
