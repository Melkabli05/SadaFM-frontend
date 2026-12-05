import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { provideNoopAuthForTests } from '../../../core/auth/auth.providers';
import { IdentityStore } from '../../../core/auth/identity';
import { StageHandRaiseAlert } from '../services/stage-hand-raise-alert.service';
import type { ActionFeedback } from '../models/live-room.model';
import type { LiveKitListener } from '../models/livekit.model';
import { LIVEKIT_CONNECTOR } from '../tokens/livekit-connector.token';
import { LiveKitAudioEngine } from '../data-access/livekit-audio-engine';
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
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAuthForTests(),
        { provide: StageHandRaiseAlert, useValue: { notify: vi.fn() } },
      ],
    });
  });

  it('clears activity when the realtime serializer omits the null activity field', () => {
    const { store } = setup('host-1', 'HOST');

    store.applyRoomRealtimeEvent({
      type: 'ACTIVITY_UPDATED',
      engagement: {
        revision: 1,
        serverNow: 1_000,
        activity: {
          id: 'activity-1',
          type: 'HOT_SEAT',
          authorId: 'host-1',
          startedAt: 1_000,
          prompt: 'Coffee or tea?',
        },
      },
    });
    store.setMyActivityGuess(2);

    store.applyRoomRealtimeEvent({
      type: 'ACTIVITY_CLEARED',
      engagement: { revision: 2, serverNow: 2_000 },
    });

    expect(store.engagement()?.activity).toBeNull();
    expect(store.engagement()?.myGuess).toBeNull();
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
        { type: 'urn:SadaFM:live-communication:problem:already-on-stage' },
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
    expect(store.latestInviteNotification()?.message).toBe("Hand accepted — you're on stage.");
  });

  it('uses a neutral inviter label when room moderators exist because backend omits inviterId', () => {
    const { store } = setup('u-1', 'LISTENER');

    store.applyRoomRealtimeEvent({
      type: 'MODERATOR_ASSIGNED',
      targetUserId: 'mod-1',
    });

    expect(store.activeSelfInvite()?.inviterLabel).toBe('Host or moderator');
  });

  it('uses server pendingInviteDetails for inviteId, exact moderator inviter identity, and expiresAt', () => {
    const { store } = setup('u-1', 'LISTENER');
    const identity = TestBed.inject(IdentityStore);
    identity.mergeUserSummaries([
      {
        id: 'mod-1',
        username: 'mod_sara',
        displayName: 'Sara Moderator',
        avatarUrl: 'https://cdn.example.com/sara.png',
        countryCode: null,
        nativeLanguage: 'en',
      },
    ]);

    store.applyRoomRealtimeEvent({
      type: 'MODERATOR_ASSIGNED',
      targetUserId: 'mod-1',
    });

    store.applyRoomRealtimeEvent({
      type: 'STAGE_INVITED',
      targetUserId: 'u-1',
      stage: {
        speakers: ['host-1'],
        handRaiseQueue: ['u-1'],
        pendingInvites: ['u-1'],
        pendingInviteDetails: [
          {
            inviteId: 'srv-inv-42',
            userId: 'u-1',
            inviterId: 'mod-1',
            expiresAt: '2026-01-01T00:05:00Z',
          },
        ],
        moderators: ['mod-1'],
      },
      timestamp: '2026-01-01T00:04:00Z',
    });

    const invite = store.activeSelfInvite();
    expect(invite).not.toBeNull();
    expect(invite?.inviteId).toBe('srv-inv-42');
    expect(invite?.inviterId).toBe('mod-1');
    expect(invite?.inviterLabel).toBe('Sara Moderator');
    expect(invite?.inviterAvatarUrl).toBe('https://cdn.example.com/sara.png');
    expect(invite?.expiresAt).toBe('2026-01-01T00:05:00Z');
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
        { type: 'urn:SadaFM:live-communication:problem:not-a-participant' },
        { status: 403, statusText: 'Forbidden' },
      );

    expect(cb).toHaveBeenCalledWith(expect.objectContaining({ ok: false, code: 'not-in-room' }));
    expect(store.pendingRequests().length).toBe(0);
    expect(store.pendingInviteIds().has('u-1')).toBe(false);
    http.verify();
  });

  it('allows an audience member who becomes host to join stage directly and clears stale raised hand and pending invite', () => {
    const { store, http } = setup('u-1', 'LISTENER');

    // Before transfer: u-1 is in audience with BOTH raised hand and pending invite
    expect(store.isHost()).toBe(false);
    expect(store.canClaimStageSeat()).toBe(false);
    expect(store.handRaised()).toBe(true);
    expect(store.activeSelfInvite()).not.toBeNull();

    // Host transfers privileges to u-1 via ROOM_UPDATED (as backend VoiceRoomServiceImpl.transferHost emits)
    store.applyRoomRealtimeEvent({
      type: 'ROOM_UPDATED',
      settings: {
        title: baseRoom.title,
        topic: baseRoom.topic,
        maxStageSeats: 4,
        hostId: 'u-1',
      },
    });

    // u-1 is now host in the audience with an open seat: can join directly, stale hand & invite cleared
    expect(store.isHost()).toBe(true);
    expect(store.isCurrentUserOnStage()).toBe(false);
    expect(store.canClaimStageSeat()).toBe(true);
    expect(store.handRaised()).toBe(false);
    expect(store.activeSelfInvite()).toBeNull();
    expect(store.pendingRequests().length).toBe(0);

    // Direct Join Stage calls POST /stage/join and seats u-1
    let res: ActionFeedback | undefined;
    store.claimStageSeat((feedback) => {
      res = feedback;
    });
    const req = http.expectOne({ method: 'POST', url: '/api/v1/voice-rooms/room-1/stage/join' });
    req.flush({
      room: { ...baseRoom, hostId: 'u-1', speakers: ['host-1', 'u-1'] },
      mediaUrl: 'wss://example.invalid',
      mediaToken: 'tok-2',
      role: 'HOST',
      canPublishAudio: true,
      isSelfMuted: true,
    });

    expect(store.isCurrentUserOnStage()).toBe(true);
    expect(store.canClaimStageSeat()).toBe(false);
    expect(res === undefined || res.ok || typeof res.message === 'string').toBe(true);
    http.verify();
  });

  it('hides direct Join Stage for an audience host when the stage is full and restores it when a seat opens', () => {
    const { store } = setup('u-1', 'LISTENER');

    // Stage becomes full (maxStageSeats = 2, 2 speakers)
    store.applyRoomRealtimeEvent({
      type: 'ROOM_UPDATED',
      settings: {
        title: baseRoom.title,
        topic: baseRoom.topic,
        maxStageSeats: 2,
        hostId: 'u-1',
      },
    });
    store.applyRoomRealtimeEvent({
      type: 'STAGE_UPDATED',
      stage: {
        speakers: ['host-1', 'u-2'],
        handRaiseQueue: ['u-1'],
        pendingInvites: ['u-1'],
      },
      timestamp: '2026-01-01T00:00:20Z',
    });

    expect(store.isHost()).toBe(true);
    expect(store.isStageFull()).toBe(true);
    expect(store.canClaimStageSeat()).toBe(false);
    expect(store.handRaised()).toBe(false);
    expect(store.activeSelfInvite()).toBeNull();

    // Host moves u-2 off stage -> seat opens -> Join Stage becomes available immediately
    store.applyRoomRealtimeEvent({
      type: 'STAGE_UPDATED',
      stage: {
        speakers: ['host-1'],
        handRaiseQueue: [],
        pendingInvites: [],
      },
      timestamp: '2026-01-01T00:00:25Z',
    });
    expect(store.isStageFull()).toBe(false);
    expect(store.canClaimStageSeat()).toBe(true);
  });

  it('transitions a host who is in the audience to LISTENER (not SPEAKER) when host transfers away', () => {
    const { store } = setup('u-1', 'LISTENER');
    store.applyRoomRealtimeEvent({ type: 'HOST_TRANSFERRED', targetUserId: 'u-1' });
    expect(store.isHost()).toBe(true);
    expect(store.isCurrentUserOnStage()).toBe(false);

    store.applyRoomRealtimeEvent({ type: 'HOST_TRANSFERRED', targetUserId: 'u-2' });
    expect(store.isHost()).toBe(false);
    expect(store.isCurrentUserOnStage()).toBe(false);
    expect(store.canClaimStageSeat()).toBe(false);
  });
});

