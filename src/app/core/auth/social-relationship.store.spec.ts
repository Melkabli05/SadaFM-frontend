import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { vi } from 'vitest';
import { IdentityStore } from './identity';
import { SocialRelationshipStore } from './social-relationship.store';
import { ToastNotifier } from '../services/toast-notifier';

describe('SocialRelationshipStore', () => {
  const identity = {
    isAuthenticated: signal(true),
    userId: signal<string | null>('me'),
    adjustFollowingCount: vi.fn(),
    refreshSocialStats: vi.fn(),
  };
  const toast = { show: vi.fn() };

  beforeEach(() => {
    identity.isAuthenticated.set(true);
    identity.userId.set('me');
    identity.adjustFollowingCount.mockReset();
    identity.refreshSocialStats.mockReset();
    toast.show.mockReset();
    TestBed.configureTestingModule({
      providers: [
        SocialRelationshipStore,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: IdentityStore, useValue: identity },
        { provide: ToastNotifier, useValue: toast },
      ],
    });
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('shares optimistic follow and unfollow state across callers', async () => {
    const store = TestBed.inject(SocialRelationshipStore);
    const http = TestBed.inject(HttpTestingController);

    const follow = store.setFollowing('alice', false, true);
    expect(store.followedByMe('alice', false)).toBe(true);
    expect(store.busyIds().has('alice')).toBe(true);
    http.expectOne({ method: 'POST', url: '/api/v1/users/alice/follow' }).flush(null);
    expect(await follow).toBe(true);
    expect(identity.adjustFollowingCount).toHaveBeenLastCalledWith(1);

    const unfollow = store.setFollowing('alice', true, false);
    expect(store.followedByMe('alice', true)).toBe(false);
    http.expectOne({ method: 'DELETE', url: '/api/v1/users/alice/follow' }).flush(null);
    expect(await unfollow).toBe(true);
    expect(identity.adjustFollowingCount).toHaveBeenLastCalledWith(-1);
    expect(identity.refreshSocialStats).toHaveBeenCalledTimes(2);
    expect(store.busyIds().has('alice')).toBe(false);
  });

  it('prevents duplicate requests and rolls back a failed follow', async () => {
    const store = TestBed.inject(SocialRelationshipStore);
    const http = TestBed.inject(HttpTestingController);

    const follow = store.setFollowing('alice', false, true);
    expect(await store.setFollowing('alice', true, false)).toBe(false);
    http
      .expectOne({ method: 'POST', url: '/api/v1/users/alice/follow' })
      .flush({ message: 'Unavailable' }, { status: 500, statusText: 'Server Error' });

    expect(await follow).toBe(false);
    expect(store.followedByMe('alice', false)).toBe(false);
    expect(store.busyIds().has('alice')).toBe(false);
    expect(identity.adjustFollowingCount).not.toHaveBeenCalled();
    expect(identity.refreshSocialStats).not.toHaveBeenCalled();
    expect(toast.show).toHaveBeenCalledOnce();
  });

  it('clears relationship state and ignores stale requests after the account changes', async () => {
    const store = TestBed.inject(SocialRelationshipStore);
    const http = TestBed.inject(HttpTestingController);

    const follow = store.setFollowing('alice', false, true);
    expect(store.followedByMe('alice', false)).toBe(true);
    identity.isAuthenticated.set(false);
    TestBed.tick();
    expect(store.followedByMe('alice', false)).toBe(false);
    expect(store.busyIds().has('alice')).toBe(false);

    http.expectOne({ method: 'POST', url: '/api/v1/users/alice/follow' }).flush(null);
    expect(await follow).toBe(false);
    expect(identity.adjustFollowingCount).not.toHaveBeenCalled();
    expect(identity.refreshSocialStats).not.toHaveBeenCalled();
  });

  it('remember/applyRemote are the shared truth across surfaces', () => {
    const store = TestBed.inject(SocialRelationshipStore);
    expect(store.relationship('alice')).toBeUndefined();
    store.remember('alice', { following: true, followsMe: true });
    expect(store.followedByMe('alice', false)).toBe(true);
    expect(store.relationship('alice')).toEqual({
      following: true,
      followsMe: true,
    });
    // Another device unfollows: realtime event wins everywhere.
    store.applyRemote('alice', { following: false, followsMe: true });
    expect(store.followedByMe('alice', true)).toBe(false);
    expect(identity.refreshSocialStats).toHaveBeenCalled();
  });
  it('does not restore older follow intent after a newer realtime event', async () => {
    const store = TestBed.inject(SocialRelationshipStore);
    const http = TestBed.inject(HttpTestingController);
    const following = store.setFollowing('alice', false, true);
    store.applyRemote('alice', { following: false, followsMe: false });
    http.expectOne({ method: 'POST', url: '/api/v1/users/alice/follow' }).flush(null);
    expect(await following).toBe(true);
    expect(store.relationship('alice')).toEqual({
      following: false,
      followsMe: false,
    });
  });

  it('lets a verified refresh replace an old optimistic override after reconnect', async () => {
    const store = TestBed.inject(SocialRelationshipStore);
    const http = TestBed.inject(HttpTestingController);
    const first = store.setFollowing('alice', false, true);
    http.expectOne({ method: 'POST', url: '/api/v1/users/alice/follow' }).flush(null);
    await first;
    store.confirmRelationship('alice', { following: false, followsMe: false });
    expect(store.relationship('alice')).toEqual({
      following: false,
      followsMe: false,
    });
  });

  it('keeps blocked actors unavailable until the block is removed', () => {
    const store = TestBed.inject(SocialRelationshipStore);
    store.clearAfterBlock('alice', false);
    store.applyRemote('alice', { following: false, followsMe: true });
    expect(store.isBlocked('alice')).toBe(true);
    expect(store.relationship('alice')).toBeUndefined();
    store.clearAfterUnblock('alice');
    expect(store.isBlocked('alice')).toBe(false);
  });
});
