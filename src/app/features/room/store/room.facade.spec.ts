import { WordNotebookApi } from '../../../shared/data-access/word-notebook-api';
import { WordNotebookStorage } from '../../../shared/data-access/word-notebook-storage';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { provideNoopAuthForTests } from '../../../core/auth/auth.providers';
import { IdentityStore } from '../../../core/auth/identity';
import { ToastNotifier } from '../../../core/services/toast-notifier';
import { EngagementAchievementsService } from '../../../shared/services/engagement-achievements.service';
import type { EngagementSuggestion } from '../models/engagement-suggestion.model';
import { EngagementContentCatalog } from '../data-access/engagement-content-catalog';
import type { LiveKitListener } from '../models/livekit.model';
import { LIVEKIT_CONNECTOR } from '../tokens/livekit-connector.token';
import { LiveRoomStore } from './live-room-store';
import { RoomStageStore } from './room-stage-store';
import { RoomFacade } from './room.facade';

describe('RoomFacade', () => {
  const toastSpy = { show: vi.fn() };
  let setMicrophoneSpy = vi.fn().mockResolvedValue(undefined);
  let liveKitListener: LiveKitListener | undefined;
  const room = {
    id: 'room-1',
    hostId: 'host',
    title: 'Spanish Hour',
    topic: '',
    targetLanguage: 'es',
    nativeLanguage: 'en',
    maxStageSeats: 6,
    speakers: ['host'],
    participantCount: 1,
    handRaiseCount: 0,
  };
  const session = {
    room,
    mediaUrl: 'wss://example.invalid',
    mediaToken: 'tok',
    role: 'HOST' as const,
    canPublishAudio: true,
    snapshot: {
      speakers: [{ userId: 'host', displayName: 'Host', isReconnecting: false }],
      audienceCount: 0,
      audience: { audiencePreview: [], nextCursor: null, hasMoreAudience: false },
      handRaiseQueue: [],
      chat: { comments: [], topic: null, muted: false, mutedUsers: [], reactions: [] },
    },
  };

  beforeEach(() => {
    toastSpy.show.mockReset();
    setMicrophoneSpy = vi.fn().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAuthForTests(),
        { provide: ToastNotifier, useValue: toastSpy },
        {
          provide: LIVEKIT_CONNECTOR,
          useValue: async (
            _url: string,
            _token: string,
            _options: unknown,
            events?: LiveKitListener,
          ) => {
            liveKitListener = events;
            return {
              setMicrophone: setMicrophoneSpy,
              setNoiseIsolation: vi.fn().mockResolvedValue('krisp-active'),
              selectAudioInputDevice: vi.fn().mockResolvedValue(undefined),
              listAudioInputDevices: vi.fn().mockResolvedValue([]),
              startAudio: vi.fn().mockResolvedValue(undefined),
              disconnect: vi.fn().mockResolvedValue(undefined),
            };
          },
        },
      ],
    });
  });

  afterEach(() => TestBed.inject(LiveRoomStore).rememberRoom(null));

  it('settles Studio forms only after the backend responds and keeps callbacks off the wire', () => {
    const facade = TestBed.inject(RoomFacade);
    const http = TestBed.inject(HttpTestingController);
    const complete = vi.fn<(confirmed: boolean) => void>();
    const confirm = { revision: 1, serverNow: Date.now() };

    facade.openPoll('room-1', 'Tea or coffee?', 'Tea', 'Coffee', {
      anonymous: true,
      onComplete: complete,
    });
    const poll = http.expectOne((request) => request.url.endsWith('/activity/poll'));
    expect(poll.request.body).toEqual({
      question: 'Tea or coffee?',
      optionA: 'Tea',
      optionB: 'Coffee',
      anonymous: true,
    });
    expect(complete).not.toHaveBeenCalled();
    poll.flush({ detail: 'Could not start' }, { status: 409, statusText: 'Conflict' });
    expect(complete).toHaveBeenLastCalledWith(false);

    facade.startWordChain('room-1', {
      items: [{ id: 'one', prompt: 'A green fruit', answerText: 'apple' }],
      categoryLabel: 'Food',
      onComplete: complete,
    });
    const chain = http.expectOne((request) => request.url.endsWith('/activity'));
    expect(chain.request.body).not.toHaveProperty('onComplete');
    expect(complete).toHaveBeenCalledTimes(1);
    chain.flush(confirm);
    expect(complete).toHaveBeenLastCalledWith(true);

    facade.submitStatements('room-1', 'activity-1', ['A', 'B', 'C'], 1, undefined, complete);
    const statements = http.expectOne((request) => request.url.endsWith('/activity/statements'));
    expect(statements.request.body).not.toHaveProperty('onComplete');
    expect(complete).toHaveBeenCalledTimes(2);
    statements.flush({ detail: 'Round changed' }, { status: 409, statusText: 'Conflict' });
    expect(complete).toHaveBeenLastCalledWith(false);
    expect(toastSpy.show).not.toHaveBeenCalled();
  });

  it('joins a room, updates room settings, sends chat, and handles errors', async () => {
    const facade = TestBed.inject(RoomFacade);
    const http = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    facade.enterRoom('room-1');
    http.expectOne('/api/v1/voice-rooms/room-1/participants/join').flush(session);
    await vi.waitFor(() => expect(facade.roomId()).toBe('room-1'));
    expect(facade.effectiveRoomTitle()).toBe('Spanish Hour');
    expect(facade.isHost()).toBe(true);

    facade.updateRoom('room-1', { title: 'Updated Hour', topic: 'Travel', maxStageSeats: 8 });
    const patchReq = http.expectOne({ method: 'PATCH', url: '/api/v1/voice-rooms/room-1' });
    patchReq.flush({ ...room, title: 'Updated Hour', topic: 'Travel', maxStageSeats: 8 });
    expect(facade.effectiveRoomTitle()).toBe('Updated Hour');
    expect(toastSpy.show).not.toHaveBeenCalled();

    let cleared = false;
    facade.sendMessage('room-1', 'Hola', () => {
      cleared = true;
    });
    expect(facade.sendingComment()).toBe(true);
    http.expectOne({ method: 'POST', url: '/api/v1/voice-rooms/room-1/comments' }).flush({
      id: 'c-1',
      type: 'TEXT',
      authorId: 'host',
      content: 'Hola',
      createdAt: '2026-01-01T00:00:00Z',
    });
    expect(facade.sendingComment()).toBe(false);
    expect(cleared).toBe(true);
    expect(facade.messages().map((m) => m.text)).toEqual(['Hola']);

    facade.endRoom('room-1');
    http.expectOne({ method: 'DELETE', url: '/api/v1/voice-rooms/room-1' }).flush(null);
    await vi.waitFor(() => expect(navSpy).toHaveBeenCalledWith(['/rooms']));
    http.verify();
  });

  it('keeps category quiz pools alongside the All topics pool', async () => {
    const facade = TestBed.inject(RoomFacade);
    const http = TestBed.inject(HttpTestingController);
    facade.enterRoom('room-1');
    http.expectOne('/api/v1/voice-rooms/room-1/participants/join').flush(session);
    await vi.waitFor(() => expect(facade.roomId()).toBe('room-1'));

    const allTopicQuestion: EngagementSuggestion = {
      id: 'quiz-all-1',
      mode: 'QUIZ_ROUND',
      text: 'All topics question',
      options: ['A', 'B', 'C', 'D'],
      answerIndex: 0,
      categoryId: 'geography',
      categoryLabel: 'Geography & Travel',
    };
    const scienceQuestion: EngagementSuggestion = {
      id: 'quiz-science-1',
      mode: 'QUIZ_ROUND',
      text: 'Science question',
      options: ['A', 'B', 'C', 'D'],
      answerIndex: 0,
      categoryId: 'science',
      categoryLabel: 'Science & Nature',
    };
    vi.spyOn(TestBed.inject(EngagementContentCatalog), 'get').mockImplementation(
      (_language, options) =>
        of({
          suggestions: options?.categoryId === 'science' ? [scienceQuestion] : [allTopicQuestion],
        }),
    );

    facade.loadEngagementContent({ mode: 'QUIZ_ROUND', categoryId: 'all' });
    facade.loadEngagementContent({ mode: 'QUIZ_ROUND', categoryId: 'science' });

    expect(facade.engagementContentSuggestions()).toEqual([allTopicQuestion, scienceQuestion]);
    expect(facade.engagementContentLoading()).toBe(false);
    http.verify();
  });

  it('sends quiz chains to the server and follows shared progress when advancing or stopping', () => {
    const facade = TestBed.inject(RoomFacade);
    const http = TestBed.inject(HttpTestingController);
    const items = [
      {
        id: 'quiz-1',
        prompt: 'What keeps planets in orbit?',
        options: ['Gravity', 'Friction'],
        answerIndex: 0,
      },
      {
        id: 'quiz-2',
        prompt: 'Which planet is closest to the Sun?',
        options: ['Venus', 'Mercury'],
        answerIndex: 1,
      },
    ];

    facade.startQuizChain('room-1', {
      items,
      categoryLabel: 'Science & Nature',
      durationSeconds: 120,
    });

    const start = http.expectOne({ method: 'POST', url: '/api/v1/voice-rooms/room-1/activity' });
    expect(start.request.body).toMatchObject({
      type: 'QUIZ_ROUND',
      prompt: items[0]!.prompt,
      options: items[0]!.options,
      answerIndex: items[0]!.answerIndex,
      durationSeconds: 120,
      quizChain: {
        categoryLabel: 'Science & Nature',
        items: [
          {
            prompt: items[1]!.prompt,
            options: items[1]!.options,
            answerIndex: items[1]!.answerIndex,
          },
        ],
      },
    });
    start.flush({
      revision: 1,
      serverNow: Date.now(),
      activity: {
        id: 'quiz-1',
        type: 'QUIZ_ROUND',
        authorId: 'host',
        startedAt: Date.now(),
        prompt: items[0]!.prompt,
        options: items[0]!.options,
        quizChain: {
          currentNumber: 1,
          totalCount: 2,
          remainingCount: 1,
          categoryLabel: 'Science & Nature',
        },
      },
    });
    expect(facade.quizChainProgress()).toEqual({
      currentNumber: 1,
      totalCount: 2,
      remainingCount: 1,
      categoryLabel: 'Science & Nature',
    });

    http.verify();
  });

  it('prunes raised hands when users leave, dismisses raised hands, toggles speaker mute/unmute, and updates chat mute state immediately', async () => {
    const facade = TestBed.inject(RoomFacade);
    const http = TestBed.inject(HttpTestingController);

    facade.enterRoom('room-1');
    http.expectOne('/api/v1/voice-rooms/room-1/participants/join').flush({
      ...session,
      room: {
        ...room,
        speakers: ['host', 'sp-1'],
        participantCount: 4,
        handRaiseCount: 2,
      },
      snapshot: {
        ...session.snapshot,
        speakers: [
          { userId: 'host', displayName: 'Host', isReconnecting: false },
          { userId: 'sp-1', displayName: 'Elena', isReconnecting: false },
        ],
        audienceCount: 2,
        audience: {
          audiencePreview: [
            { userId: 'u-1', displayName: 'Amina', avatarUrl: 'https://cdn.example.com/a.png' },
            { userId: 'u-2', displayName: 'Kenji', avatarUrl: null },
          ],
          nextCursor: null,
          hasMoreAudience: false,
        },
        handRaiseQueue: ['u-1', 'u-2'],
        handRaiseProfiles: [
          { userId: 'u-1', displayName: 'Amina', avatarUrl: 'https://cdn.example.com/a.png' },
          { userId: 'u-2', displayName: 'Kenji', avatarUrl: null },
        ],
        hostMuted: [],
        moderators: [],
      },
    });
    await vi.waitFor(() => expect(facade.pendingRequests().length).toBe(2));
    expect(facade.pendingRequests()[0]?.avatarUrl).toBe('https://cdn.example.com/a.png');
    expect(facade.pendingRequests()[0]?.position).toBe(1);

    // Dismiss u-1's raised hand
    facade.dismissHandRaise('room-1', 'u-1');
    http
      .expectOne({ method: 'DELETE', url: '/api/v1/voice-rooms/room-1/stage/raise-hand/u-1' })
      .flush(null);
    expect(facade.pendingRequests().map((r) => r.id)).toEqual(['u-2']);

    // Mute and unmute remote speaker sp-1
    const elenaSpeaker = facade.speakers().find((s) => s.id === 'sp-1')!;
    const openProfile = vi.fn();
    facade.speakerAction('room-1', { speaker: elenaSpeaker, action: 'mute' }, openProfile);
    http
      .expectOne({ method: 'POST', url: '/api/v1/voice-rooms/room-1/stage/mute/sp-1' })
      .flush(null);
    expect(facade.speakers().find((s) => s.id === 'sp-1')?.muteReason).toBe('host');

    facade.speakerAction(
      'room-1',
      { speaker: facade.speakers().find((s) => s.id === 'sp-1')!, action: 'unmute' },
      openProfile,
    );
    http
      .expectOne({ method: 'DELETE', url: '/api/v1/voice-rooms/room-1/stage/mute/sp-1' })
      .flush(null);
    expect(facade.speakers().find((s) => s.id === 'sp-1')?.muteReason).toBeUndefined();

    // Mute and unmute u-2 in chat — updates chatMutedUsers immediately on HTTP success
    const kenjiListener = facade.listeners().find((l) => l.id === 'u-2')!;
    facade.listenerAction('room-1', { listener: kenjiListener, action: 'mute-chat' }, openProfile);
    http
      .expectOne({ method: 'POST', url: '/api/v1/voice-rooms/room-1/comments/mute/u-2' })
      .flush(null);
    expect(facade.chatMutedUsers().has('u-2')).toBe(true);

    facade.listenerAction('room-1', { listener: kenjiListener, action: 'mute-chat' }, openProfile);
    http
      .expectOne({ method: 'DELETE', url: '/api/v1/voice-rooms/room-1/comments/mute/u-2' })
      .flush(null);
    expect(facade.chatMutedUsers().has('u-2')).toBe(false);

    http.verify();
  });

  it('reports isStageFull when seats reach maxStageSeats and keeps mic muted by default when claiming a stage seat', async () => {
    window.sessionStorage.clear();
    const facade = TestBed.inject(RoomFacade);
    const http = TestBed.inject(HttpTestingController);

    facade.enterRoom('room-1');
    http.expectOne('/api/v1/voice-rooms/room-1/participants/join').flush({
      ...session,
      role: 'LISTENER' as const,
      isModerator: true,
      canPublishAudio: false,
      room: {
        ...room,
        maxStageSeats: 2,
        speakers: ['host'],
      },
      snapshot: {
        ...session.snapshot,
        speakers: [{ userId: 'host', displayName: 'Host', isReconnecting: false }],
        moderators: ['mod-1'],
      },
    });
    await vi.waitFor(() => expect(facade.roomId()).toBe('room-1'));
    expect(facade.isStageFull()).toBe(false);
    expect(setMicrophoneSpy).not.toHaveBeenCalledWith(true);

    facade.claimStageSeat('room-1');
    http.expectOne({ method: 'POST', url: '/api/v1/voice-rooms/room-1/stage/join' }).flush({
      ...session,
      role: 'SPEAKER' as const,
      isModerator: true,
      canPublishAudio: true,
      isSelfMuted: false,
      room: {
        ...room,
        maxStageSeats: 2,
        speakers: ['host', 'mod-1'],
      },
    });
    await vi.waitFor(() => {
      const reqs = http.match({
        method: 'PUT',
        url: '/api/v1/voice-rooms/room-1/stage/self-mute',
      });
      if (reqs.length === 0) {
        throw new Error('Waiting for PUT /stage/self-mute');
      }
      expect(reqs[0]?.request.body).toEqual({ muted: true });
      reqs[0]?.flush(null);
    });
    expect(facade.isStageFull()).toBe(true);
    expect(facade.muted()).toBe(true);
    expect(setMicrophoneSpy).not.toHaveBeenCalledWith(true);
    expect(toastSpy.show).not.toHaveBeenCalled();
    for (const req of http.match('/api/v1/engagement-gamification/me')) {
      req.flush(null);
    }
    http.verify();
  });

  it('invites and cancels listener stage invites and notifies moderators on decline or expiration', async () => {
    const identity = TestBed.inject(IdentityStore);
    identity.setProfile({
      id: 'host',
      username: 'host',
      displayName: 'Host',
      bio: null,
      avatarUrl: null,
      countryCode: null,
      nativeLanguage: 'en',
      nativeLanguages: ['en'],
      learningLanguages: [],
      createdAt: '2026-01-01T00:00:00Z',
    });
    const facade = TestBed.inject(RoomFacade);
    const http = TestBed.inject(HttpTestingController);

    facade.enterRoom('room-1');
    http.expectOne('/api/v1/voice-rooms/room-1/participants/join').flush({
      ...session,
      snapshot: {
        ...session.snapshot,
        audienceCount: 2,
        audience: {
          audiencePreview: [
            { userId: 'u-1', displayName: 'Amina' },
            { userId: 'u-2', displayName: 'Kenji' },
          ],
          nextCursor: null,
          hasMoreAudience: false,
        },
        handRaiseQueue: ['u-1'],
        pendingInvites: ['u-2'],
      },
    });
    await vi.waitFor(() => expect(facade.listeners().length).toBe(2));
    expect(facade.listeners().find((l) => l.id === 'u-2')?.stageRequest.kind).toBe('invited');
    expect(facade.listeners().find((l) => l.id === 'u-1')?.stageRequest.kind).toBe('handRaised');

    // Host accepts u-1 from raised-hands queue -> calls /stage/promote/u-1 directly (never /stage/invite)
    facade.approveRequest('room-1', 'u-1');
    http
      .expectOne({ method: 'POST', url: '/api/v1/voice-rooms/room-1/stage/promote/u-1' })
      .flush(null);
    expect(facade.pendingRequests().length).toBe(0);
    expect(facade.handCount()).toBe(0);
    expect(facade.speakers().map((s) => s.id)).toEqual(['host', 'u-1']);

    // Cancel u-2's invite
    facade.cancelStageInvite('room-1', 'u-2');
    http
      .expectOne({ method: 'DELETE', url: '/api/v1/voice-rooms/room-1/stage/invite/u-2' })
      .flush(null);
    expect(facade.listeners().find((l) => l.id === 'u-2')?.stageRequest.kind).toBe('none');

    // Host invites u-2 from audience menu -> calls /stage/invite/u-2
    const u2Listener = facade.listeners().find((l) => l.id === 'u-2')!;
    facade.listenerAction('room-1', { action: 'invite', listener: u2Listener }, vi.fn());
    http
      .expectOne({ method: 'POST', url: '/api/v1/voice-rooms/room-1/stage/invite/u-2' })
      .flush(null);
    expect(facade.listeners().find((l) => l.id === 'u-2')?.stageRequest.kind).toBe('invited');

    // Listener u-2 declines via realtime event
    liveKitListener?.onRoomEvent({
      type: 'STAGE_INVITE_DECLINED',
      targetUserId: 'u-2',
      stage: { speakers: ['host', 'u-1'], handRaiseQueue: [] },
      timestamp: '2026-01-01T00:00:05Z',
    });
    TestBed.tick();
    expect(facade.listeners().find((l) => l.id === 'u-2')?.stageRequest.kind).toBe('none');
    expect(toastSpy.show).toHaveBeenCalledWith('Kenji declined the stage invitation.');

    // Another invite expires via realtime event
    liveKitListener?.onRoomEvent({
      type: 'STAGE_INVITED',
      targetUserId: 'u-2',
      stage: { speakers: ['host', 'u-1'], handRaiseQueue: [], pendingInvites: ['u-2'] },
      timestamp: '2026-01-01T00:00:06Z',
    });
    expect(facade.listeners().find((l) => l.id === 'u-2')?.stageRequest.kind).toBe('invited');

    liveKitListener?.onRoomEvent({
      type: 'STAGE_INVITE_EXPIRED',
      targetUserId: 'u-2',
      stage: { speakers: ['host', 'u-1'], handRaiseQueue: [] },
      timestamp: '2026-01-01T00:01:06Z',
    });
    TestBed.tick();
    expect(facade.listeners().find((l) => l.id === 'u-2')?.stageRequest.kind).toBe('none');
    expect(toastSpy.show).toHaveBeenCalledWith('The stage invitation to Kenji expired.');
    for (const req of http.match('/api/v1/engagement-gamification/me')) {
      req.flush(null);
    }
    http.verify();
  });

  it('prompts invited listener to accept muted by default or decline, and dismisses stale invite on stage-full error', async () => {
    window.sessionStorage.clear();
    const identity = TestBed.inject(IdentityStore);
    identity.setProfile({
      id: 'listener-1',
      username: 'amina',
      displayName: 'Amina',
      bio: null,
      avatarUrl: null,
      countryCode: null,
      nativeLanguage: 'en',
      nativeLanguages: ['en'],
      learningLanguages: [],
      createdAt: '2026-01-01T00:00:00Z',
    });
    const facade = TestBed.inject(RoomFacade);
    const http = TestBed.inject(HttpTestingController);

    facade.enterRoom('room-1');
    http.expectOne('/api/v1/voice-rooms/room-1/participants/join').flush({
      ...session,
      role: 'LISTENER' as const,
      canPublishAudio: false,
      snapshot: {
        ...session.snapshot,
        audienceCount: 1,
        audience: {
          audiencePreview: [{ userId: 'listener-1', displayName: 'Amina' }],
          nextCursor: null,
          hasMoreAudience: false,
        },
        pendingInvites: [],
      },
    });
    await vi.waitFor(() => expect(facade.roomId()).toBe('room-1'));
    expect(facade.hasPendingStageInvite()).toBe(false);

    // Moderator invites current user
    liveKitListener?.onRoomEvent({
      type: 'STAGE_INVITED',
      targetUserId: 'listener-1',
      stage: { speakers: ['host'], handRaiseQueue: [], pendingInvites: ['listener-1'] },
      timestamp: '2026-01-01T00:00:05Z',
    });
    expect(facade.hasPendingStageInvite()).toBe(true);

    // Decline clears pending state
    facade.declineStageInvite('room-1');
    http
      .expectOne({ method: 'POST', url: '/api/v1/voice-rooms/room-1/stage/invite/decline' })
      .flush(null);
    expect(facade.hasPendingStageInvite()).toBe(false);
    expect(toastSpy.show).not.toHaveBeenCalled();

    // Invited again, then accept hits 409 stage-full race condition -> clears invite & shows error
    liveKitListener?.onRoomEvent({
      type: 'STAGE_INVITED',
      targetUserId: 'listener-1',
      stage: { speakers: ['host'], handRaiseQueue: [], pendingInvites: ['listener-1'] },
      timestamp: '2026-01-01T00:00:10Z',
    });
    expect(facade.hasPendingStageInvite()).toBe(true);

    facade.acceptStageInvite('room-1');
    http.expectOne({ method: 'POST', url: '/api/v1/voice-rooms/room-1/stage/invite/accept' }).flush(
      {
        type: 'urn:SadaFM:live-communication:problem:stage-full',
        detail: 'All 6 stage seats are taken',
      },
      { status: 409, statusText: 'Conflict' },
    );
    await vi.waitFor(() => expect(facade.hasPendingStageInvite()).toBe(false));
    expect(toastSpy.show).toHaveBeenCalledWith("Couldn't accept the stage invitation.");
    toastSpy.show.mockClear();

    // Invited again and accepted -> joins stage with mic muted by default
    liveKitListener?.onRoomEvent({
      type: 'STAGE_INVITED',
      targetUserId: 'listener-1',
      stage: { speakers: ['host'], handRaiseQueue: [], pendingInvites: ['listener-1'] },
      timestamp: '2026-01-01T00:00:15Z',
    });
    facade.acceptStageInvite('room-1');
    http
      .expectOne({ method: 'POST', url: '/api/v1/voice-rooms/room-1/stage/invite/accept' })
      .flush({
        ...session,
        role: 'SPEAKER' as const,
        canPublishAudio: true,
        isSelfMuted: false,
        room: {
          ...room,
          speakers: ['host', 'listener-1'],
        },
      });
    await vi.waitFor(() => {
      const reqs = http.match({
        method: 'PUT',
        url: '/api/v1/voice-rooms/room-1/stage/self-mute',
      });
      if (reqs.length === 0) {
        throw new Error('Waiting for PUT /stage/self-mute');
      }
      expect(reqs[0]?.request.body).toEqual({ muted: true });
      reqs[0]?.flush(null);
    });
    expect(facade.hasPendingStageInvite()).toBe(false);
    expect(facade.speakers().map((s) => s.id)).toContain('listener-1');
    expect(facade.muted()).toBe(true);
    expect(setMicrophoneSpy).not.toHaveBeenCalledWith(true);
    expect(toastSpy.show).not.toHaveBeenCalled();
    for (const req of http.match('/api/v1/engagement-gamification/me')) {
      req.flush(null);
    }
    http.verify();
  });

  it('keeps a saved Notebook phrase when HOST_SUCCESSOR_REQUIRED interrupts leaving', async () => {
    window.sessionStorage.clear();
    window.localStorage.clear();
    TestBed.overrideProvider(WordNotebookApi, { useValue: null });
    TestBed.inject(IdentityStore).setProfile({
      id: 'host',
      username: 'host',
      displayName: 'Host',
      bio: null,
      avatarUrl: null,
      countryCode: null,
      nativeLanguage: 'en',
      nativeLanguages: ['en'],
      learningLanguages: [],
      createdAt: '2026-01-01T00:00:00Z',
    });
    const facade = TestBed.inject(RoomFacade);
    const http = TestBed.inject(HttpTestingController);

    facade.enterRoom('room-1');
    http.expectOne('/api/v1/voice-rooms/room-1/participants/join').flush(session);
    await vi.waitFor(() => expect(facade.roomId()).toBe('room-1'));
    TestBed.tick();

    facade.commentAction('room-1', {
      action: 'save-word',
      message: {
        id: 'msg-bookmark',
        authorId: 'host',
        author: 'Host',
        avatarText: 'H',
        avatarClass: 'grad',
        timeLabel: 'Just now',
        text: 'Qué tal todo?',
        isHost: true,
        isYou: true,
        reactions: [],
      },
    });
    const notebook = TestBed.inject(WordNotebookStorage);
    expect(notebook.has(facade.currentUserId(), 'Qué tal todo?')).toBe(true);
    expect(toastSpy.show).toHaveBeenCalledWith('Saved to notebook.');

    facade.leaveQuietly('room-1');
    const leaveReq = await vi.waitFor(() =>
      http.expectOne({ method: 'POST', url: '/api/v1/voice-rooms/room-1/participants/leave' }),
    );
    leaveReq.flush(
      {
        type: 'urn:SadaFM:live-communication:problem:host-successor-required',
        detail: 'Pick a new host first.',
      },
      { status: 409, statusText: 'Conflict' },
    );

    await vi.waitFor(() => expect(facade.chooseSuccessorOpen()).toBe(true));
    TestBed.tick();
    expect(notebook.has(facade.currentUserId(), 'Qué tal todo?')).toBe(true);
    http.expectOne('/api/v1/engagement-gamification/me').flush(null);
    http.verify();
  });

  it('refreshes server-backed achievements on new progressEvents', async () => {
    window.localStorage.clear();
    const facade = TestBed.inject(RoomFacade);
    const http = TestBed.inject(HttpTestingController);
    const achievements = TestBed.inject(EngagementAchievementsService);
    const refreshSpy = vi.spyOn(achievements, 'refresh').mockImplementation(() => undefined);

    facade.enterRoom('room-1');
    http.expectOne('/api/v1/voice-rooms/room-1/participants/join').flush(session);
    await vi.waitFor(() => expect(facade.roomId()).toBe('room-1'));
    TestBed.tick();

    const myId = facade.currentUserId();
    const stageStore = TestBed.inject(RoomStageStore);
    stageStore.applyEngagementUpdate({
      revision: 1,
      serverNow: 1_000,
      progressEvents: [
        {
          eventId: 'ev-other',
          userId: 'someone-else',
          activityId: 'wc-1',
          kind: 'WORD_SOLVE',
          correct: true,
          points: 90,
          createdAt: 1_000,
        },
        {
          eventId: 'ev-me-1',
          userId: myId,
          activityId: 'wc-1',
          kind: 'WORD_SOLVE',
          correct: true,
          points: 100,
          rank: 1,
          elapsedSeconds: 2,
          createdAt: 1_000,
        },
      ],
    });
    TestBed.tick();
    expect(refreshSpy).toHaveBeenCalledTimes(1);

    // Repeating the same eventId does not re-trigger refresh
    stageStore.applyEngagementUpdate({
      revision: 2,
      serverNow: 2_000,
      progressEvents: [
        {
          eventId: 'ev-me-1',
          userId: myId,
          activityId: 'wc-1',
          kind: 'WORD_SOLVE',
          correct: true,
          points: 100,
          rank: 1,
          elapsedSeconds: 2,
          createdAt: 1_000,
        },
      ],
    });
    TestBed.tick();
    expect(refreshSpy).toHaveBeenCalledTimes(1);

    http.verify();
  });
});
