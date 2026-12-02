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
            subscription: of({ endpoint: 'https://push.test/ep-1' }),
            notificationClicks: clicks$.asObservable(),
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

  it('subscribes via SwPush directly and unsubscribes cleanly on logout', async () => {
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

    const logoutPromise = push.unsubscribeOnLogout();
    await vi.waitFor(() => {
      const req = http.expectOne('/api/v1/notifications/push-subscriptions');
      expect(req.request.method).toBe('DELETE');
      expect(req.request.body).toEqual({ endpoint: 'https://push.test/ep-1' });
      req.flush(null);
    });
    await logoutPromise;
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});
