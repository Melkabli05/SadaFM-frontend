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
    http.verify();
    Object.assign(environment, { messagingEnabled: original });
  });

  it('keeps the deployment feature flag without an HTTP request', () => {
    const service = setUp(false);
    expect(service.available()).toBe(false);
  });

  it('makes messaging immediately available to every signed-in account', () => {
    const service = setUp(true);
    expect(service.accountId()).toBe('a');
    expect(service.available()).toBe(true);
    expect(service.readSnapshots()).toBe(true);
    account.set('b');
    expect(service.accountId()).toBe('b');
    authenticated.set(false);
    expect(service.available()).toBe(false);
    expect(service.readSnapshots()).toBe(false);
  });
});
