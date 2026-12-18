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
    expect(service.canNavigate()).toBe(false);
  });

  it('keeps the Chats destination visible while the application user ID is loading', () => {
    account.set(null);
    const service = setUp(true);
    expect(service.canNavigate()).toBe(true);
    expect(service.available()).toBe(false);
    expect(service.accountId()).toBeNull();

    account.set('a');
    expect(service.canNavigate()).toBe(true);
    expect(service.available()).toBe(true);
  });

  it('makes messaging immediately available to every signed-in account', () => {
    const service = setUp(true);
    expect(service.accountId()).toBe('a');
    expect(service.available()).toBe(true);
    expect(service.canNavigate()).toBe(true);
    account.set('b');
    expect(service.accountId()).toBe('b');
    authenticated.set(false);
    expect(service.available()).toBe(false);
    expect(service.canNavigate()).toBe(false);
  });
});