describe('RoomStageStore LiveKit SFU single-source-of-truth presence', () => {
  const baseRoom = {
    id: 'room-1',
    hostId: 'host-1',
    title: 'Japanese Lounge',
    topic: '',
    targetLanguage: 'ja',
    nativeLanguage: 'en',
    maxStageSeats: 4,
    speakers: ['host-1'],
    participantCount: 1,
    handRaiseCount: 0,
  };

  async function setupWithLiveKit(userId: string) {
    let capturedListener!: LiveKitListener;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAuthForTests(),
        { provide: StageHandRaiseAlert, useValue: { notify: vi.fn() } },
        {
          provide: LIVEKIT_CONNECTOR,
          useValue: async (
            _url: string,
            _token: string,
            _opts: unknown,
            listener: LiveKitListener,
          ) => {
            capturedListener = listener;
            return {
              setMicrophone: vi.fn().mockResolvedValue(undefined),
              setNoiseIsolation: vi.fn().mockResolvedValue('webrtc-fallback' as const),
              selectAudioInputDevice: vi.fn().mockResolvedValue(undefined),
              listAudioInputDevices: vi.fn().mockResolvedValue([]),
              startAudio: vi.fn().mockResolvedValue(undefined),
              disconnect: vi.fn().mockResolvedValue(undefined),
            };
          },
        },
      ],
    });

    const identity = TestBed.inject(IdentityStore);
    identity.setProfile({
      id: userId,
      username: userId,
      displayName: 'Host',
      bio: null,
      avatarUrl: null,
      countryCode: null,
      nativeLanguage: 'en',
      nativeLanguages: ['en'],
      learningLanguages: [],
      createdAt: '2026-01-01T00:00:00Z',
    });

    const store = TestBed.inject(RoomStageStore);
    const audio = TestBed.inject(LiveKitAudioEngine);
    const http = TestBed.inject(HttpTestingController);
    const session = {
      room: baseRoom,
      mediaUrl: 'wss://example.invalid',
      mediaToken: 'tok',
      role: 'HOST' as const,
      canPublishAudio: true,
    };
    store.applySessionStart(session);
    await audio.connect(session);

    return { store, http, listener: capturedListener };
  }

  it('derives exhaustive stage/audience buckets from LiveKit attributes without /users/batch or silent drops', async () => {
    const { store, http, listener } = await setupWithLiveKit('host-1');

    listener.onParticipantsSnapshot?.([
      {
        identity: 'host-1',
        name: 'Host',
        attributes: { authority: 'HOST', position: 'ON_STAGE', displayName: 'Host', seatJoinedAt: '1000' },
        isLocal: true,
        authority: 'HOST',
        position: 'ON_STAGE',
        displayName: 'Host',
        avatarUrl: null,
        seatJoinedAt: 1000,
      },
      {
        identity: 'u-mod',
        name: 'Sara',
        attributes: {
          authority: 'MODERATOR',
          position: 'ON_STAGE',
          displayName: 'Sara Mod',
          avatarUrl: 'https://cdn.example.com/sara.png',
          seatJoinedAt: '2000',
        },
        isLocal: false,
        authority: 'MODERATOR',
        position: 'ON_STAGE',
        displayName: 'Sara Mod',
        avatarUrl: 'https://cdn.example.com/sara.png',
        seatJoinedAt: 2000,
      },
      {
        identity: 'u-no-profile',
        name: '',
        attributes: {},
        isLocal: false,
        displayName: null,
        avatarUrl: null,
        seatJoinedAt: null,
      },
    ]);

    expect(store.isLiveKitPresenceActive()).toBe(true);
    expect(store.speakers().map((s) => s.id)).toEqual(['host-1', 'u-mod']);
    expect(store.speakers()[1]?.name).toBe('Sara Mod');
    expect(store.speakers()[1]?.avatarUrl).toBe('https://cdn.example.com/sara.png');
    expect(store.moderatorIds().has('u-mod')).toBe(true);

    // Zero silent drops: u-no-profile lands in audience with Guest fallback + initial G
    expect(store.listeners().map((l) => l.id)).toEqual(['u-no-profile']);
    expect(store.listeners()[0]?.name).toBe('Guest');
    expect(store.listeners()[0]?.initial).toBe('G');
    expect(store.audienceCount()).toBe(1);
    expect(store.hasMoreAudience()).toBe(false);

    // ParticipantAttributesChanged moves u-no-profile onto stage immediately
    listener.onParticipantUpdated?.({
      identity: 'u-no-profile',
      name: 'Kenji',
      attributes: { authority: 'MEMBER', position: 'ON_STAGE', displayName: 'Kenji', seatJoinedAt: '3000' },
      isLocal: false,
      authority: 'MEMBER',
      position: 'ON_STAGE',
      displayName: 'Kenji',
      avatarUrl: null,
      seatJoinedAt: 3000,
    });
    expect(store.speakers().map((s) => s.id)).toEqual(['host-1', 'u-mod', 'u-no-profile']);
    expect(store.speakers()[2]?.name).toBe('Kenji');
    expect(store.listeners()).toEqual([]);

    // Stale Redis PRESENCE_CHANGED 'left' does NOT drop connected LiveKit participants
    store.applyRoomRealtimeEvent({
      type: 'PRESENCE_CHANGED',
      presence: { joined: [], left: ['u-mod', 'u-no-profile'], participantCount: 1, audienceCount: 0 },
    });
    expect(store.speakers().map((s) => s.id)).toEqual(['host-1', 'u-mod', 'u-no-profile']);

    http.verify();
  });

  it('auto-expires reconnecting speaker ghost at expiresAt + 2s even if server expiry event drops', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
      const { store, listener } = await setupWithLiveKit('host-1');

      listener.onParticipantsSnapshot?.([
        {
          identity: 'host-1',
          name: 'Host',
          attributes: { authority: 'HOST', position: 'ON_STAGE', displayName: 'Host', seatJoinedAt: '1000' },
          isLocal: true,
          authority: 'HOST',
          position: 'ON_STAGE',
          displayName: 'Host',
          avatarUrl: null,
          seatJoinedAt: 1000,
        },
        {
          identity: 'sp-ghost',
          name: 'Ghost',
          attributes: { authority: 'MEMBER', position: 'ON_STAGE', displayName: 'Ghost', seatJoinedAt: '2000' },
          isLocal: false,
          authority: 'MEMBER',
          position: 'ON_STAGE',
          displayName: 'Ghost',
          avatarUrl: null,
          seatJoinedAt: 2000,
        },
      ]);

      // Speaker disconnects from LiveKit and backend sends SPEAKER_RECONNECTING with expiresAt = +30s
      listener.onParticipantDisconnected?.('sp-ghost');
      store.applyRoomRealtimeEvent({
        type: 'SPEAKER_RECONNECTING',
        targetUserId: 'sp-ghost',
        expiresAt: '2026-01-01T00:00:30.000Z',
      });

      // Still visible on stage with reconnecting: true at +31s
      await vi.advanceTimersByTimeAsync(31_000);
      const ghostBeforeExpiry = store.speakers().find((s) => s.id === 'sp-ghost');
      expect(ghostBeforeExpiry?.reconnecting).toBe(true);
      expect(ghostBeforeExpiry?.name).toBe('Ghost');

      // Auto-evicted at expiresAt + 2s (32_000ms)
      await vi.advanceTimersByTimeAsync(1_000);
      expect(store.speakers().find((s) => s.id === 'sp-ghost')).toBeUndefined();
      expect(store.speakers().map((s) => s.id)).toEqual(['host-1']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows ConnectionQuality.Lost as reconnecting before ICE timeout and excludes EGRESS/AGENT/SIP participants', async () => {
    const { store, listener } = await setupWithLiveKit('host-1');

    listener.onParticipantsSnapshot?.([
      {
        identity: 'host-1',
        name: 'Host',
        attributes: { authority: 'HOST', position: 'ON_STAGE', displayName: 'Host', seatJoinedAt: '1000' },
        isLocal: true,
        kind: 'standard',
        authority: 'HOST',
        position: 'ON_STAGE',
        displayName: 'Host',
        seatJoinedAt: 1000,
      },
      {
        identity: 'sp-mobile',
        name: 'Mobile Speaker',
        attributes: { authority: 'MEMBER', position: 'ON_STAGE', displayName: 'Mobile Speaker', seatJoinedAt: '2000' },
        isLocal: false,
        kind: 'standard',
        authority: 'MEMBER',
        position: 'ON_STAGE',
        displayName: 'Mobile Speaker',
        seatJoinedAt: 2000,
      },
      {
        identity: 'l-mobile',
        name: 'Mobile Listener',
        attributes: { authority: 'MEMBER', position: 'AUDIENCE', displayName: 'Mobile Listener' },
        isLocal: false,
        kind: 'standard',
        authority: 'MEMBER',
        position: 'AUDIENCE',
        displayName: 'Mobile Listener',
      },
      {
        identity: 'egress-rec',
        name: 'Recorder',
        attributes: {},
        isLocal: false,
        kind: 'egress',
      },
      {
        identity: 'agent-tutor',
        name: 'Tutor',
        attributes: {},
        isLocal: false,
        kind: 'agent',
      },
      {
        identity: 'sip-caller',
        name: 'SIP',
        attributes: {},
        isLocal: false,
        kind: 'sip',
      },
    ]);

    expect(store.speakers().map((s) => s.id)).toEqual(['host-1', 'sp-mobile']);
    expect(store.listeners().map((l) => l.id)).toEqual(['l-mobile']);

    // Mobile OS suspends UDP socket -> ConnectionQuality.Lost fires well before 15s ICE timeout
    listener.onParticipantConnectionQuality?.('sp-mobile', 'lost');
    listener.onParticipantConnectionQuality?.('l-mobile', 'lost');

    expect(store.speakers().find((s) => s.id === 'sp-mobile')?.reconnecting).toBe(true);
    expect(store.listeners().find((l) => l.id === 'l-mobile')?.reconnecting).toBe(true);

    // Quality recovers -> reconnecting clears immediately
    listener.onParticipantConnectionQuality?.('sp-mobile', 'good');
    expect(store.speakers().find((s) => s.id === 'sp-mobile')?.reconnecting).toBe(false);

    // Full reconnect snapshot rebuilds cleanly and clears stale lost state
    listener.onParticipantsSnapshot?.([
      {
        identity: 'host-1',
        name: 'Host',
        attributes: { authority: 'HOST', position: 'ON_STAGE', displayName: 'Host', seatJoinedAt: '1000' },
        isLocal: true,
        kind: 'standard',
        connectionQuality: 'excellent',
        authority: 'HOST',
        position: 'ON_STAGE',
        displayName: 'Host',
        seatJoinedAt: 1000,
      },
      {
        identity: 'l-mobile',
        name: 'Mobile Listener',
        attributes: { authority: 'MEMBER', position: 'AUDIENCE', displayName: 'Mobile Listener' },
        isLocal: false,
        kind: 'standard',
        connectionQuality: 'good',
        authority: 'MEMBER',
        position: 'AUDIENCE',
        displayName: 'Mobile Listener',
      },
    ]);
    expect(store.speakers().map((s) => s.id)).toEqual(['host-1']);
    expect(store.listeners().find((l) => l.id === 'l-mobile')?.reconnecting).toBe(false);
  });
});
