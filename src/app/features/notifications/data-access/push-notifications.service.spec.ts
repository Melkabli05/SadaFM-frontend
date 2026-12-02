import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { SwPush } from '@angular/service-worker';
import { of, Subject } from 'rxjs';
import { vi } from 'vitest';
import { PwaService } from '../../../core/services/pwa';
import { environment } from '../../../../environments/environment';
import { PushNotificationsService } from './push-notifications.service';

describe('PushNotificationsService', () => {
  const clicks$ = new Subject<{ action: string; notification: NotificationOptions & { title: string } }>();
  const messages$ = new Subject<object>();
  const requestSubscription = vi.fn();
  const unsubscribe = vi.fn().mockResolvedValue(undefined);
  const navigateByUrl = vi.fn().mockResolvedValue(true);
  const isStandalone = signal(false);

  const originalVapid = environment.vapidPublicKey;
  const originalNotification = globalThis.Notification;

  beforeEach(() => {
    localStorage.clear();
    requestSubscription.mockReset();
    unsubscribe.mockReset().mockResolvedValue(undefined);
    navigateByUrl.mockReset().mockResolvedValue(true);
    isStandalone.set(false);
    Object.assign(environment, { vapidPublicKey: 'BTestVapidPublicKey' });
    Reflect.set(globalThis, 'Notification', { permission: 'default' });

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PwaService, useValue: { isStandalone: isStandalone.asReadonly() } },
        { provide: Router, useValue: { navigateByUrl } },
        {
          provide: SwPush,
          useValue: {
            isEnabled: true,
            subscription: of({
              endpoint: 'https://push.test/ep-1',
              getKey: () => new Uint8Array([1, 2, 3, 4]).buffer,
            }),
            notificationClicks: clicks$.asObservable(),
            messages: messages$.asObservable(),
            requestSubscription,
            unsubscribe,
          },
        },
      ],
    });
  });

  afterEach(() => {
    Object.assign(environment, { vapidPublicKey: originalVapid });
    if (originalNotification === undefined) {
      Reflect.deleteProperty(globalThis, 'Notification');
    } else {
      Reflect.set(globalThis, 'Notification', originalNotification);
    }
    TestBed.inject(HttpTestingController).verify();
  });

  it('tracks high intent and permanent dismissal for soft-ask prompt', () => {
    const push = TestBed.inject(PushNotificationsService);
    expect(push.shouldShowSoftAsk()).toBe(false);

    push.recordHighIntent();
    expect(push.shouldShowSoftAsk()).toBe(true);

    push.dismissSoftAsk();
    expect(push.shouldShowSoftAsk()).toBe(false);
  });

  it('subscribes via SwPush directly, auto-heals granted subscriptions once, and cleans up on logout', async () => {
    const fakeKey = new Uint8Array([1, 2, 3, 4]).buffer;
    requestSubscription.mockResolvedValue({
      endpoint: 'https://push.test/ep-1',
      getKey: () => fakeKey,
    });

    const push = TestBed.inject(PushNotificationsService);
    const http = TestBed.inject(HttpTestingController);

    let okResult: boolean | undefined;
    push.requestAndSubscribe((ok) => {
      okResult = ok;
    });
    expect(requestSubscription).toHaveBeenCalledWith({ serverPublicKey: 'BTestVapidPublicKey' });

    await vi.waitFor(() => {
      const req = http.expectOne('/api/v1/notifications/push-subscriptions');
      expect(req.request.method).toBe('POST');
      req.flush(null);
    });
    await vi.waitFor(() => expect(okResult).toBe(true));

    // When already synced in session, syncIfGranted avoids redundant POSTs
    Reflect.set(globalThis, 'Notification', { permission: 'granted' });
    await push.syncIfGranted(true);
    http.expectNone('/api/v1/notifications/push-subscriptions');

    const logoutPromise = push.unsubscribeOnLogout();
    await vi.waitFor(() => {
      const req = http.expectOne('/api/v1/notifications/push-subscriptions');
      expect(req.request.method).toBe('DELETE');
      expect(req.request.body).toEqual({ endpoint: 'https://push.test/ep-1' });
      req.flush(null);
    });
    await logoutPromise;
    expect(unsubscribe).toHaveBeenCalledTimes(1);

    // After logout cleared syncedEndpoint, syncIfGranted re-registers once
    const syncPromise = push.syncIfGranted(true);
    await vi.waitFor(() => {
      const req = http.expectOne('/api/v1/notifications/push-subscriptions');
      expect(req.request.method).toBe('POST');
      req.flush(null);
    });
    await syncPromise;
  });

  it('routes fallback push notification URLs, derives type routes, and emits foreground messages', () => {
    const push = TestBed.inject(PushNotificationsService);
    clicks$.next({
      action: 'default',
      notification: {
        title: 'Alice invited you',
        data: { url: '/room/r-99', notificationId: 'n-99', type: 'ROOM_DIRECT_INVITE', referenceId: 'r-99' },
      },
    });

    expect(navigateByUrl).toHaveBeenCalledWith('/room/r-99');
    expect(push.clickedNotification()?.id).toBe('n-99');

    clicks$.next({
      action: 'default',
      notification: {
        title: 'Nadia followed you',
        data: { notificationId: 'n-100', type: 'NEW_FOLLOWER', actorName: 'Nadia' },
      },
    });
    expect(navigateByUrl).toHaveBeenCalledWith('/people?q=Nadia');
    expect(push.clickedNotification()?.type).toBe('NEW_FOLLOWER');

    messages$.next({
      notification: {
        title: 'Sami went live',
        body: 'French café',
        data: { notificationId: 'n-101', type: 'HOST_WENT_LIVE', referenceId: 'r-101', actorName: 'Sami' },
      },
    });
    expect(push.incomingPush()?.item?.id).toBe('n-101');
    expect(push.incomingPush()?.item?.type).toBe('HOST_WENT_LIVE');
  });
});
