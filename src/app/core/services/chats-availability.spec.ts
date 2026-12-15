import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { IdentityStore } from '../auth/identity';
import { ChatsAvailability } from './chats-availability';

describe('ChatsAvailability', () => {
  const account = signal<string | null>('a');
  const authenticated = signal(true);
  const original = environment.messagingEnabled;
  const path = '/api/v1/conversations/privacy';
  let http: HttpTestingController;

  function setUp(enabled: boolean) {
    Object.assign(environment, { messagingEnabled: enabled });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: IdentityStore, useValue: { isAuthenticated: authenticated, userId: account } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    return TestBed.inject(ChatsAvailability);
  }

  beforeEach(() => {
    account.set('a');
    authenticated.set(true);
  });

  afterEach(() => {
    http.verify({ ignoreCancelled: true });
    Object.assign(environment, { messagingEnabled: original });
  });

  it('does not contact the backend with the frontend gate off', () => {
    const service = setUp(false);
    TestBed.tick();
    http.expectNone(path);
    expect(service.available()).toBe(false);
  });

  it('hides Chats when the backend feature is off or eligibility is denied', async () => {
    const service = setUp(true);
    TestBed.tick();
    http.expectOne(path).flush('', { status: 404, statusText: 'Not Found' });
    await Promise.resolve();
    expect(service.available()).toBe(false);

    service.retry();
    TestBed.tick();
    http.expectOne(path).flush({ eligible: false });
    expect(service.available()).toBe(false);
  });

  it('immediately hides the prior account and verifies eligibility for the new account', async () => {
    const service = setUp(true);
    TestBed.tick();
    http.expectOne(path).flush({ eligible: true });
    await Promise.resolve();
    expect(service.accountId()).toBe('a');
    account.set('b');
    expect(service.accountId()).toBeNull();
    TestBed.tick();
    const request = http.expectOne(path);
    authenticated.set(false);
    TestBed.tick();
    expect(request.cancelled).toBe(true);
    expect(service.available()).toBe(false);
  });
});
