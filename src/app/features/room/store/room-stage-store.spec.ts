import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { provideNoopAuthForTests } from '../../../core/auth/auth.providers';
import { IdentityStore } from '../../../core/auth/identity';
import type { ActionFeedback } from '../models/live-room.model';
import { RoomStageStore } from './room-stage-store';

describe('RoomStageStore stage request state transitions', () => {
  const baseRoom = {
    id: 'room-1',
    hostId: 'host-1',
    title: 'Japanese Lounge',
    topic: '',
    targetLanguage: 'ja',
    nativeLanguage: 'en',
    maxStageSeats: 4,
    speakers: ['host-1'],
    participantCount: 3,
    handRaiseCount: 1,
  };

  function setup(userId: string, role: 'HOST' | 'LISTENER' = 'HOST') {
    const identity = TestBed.inject(IdentityStore);
    identity.setProfile({
      id: userId,
      username: userId,
      displayName: userId === 'host-1' ? 'Host' : 'Amina',
      bio: null,
      avatarUrl: null,
      countryCode: null,
      nativeLanguage: 'en',
      nativeLanguages: ['en'],
      learningLanguages: [],
      createdAt: '2026-01-01T00:00:00Z',
    });

    const store = TestBed.inject(RoomStageStore);
    store.applySessionStart({
      room: baseRoom,
      mediaUrl: 'wss://example.invalid',
      mediaToken: 'tok',
      role,
      canPublishAudio: role === 'HOST',
    });
    store.applyJoinSnapshot({
      speakers: [{ userId: 'host-1', displayName: 'Host', isReconnecting: false }],
      audienceCount: 2,
      audience: {
        audiencePreview: [
          { userId: 'u-1', displayName: 'Amina', isReconnecting: false },
          { userId: 'u-2', displayName: 'Kenji', isReconnecting: false },
        ],
        nextCursor: null,
        hasMoreAudience: false,
      },
      handRaiseQueue: ['u-1'],
      pendingInvites: ['u-1', 'u-2'],
      moderators: [],
      hostMuted: [],
      chat: { comments: [], topic: null, muted: false, mutedUsers: [], reactions: [] },
    });

    return { store, http: TestBed.inject(HttpTestingController) };
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideNoopAuthForTests()],
    });
  });

  it('accepting a raised hand when an invite is already pending calls promote and settles both states', () => {
    const { store, http } = setup('host-1', 'HOST');

    // u-1 has BOTH a raised hand and a pending invite
    const u1Before = store.stageRequestByUser().get('u-1');
    expect(u1Before?.kind).toBe('handRaisedAndInvited');
    expect(store.pendingRequests().length).toBe(1);
    expect(store.pendingRequests()[0]?.stageRequest.kind).toBe('handRaisedAndInvited');

    // Host accepts u-1's raised hand -> POST /stage/promote/u-1 (never /stage/invite/u-1)
    let result: ActionFeedback | undefined;
    store.promoteToStage('u-1', (res) => {
      result = res;
    });

    // While in flight, state tracks pending action and prevents double submit
    expect(store.stageRequestByUser().get('u-1')?.pending).toBe('acceptingHand');
    store.promoteToStage('u-1');

    const req = http.expectOne({
      method: 'POST',
      url: '/api/v1/voice-rooms/room-1/stage/promote/u-1',
    });
    req.flush(null);

    expect(result).toEqual({ ok: true });
    expect(store.stageRequestByUser().get('u-1')).toEqual({ kind: 'onStage' });
    expect(store.pendingRequests().length).toBe(0);
    expect(store.pendingInviteIds().has('u-1')).toBe(false);
    expect(store.speakers().map((s) => s.id)).toContain('u-1');
    http.verify();
  });

  it('declining a raised hand removes the user from the queue without calling invite', () => {
    const { store, http } = setup('host-1', 'HOST');

    let result: ActionFeedback | undefined;
    store.dismissHandRaise('u-1', (res) => {
      result = res;
    });

    expect(store.stageRequestByUser().get('u-1')?.pending).toBe('decliningHand');

    http
      .expectOne({ method: 'DELETE', url: '/api/v1/voice-rooms/room-1/stage/raise-hand/u-1' })
      .flush(null);

    expect(result).toEqual({ ok: true });
    expect(store.pendingRequests().length).toBe(0);
    // Pending invite remains untouched by hand dismissal, matching backend StageServiceImpl.java:103
    expect(store.stageRequestByUser().get('u-1')?.kind).toBe('invited');
    http.verify();
  });

  it('handles double-accept race (409 already-on-stage) calmly and settles user onto stage', () => {
    const { store, http } = setup('host-1', 'HOST');

    let result: ActionFeedback | undefined;
    store.promoteToStage('u-1', (res) => {
      result = res;
    });

    http
      .expectOne({ method: 'POST', url: '/api/v1/voice-rooms/room-1/stage/promote/u-1' })
      .flush(
        { type: 'urn:jtalk:live-communication:problem:already-on-stage' },
        { status: 409, statusText: 'Conflict' },
      );

    expect(result).toEqual({ ok: true, code: 'already-on-stage' });
    expect(store.stageRequestByUser().get('u-1')).toEqual({ kind: 'onStage' });
    expect(store.pendingRequests().length).toBe(0);
    expect(store.pendingInviteIds().has('u-1')).toBe(false);
    http.verify();
  });

  it('settles invitee activeSelfInvite and emits a neutral settled notice when host accepts their raised hand', () => {
    const { store } = setup('u-1', 'LISTENER');

    const initialInvite = store.activeSelfInvite();
    expect(initialInvite).not.toBeNull();
    expect(initialInvite?.hasRaisedHand).toBe(true);
    expect(initialInvite?.inviterLabel).toBe('Host');

    // Host promotes u-1 -> backend broadcasts STAGE_UPDATED with u-1 seated and queues cleared
    store.applyRoomRealtimeEvent({
      type: 'STAGE_UPDATED',
      stage: {
        speakers: ['host-1', 'u-1'],
        handRaiseQueue: [],
        pendingInvites: ['u-2'],
      },
      timestamp: '2026-01-01T00:00:10Z',
    });

    expect(store.activeSelfInvite()).toBeNull();
    expect(store.currentUserStageRequest()).toEqual({ kind: 'onStage' });
    expect(store.latestInviteNotification()?.kind).toBe('settled');
    expect(store.latestInviteNotification()?.message).toContain('raised hand was accepted');
  });

  it('uses a neutral inviter label when room moderators exist because backend omits inviterId', () => {
    const { store } = setup('u-1', 'LISTENER');

    store.applyRoomRealtimeEvent({
      type: 'MODERATOR_ASSIGNED',
      targetUserId: 'mod-1',
    });

    expect(store.activeSelfInvite()?.inviterLabel).toBe('A room host or moderator');
  });

  it('recovers exact stage request state from reconnect snapshot without duplicating invite ids', () => {
    const { store } = setup('u-1', 'LISTENER');
    const inviteIdBefore = store.activeSelfInvite()?.inviteId;
    expect(inviteIdBefore).toBeTruthy();

    // Resync snapshot still includes u-1 in pendingInvites -> inviteId stays stable (no duplicate popup)
    const before = {
      room: store.room()!,
      stage: store.stage(),
      audience: store.audienceIds(),
    };
    store.applyResyncSnapshot(
      {
        room: baseRoom,
        role: 'LISTENER',
        snapshot: {
          speakers: [{ userId: 'host-1', displayName: 'Host', isReconnecting: false }],
          audienceCount: 2,
          audience: {
            audiencePreview: [
              { userId: 'u-1', displayName: 'Amina', isReconnecting: false },
              { userId: 'u-2', displayName: 'Kenji', isReconnecting: false },
            ],
            nextCursor: null,
            hasMoreAudience: false,
          },
          handRaiseQueue: ['u-1'],
          pendingInvites: ['u-1'],
          moderators: [],
          hostMuted: [],
          chat: { comments: [], topic: null, muted: false, mutedUsers: [], reactions: [] },
        },
      },
      before,
    );

    expect(store.activeSelfInvite()?.inviteId).toBe(inviteIdBefore);

    // Resync snapshot shows u-1 invite expired while offline -> clears invite cleanly
    const beforeExpired = {
      room: store.room()!,
      stage: store.stage(),
      audience: store.audienceIds(),
    };
    store.applyResyncSnapshot(
      {
        room: baseRoom,
        role: 'LISTENER',
        snapshot: {
          speakers: [{ userId: 'host-1', displayName: 'Host', isReconnecting: false }],
          audienceCount: 2,
          audience: {
            audiencePreview: [
              { userId: 'u-1', displayName: 'Amina', isReconnecting: false },
              { userId: 'u-2', displayName: 'Kenji', isReconnecting: false },
            ],
            nextCursor: null,
            hasMoreAudience: false,
          },
          handRaiseQueue: [],
          pendingInvites: [],
          moderators: [],
          hostMuted: [],
          chat: { comments: [], topic: null, muted: false, mutedUsers: [], reactions: [] },
        },
      },
      beforeExpired,
    );

    expect(store.activeSelfInvite()).toBeNull();
    expect(store.currentUserStageRequest()).toEqual({ kind: 'none' });
  });

  it('prunes departed user from raised hand queue and pending invites on 403 not-a-participant', () => {
    const { store, http } = setup('host-1', 'HOST');
    const cb = vi.fn();

    store.promoteToStage('u-1', cb);
    http
      .expectOne({ method: 'POST', url: '/api/v1/voice-rooms/room-1/stage/promote/u-1' })
      .flush(
        { type: 'urn:jtalk:live-communication:problem:not-a-participant' },
        { status: 403, statusText: 'Forbidden' },
      );

    expect(cb).toHaveBeenCalledWith(expect.objectContaining({ ok: false, code: 'not-in-room' }));
    expect(store.pendingRequests().length).toBe(0);
    expect(store.pendingInviteIds().has('u-1')).toBe(false);
    http.verify();
  });
});
