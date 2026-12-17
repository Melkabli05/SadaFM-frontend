import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IdentityStore } from '../../../core/auth/identity';
import { SocialRelationshipStore } from '../../../core/auth/social-relationship.store';
import { API_BASE_URL } from '../../../core/http/api-base-url.token';
import { PEOPLE_SEARCH_DEBOUNCE_MS } from '../../people/constants/people.constants';
import { createRecipientSearch, type PickerRecipient } from './chat-recipient-suggestions';

describe('Chat recipient search', () => {
  const account = signal('me');
  const recent: PickerRecipient[] = [
    { id: 'recent', displayName: 'Recent' },
    { id: 'recent', displayName: 'Duplicate recent' },
    { id: 'blocked', displayName: 'Blocked' },
    { id: 'me', displayName: 'Me' },
  ];
  let http: HttpTestingController;
  let picker: ReturnType<typeof createRecipientSearch>;
  const open = () => {
    picker.open(account(), recent);
    TestBed.tick();
  };
  const followingUrl = (id = 'me') => `/api/v1/users/${id}/following?page=0&size=12`;
  beforeEach(() => {
    account.set('me');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: '/api' },
        { provide: IdentityStore, useValue: { userId: account, isAuthenticated: () => true } },
        {
          provide: SocialRelationshipStore,
          useValue: { isBlocked: (id: string) => id === 'blocked' },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    picker = TestBed.runInInjectionContext(createRecipientSearch);
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shares in-flight and fresh suggestions and deduplicates them against recent chats', async () => {
    open();
    const following = http.expectOne(followingUrl());
    expect(following.request.transferCache).toBe(false);
    picker.close();
    open();
    expect(following.cancelled).toBe(false);
    http.expectNone(followingUrl());
    following.flush({
      content: [
        { id: 'recent', displayName: 'Duplicate' },
        { id: 'other', displayName: 'Other' },
        { id: 'other', displayName: 'Duplicate other' },
        { id: 'blocked', displayName: 'Blocked' },
      ],
    });
    await vi.waitFor(() => {
      TestBed.tick();
      expect(picker.followed().map(({ id }) => id)).toEqual(['other']);
    });
    expect(picker.recent().map(({ id }) => id)).toEqual(['recent']);
    expect(picker.canSelect(recent[2]!)).toBe(false);
    picker.close();
    open();
    http.expectNone(followingUrl());
  });

  it('refreshes stale suggestions without dropping the visible cache', async () => {
    const time = vi.spyOn(Date, 'now').mockReturnValue(10_000);
    open();
    http.expectOne(followingUrl()).flush({ content: [{ id: 'old', displayName: 'Old' }] });
    await vi.waitFor(() => {
      TestBed.tick();
      expect(picker.followed()[0]?.id).toBe('old');
    });
    picker.close();
    time.mockReturnValue(31_000);
    open();
    expect(picker.followed()[0]?.id).toBe('old');
    http.expectOne(followingUrl()).flush({ content: [{ id: 'new', displayName: 'New' }] });
    await vi.waitFor(() => {
      TestBed.tick();
      expect(picker.followed()[0]?.id).toBe('new');
    });
  });

  it('cancels pending results and invalidates the open picker after an account switch', () => {
    open();
    const previous = http.expectOne(followingUrl());
    account.set('new-account');
    TestBed.tick();
    expect(previous.cancelled).toBe(true);
    expect(picker.sameAccount()).toBe(false);
    expect(picker.recent()).toEqual([]);
    expect(picker.canSelect(recent[0]!)).toBe(false);
    open();
    http.expectOne(followingUrl('new-account')).flush({ content: [] });
  });

  it('debounces search and cancels obsolete queries and requests after close', async () => {
    vi.useFakeTimers();
    open();
    http.expectOne(followingUrl()).flush({ content: [] });
    const type = async (query: string) => {
      picker.query.set(query);
      TestBed.tick();
      await vi.advanceTimersByTimeAsync(PEOPLE_SEARCH_DEBOUNCE_MS + 100);
      TestBed.tick();
    };
    await type('ج');
    http.expectNone('/api/v1/users/search');
    await type('جمي');
    const obsolete = http.expectOne((request) => request.params.get('q') === 'جمي');
    await type('جميل');
    expect(obsolete.cancelled).toBe(true);
    const latest = http.expectOne((request) => request.params.get('q') === 'جميل');
    expect(latest.request.url).toBe('/api/v1/users/search');
    expect(latest.request.transferCache).toBe(false);
    picker.close();
    TestBed.tick();
    expect(latest.cancelled).toBe(true);
  });
});
