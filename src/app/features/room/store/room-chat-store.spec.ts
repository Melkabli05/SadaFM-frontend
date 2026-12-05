import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { provideNoopAuthForTests } from '../../../core/auth/auth.providers';
import { IdentityStore } from '../../../core/auth/identity';
import { httpErrorInterceptor } from '../../../core/http/http-error.interceptor';
import type { LiveKitListener } from '../models/livekit.model';
import { LIVEKIT_CONNECTOR } from '../tokens/livekit-connector.token';
import { LiveRoomStore } from './live-room-store';

describe('RoomChatStore comment reactions', () => {
  const base = '/api/v1/voice-rooms/room-1';
  const room = {
    id: 'room-1',
    hostId: 'host',
    title: 'Practice',
    topic: '',
    targetLanguage: 'es',
    nativeLanguage: 'en',
    maxStageSeats: 6,
    speakers: ['host'],
    participantCount: 3,
    handRaiseCount: 0,
  };
  const comment = {
    id: 'c-1',
    type: 'TEXT' as const,
    authorId: 'host',
    content: 'Hola a todos',
    createdAt: '2026-01-01T00:00:00Z',
  };

  let listener!: LiveKitListener;
  let store: LiveRoomStore;
  let http: HttpTestingController;

  async function setupRoom(
    reactions: {
      commentId: string;
      counts: Partial<Record<'HEART' | 'FIRE' | 'CLAP' | 'THUMBS_UP', number>>;
      mine?: 'HEART' | 'FIRE' | 'CLAP' | 'THUMBS_UP' | null;
    }[] = [],
  ): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([httpErrorInterceptor])),
        provideHttpClientTesting(),
        provideNoopAuthForTests(),
        {
          provide: LIVEKIT_CONNECTOR,
          useValue: async (
            _url: string,
            _token: string,
            _opts: unknown,
            events: LiveKitListener,
          ) => {
            listener = events;
            return {
              setMicrophone: async () => undefined,
              setNoiseIsolation: async () => 'webrtc-fallback' as const,
              selectAudioInputDevice: async () => undefined,
              listAudioInputDevices: async () => [],
              startAudio: async () => undefined,
              disconnect: async () => undefined,
            };
          },
        },
      ],
    });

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

    store = TestBed.inject(LiveRoomStore);
    http = TestBed.inject(HttpTestingController);

    let entered = false;
    store.enterRoom('room-1', (ok) => {
      entered = ok;
    });
    await vi.waitFor(() =>
      http.expectOne(`${base}/participants/join`).flush({
        room,
        mediaUrl: 'wss://example.invalid',
        mediaToken: 'tok',
        role: 'HOST',
        canPublishAudio: true,
        snapshot: {
          speakers: [{ userId: 'host', displayName: 'Host', isReconnecting: false }],
          audienceCount: 2,
          audience: {
            audiencePreview: [
              { userId: 'user-b', displayName: 'User B', isReconnecting: false },
              { userId: 'user-c', displayName: 'User C', isReconnecting: false },
            ],
            nextCursor: null,
            hasMoreAudience: false,
          },
          handRaiseQueue: [],
          chat: {
            comments: [comment],
            topic: null,
            muted: false,
            mutedUsers: [],
            reactions,
          },
        },
      }),
    );
    await vi.waitFor(() => expect(entered).toBe(true));
  }

  afterEach(() => {
    store?.rememberRoom(null);
  });

  it('applies atomic +1/-1 optimistic updates and deduplicates server echoes before and after HTTP response', async () => {
    await setupRoom();

    // Add HEART optimistically -> +1
    store.chat.toggleReaction('c-1', 'HEART');
    expect(store.chat.commentReactions().get('c-1')).toEqual({
      counts: { HEART: 1 },
      mine: 'HEART',
    });

    // Echo arrives BEFORE HTTP completes -> must NOT double-increment to 2
    listener.onChatEvent({
      type: 'COMMENT_REACTED',
      roomId: 'room-1',
      commentId: 'c-1',
      targetUserId: 'host',
      reaction: 'HEART',
      previous: null,
      timestamp: '2026-01-01T00:00:01.000Z',
    });
    expect(store.chat.commentReactions().get('c-1')).toEqual({
      counts: { HEART: 1 },
      mine: 'HEART',
    });

    http.expectOne({ method: 'PUT', url: `${base}/comments/c-1/reaction` }).flush(null);

    // Duplicate echo arrives AFTER HTTP completes -> still 1, never 2
    listener.onChatEvent({
      type: 'COMMENT_REACTED',
      roomId: 'room-1',
      commentId: 'c-1',
      targetUserId: 'host',
      reaction: 'HEART',
      previous: null,
      timestamp: '2026-01-01T00:00:01.000Z',
    });
    expect(store.chat.commentReactions().get('c-1')).toEqual({
      counts: { HEART: 1 },
      mine: 'HEART',
    });

    // Toggle off HEART -> -1
    store.chat.toggleReaction('c-1', 'HEART');
    expect(store.chat.commentReactions().get('c-1')).toEqual({
      counts: {},
      mine: null,
    });
    http.expectOne({ method: 'DELETE', url: `${base}/comments/c-1/reaction` }).flush(null);
    listener.onChatEvent({
      type: 'COMMENT_REACTED',
      roomId: 'room-1',
      commentId: 'c-1',
      targetUserId: 'host',
      reaction: null,
      previous: 'HEART',
      timestamp: '2026-01-01T00:00:02.000Z',
    });
    expect(store.chat.commentReactions().get('c-1')).toEqual({
      counts: {},
      mine: null,
    });

    http.verify();
  });

  it('serializes rapid clicks (add -> remove -> switch) without race conditions or +2 jumps', async () => {
    await setupRoom();

    // 3 rapid clicks before the first HTTP request finishes
    store.chat.toggleReaction('c-1', 'HEART');
    expect(store.chat.commentReactions().get('c-1')).toEqual({
      counts: { HEART: 1 },
      mine: 'HEART',
    });

    store.chat.toggleReaction('c-1', 'HEART');
    expect(store.chat.commentReactions().get('c-1')).toEqual({
      counts: {},
      mine: null,
    });

    store.chat.toggleReaction('c-1', 'FIRE');
    expect(store.chat.commentReactions().get('c-1')).toEqual({
      counts: { FIRE: 1 },
      mine: 'FIRE',
    });

    // Only ONE HTTP request should be in flight right now (PUT HEART)
    const firstReq = http.expectOne({ method: 'PUT', url: `${base}/comments/c-1/reaction` });
    expect(firstReq.request.body).toEqual({ reaction: 'HEART' });

    // Intermediate echo for HEART arrives -> must NOT revert FIRE or double-count
    listener.onChatEvent({
      type: 'COMMENT_REACTED',
      roomId: 'room-1',
      commentId: 'c-1',
      targetUserId: 'host',
      reaction: 'HEART',
      previous: null,
      timestamp: '2026-01-01T00:00:01.000Z',
    });
    expect(store.chat.commentReactions().get('c-1')).toEqual({
      counts: { FIRE: 1 },
      mine: 'FIRE',
    });

    // Complete first HTTP -> coalesces directly to PUT FIRE
    firstReq.flush(null);
    const secondReq = http.expectOne({ method: 'PUT', url: `${base}/comments/c-1/reaction` });
    expect(secondReq.request.body).toEqual({ reaction: 'FIRE' });
    secondReq.flush(null);

    // Final echo for FIRE arrives -> stays at 1
    listener.onChatEvent({
      type: 'COMMENT_REACTED',
      roomId: 'room-1',
      commentId: 'c-1',
      targetUserId: 'host',
      reaction: 'FIRE',
      previous: 'HEART',
      timestamp: '2026-01-01T00:00:02.000Z',
    });
    expect(store.chat.commentReactions().get('c-1')).toEqual({
      counts: { FIRE: 1 },
      mine: 'FIRE',
    });

    http.verify();
  });

  it('handles concurrent multi-user reactions and deduplicates duplicate/out-of-order events', async () => {
    await setupRoom();

    // Local user adds THUMBS_UP (1)
    store.chat.toggleReaction('c-1', 'THUMBS_UP');
    expect(store.chat.commentReactions().get('c-1')).toEqual({
      counts: { THUMBS_UP: 1 },
      mine: 'THUMBS_UP',
    });

    // User B concurrently adds THUMBS_UP -> count becomes 2
    listener.onChatEvent({
      type: 'COMMENT_REACTED',
      roomId: 'room-1',
      commentId: 'c-1',
      targetUserId: 'user-b',
      reaction: 'THUMBS_UP',
      previous: null,
      timestamp: '2026-01-01T00:00:05.000Z',
    });
    expect(store.chat.commentReactions().get('c-1')).toEqual({
      counts: { THUMBS_UP: 2 },
      mine: 'THUMBS_UP',
    });

    // Duplicate event for User B (even with null previous and no timestamp) -> remains 2!
    listener.onChatEvent({
      type: 'COMMENT_REACTED',
      roomId: 'room-1',
      commentId: 'c-1',
      targetUserId: 'user-b',
      reaction: 'THUMBS_UP',
      previous: null,
    });
    expect(store.chat.commentReactions().get('c-1')).toEqual({
      counts: { THUMBS_UP: 2 },
      mine: 'THUMBS_UP',
    });

    // User C adds THUMBS_UP -> count becomes 3
    listener.onChatEvent({
      type: 'COMMENT_REACTED',
      roomId: 'room-1',
      commentId: 'c-1',
      targetUserId: 'user-c',
      reaction: 'THUMBS_UP',
      previous: null,
      timestamp: '2026-01-01T00:00:06.000Z',
    });
    expect(store.chat.commentReactions().get('c-1')).toEqual({
      counts: { THUMBS_UP: 3 },
      mine: 'THUMBS_UP',
    });

    // Stale out-of-order remove event for User B (timestamp older than 00:00:05) -> ignored
    listener.onChatEvent({
      type: 'COMMENT_REACTED',
      roomId: 'room-1',
      commentId: 'c-1',
      targetUserId: 'user-b',
      reaction: null,
      previous: 'THUMBS_UP',
      timestamp: '2026-01-01T00:00:03.000Z',
    });
    expect(store.chat.commentReactions().get('c-1')).toEqual({
      counts: { THUMBS_UP: 3 },
      mine: 'THUMBS_UP',
    });

    // User B switches THUMBS_UP -> CLAP
    listener.onChatEvent({
      type: 'COMMENT_REACTED',
      roomId: 'room-1',
      commentId: 'c-1',
      targetUserId: 'user-b',
      reaction: 'CLAP',
      previous: 'THUMBS_UP',
      timestamp: '2026-01-01T00:00:07.000Z',
    });
    expect(store.chat.commentReactions().get('c-1')).toEqual({
      counts: { THUMBS_UP: 2, CLAP: 1 },
      mine: 'THUMBS_UP',
    });

    http.expectOne({ method: 'PUT', url: `${base}/comments/c-1/reaction` }).flush(null);
    http.verify();
  });

  it('rolls back optimistic reaction count on HTTP error and reconciles snapshot state', async () => {
    await setupRoom([{ commentId: 'c-1', counts: { HEART: 2 }, mine: 'HEART' }]);

    // Duplicate echo for snapshot-included self reaction must NOT increment HEART to 3
    listener.onChatEvent({
      type: 'COMMENT_REACTED',
      roomId: 'room-1',
      commentId: 'c-1',
      targetUserId: 'host',
      reaction: 'HEART',
      previous: null,
      timestamp: '2026-01-01T00:00:01.000Z',
    });
    expect(store.chat.commentReactions().get('c-1')).toEqual({
      counts: { HEART: 2 },
      mine: 'HEART',
    });

    // Switch HEART -> FIRE optimistically (HEART: 1, FIRE: 1)
    let feedback: { ok: boolean; message?: string } | undefined;
    store.chat.toggleReaction('c-1', 'FIRE', (res) => {
      feedback = res;
    });
    expect(store.chat.commentReactions().get('c-1')).toEqual({
      counts: { HEART: 1, FIRE: 1 },
      mine: 'FIRE',
    });

    // Server rejects with 429 -> rolls back cleanly to HEART: 2, mine: 'HEART'
    http
      .expectOne({ method: 'PUT', url: `${base}/comments/c-1/reaction` })
      .flush(
        { detail: 'Reacting too fast' },
        { status: 429, statusText: 'Too Many Requests' },
      );
    expect(feedback).toEqual({ ok: false, message: 'Reacting too fast' });
    expect(store.chat.commentReactions().get('c-1')).toEqual({
      counts: { HEART: 2 },
      mine: 'HEART',
    });

    http.verify();
  });

  it('reconciles chat reload snapshots with pending optimistic reactions without double-counting or false errors', async () => {
    await setupRoom([{ commentId: 'c-1', counts: { HEART: 1 }, mine: null }]);

    // Start reloadMessages while the user clicks HEART and FIRE rapidly
    let reloadOk: boolean | undefined;
    store.chat.reloadMessages((ok) => {
      reloadOk = ok;
    });

    store.chat.toggleReaction('c-1', 'HEART');
    store.chat.toggleReaction('c-1', 'FIRE');
    expect(store.chat.commentReactions().get('c-1')).toEqual({
      counts: { HEART: 1, FIRE: 1 },
      mine: 'FIRE',
    });

    // Snapshot returns with user-b's HEART updated to 2, mine still null because PUT HEART hasn't finished yet
    http.expectOne(`${base}/comments`).flush({
      comments: [comment],
      topic: null,
      muted: false,
      mutedUsers: [],
      reactions: [{ commentId: 'c-1', counts: { HEART: 2 }, mine: null }],
    });
    expect(reloadOk).toBe(true);
    expect(store.chat.chatError()).toBe(false);
    // Pending optimistic FIRE (+1) is preserved cleanly on top of snapshot HEART (2)
    expect(store.chat.commentReactions().get('c-1')).toEqual({
      counts: { HEART: 2, FIRE: 1 },
      mine: 'FIRE',
    });

    // Complete PUT HEART -> coalesces to PUT FIRE
    const firstReq = http.expectOne({ method: 'PUT', url: `${base}/comments/c-1/reaction` });
    expect(firstReq.request.body).toEqual({ reaction: 'HEART' });
    firstReq.flush(null);

    const secondReq = http.expectOne({ method: 'PUT', url: `${base}/comments/c-1/reaction` });
    expect(secondReq.request.body).toEqual({ reaction: 'FIRE' });
    secondReq.flush(null);

    // Duplicate server echoes after settling do not change counts
    listener.onChatEvent({
      type: 'COMMENT_REACTED',
      roomId: 'room-1',
      commentId: 'c-1',
      targetUserId: 'host',
      reaction: 'FIRE',
      previous: 'HEART',
      timestamp: '2026-01-01T00:00:05.000Z',
    });
    expect(store.chat.commentReactions().get('c-1')).toEqual({
      counts: { HEART: 2, FIRE: 1 },
      mine: 'FIRE',
    });

    http.verify();
  });

  it('handles rapid toggle back to original reaction and resets tracking when comment is deleted', async () => {
    await setupRoom();

    let firstCb: { ok: boolean } | undefined;
    let secondCb: { ok: boolean } | undefined;
    store.chat.toggleReaction('c-1', 'CLAP', (res) => {
      firstCb = res;
    });
    store.chat.toggleReaction('c-1', 'CLAP', (res) => {
      secondCb = res;
    });
    expect(store.chat.commentReactions().get('c-1')).toEqual({
      counts: {},
      mine: null,
    });

    // PUT CLAP fails after user already toggled back to null -> UI remains at 0 without negative counts
    http
      .expectOne({ method: 'PUT', url: `${base}/comments/c-1/reaction` })
      .flush({ detail: 'Reacting too fast' }, { status: 429, statusText: 'Too Many Requests' });
    expect(firstCb?.ok).toBe(false);
    expect(secondCb?.ok).toBe(false);
    expect(store.chat.commentReactions().get('c-1')).toEqual({
      counts: {},
      mine: null,
    });

    // Add CLAP cleanly, delete comment, and verify reaction map is cleared
    store.chat.toggleReaction('c-1', 'CLAP');
    http.expectOne({ method: 'PUT', url: `${base}/comments/c-1/reaction` }).flush(null);
    expect(store.chat.commentReactions().get('c-1')).toEqual({
      counts: { CLAP: 1 },
      mine: 'CLAP',
    });

    listener.onChatEvent({ type: 'COMMENT_DELETED', commentId: 'c-1' });
    expect(store.chat.commentReactions().has('c-1')).toBe(false);

    http.verify();
  });

  it('flattens reply-to-reply onto root parent, sends structured mentions, and excludes self notifications', async () => {
    await setupRoom();

    // Parent comment 'c-1' authored by 'host' already exists. Add a reply 'r-1' from user-b.
    listener.onChatEvent({
      type: 'COMMENT_POSTED',
      comment: {
        id: 'r-1',
        type: 'TEXT',
        authorId: 'user-b',
        content: 'Nice room!',
        replyTo: 'c-1',
        createdAt: '2026-01-01T00:00:05Z',
      },
    });

    // Reply notification fires immediately for user-b replying to host's comment
    expect(store.chat.latestNotification()?.kind).toBe('reply');
    expect(store.chat.latestNotification()?.summary).toContain('User B replied to your comment');

    // Replying to r-1 flattens replyTo -> 'c-1' and sends clean content + native structured mentions
    store.chat.setReplyTarget('User B', 'r-1');
    store.chat.sendMessage('@User B thanks!', undefined, undefined, [
      { userId: 'user-b', offset: 0, length: 7, username: null, displayName: 'User B' },
    ]);
    const post = http.expectOne({ method: 'POST', url: `${base}/comments` });
    expect(post.request.body).toEqual({
      type: 'TEXT',
      content: '@User B thanks!',
      replyTo: 'c-1',
      mentions: [{ userId: 'user-b', offset: 0, length: 7, username: null, displayName: 'User B' }],
    });
    post.flush({
      id: 'r-2',
      type: 'TEXT',
      authorId: 'host',
      content: '@User B thanks!',
      replyTo: 'c-1',
      mentions: [{ userId: 'user-b', offset: 0, length: 7, username: null, displayName: 'User B' }],
      createdAt: '2026-01-01T00:00:06Z',
    });

    const sentMsg = store.chat.messages().find((m) => m.id === 'r-2');
    expect(sentMsg?.text).toBe('@User B thanks!');
    expect(sentMsg?.mentions).toEqual([
      { userId: 'user-b', offset: 0, length: 7, displayText: '@User B' },
    ]);

    // Self comment echo does NOT trigger notification
    const beforeNotifId = store.chat.latestNotification()?.id;
    listener.onChatEvent({
      type: 'COMMENT_POSTED',
      comment: {
        id: 'r-2',
        type: 'TEXT',
        authorId: 'host',
        content: '@Host self mention',
        replyTo: 'c-1',
        mentions: [{ userId: 'host', offset: 0, length: 5 }],
        createdAt: '2026-01-01T00:00:06Z',
      },
    });
    expect(store.chat.latestNotification()?.id).toBe(beforeNotifId);

    // Native structured mention targeting a DIFFERENT user with the same display name ("Host") must NOT trigger self notification
    listener.onChatEvent({
      type: 'COMMENT_POSTED',
      comment: {
        id: 'm-other-host',
        type: 'TEXT',
        authorId: 'user-c',
        content: 'Hey @Host welcome',
        mentions: [{ userId: 'user-b', offset: 4, length: 5, displayName: 'Host' }],
        createdAt: '2026-01-01T00:00:06.500Z',
      },
    });
    expect(store.chat.latestNotification()?.id).toBe(beforeNotifId);
    const otherHostMsg = store.chat.messages().find((m) => m.id === 'm-other-host');
    // Live display name ("User B") overrides stale snapshot ("Host"), bound strictly to user-b
    expect(otherHostMsg?.text).toBe('Hey @User B welcome');
    expect(otherHostMsg?.mentions).toEqual([
      { userId: 'user-b', offset: 4, length: 7, displayText: '@User B' },
    ]);
    expect(otherHostMsg?.isDirectedToYou).toBe(false);

    // Native mention from another participant targeting host triggers mention notification immediately
    listener.onChatEvent({
      type: 'COMMENT_POSTED',
      comment: {
        id: 'm-3',
        type: 'TEXT',
        authorId: 'user-c',
        content: 'Hey @Host welcome',
        mentions: [{ userId: 'host', offset: 4, length: 5, displayName: 'Host' }],
        createdAt: '2026-01-01T00:00:07Z',
      },
    });
    expect(store.chat.latestNotification()?.kind).toBe('mention');
    expect(store.chat.latestNotification()?.summary).toContain('User C mentioned you');
    const hostMentionMsg = store.chat.messages().find((m) => m.id === 'm-3');
    expect(hostMentionMsg?.text).toBe('Hey @Host welcome');
    expect(hostMentionMsg?.isDirectedToYou).toBe(true);

    // Backward compatibility: legacy wire-encoded `<@userId|Fallback>` comment still decodes cleanly
    listener.onChatEvent({
      type: 'COMMENT_POSTED',
      comment: {
        id: 'm-legacy',
        type: 'TEXT',
        authorId: 'user-c',
        content: 'Legacy <@user-b|Old B> ping',
        createdAt: '2026-01-01T00:00:08Z',
      },
    });
    const legacyMsg = store.chat.messages().find((m) => m.id === 'm-legacy');
    expect(legacyMsg?.text).toBe('Legacy @User B ping');
    expect(legacyMsg?.mentions).toEqual([
      { userId: 'user-b', offset: 7, length: 7, displayText: '@User B' },
    ]);

    http.verify();
  });

  it('batches reactions to your comments to prevent notification spam and ignores self or removals', async () => {
    vi.useFakeTimers();
    try {
      await setupRoom();

      // Self reaction never notifies
      store.chat.toggleReaction('c-1', 'HEART');
      http.expectOne({ method: 'PUT', url: `${base}/comments/c-1/reaction` }).flush(null);

      // Two other users react rapidly to host's comment 'c-1'
      listener.onChatEvent({
        type: 'COMMENT_REACTED',
        roomId: 'room-1',
        commentId: 'c-1',
        targetUserId: 'user-b',
        reaction: 'CLAP',
        previous: null,
        timestamp: '2026-01-01T00:00:10Z',
      });
      listener.onChatEvent({
        type: 'COMMENT_REACTED',
        roomId: 'room-1',
        commentId: 'c-1',
        targetUserId: 'user-c',
        reaction: 'FIRE',
        previous: null,
        timestamp: '2026-01-01T00:00:11Z',
      });

      // Not emitted immediately — buffered cleanly
      expect(store.chat.latestNotification()).toBeNull();

      vi.advanceTimersByTime(2600);
      expect(store.chat.latestNotification()?.kind).toBe('reaction');
      expect(store.chat.latestNotification()?.summary).toBe(
        'User B and User C reacted to your comments',
      );

      // Removing a reaction does not trigger a notification
      const prevId = store.chat.latestNotification()?.id;
      listener.onChatEvent({
        type: 'COMMENT_REACTED',
        roomId: 'room-1',
        commentId: 'c-1',
        targetUserId: 'user-b',
        reaction: null,
        previous: 'CLAP',
        timestamp: '2026-01-01T00:00:12Z',
      });
      vi.advanceTimersByTime(5000);
      expect(store.chat.latestNotification()?.id).toBe(prevId);

      http.verify();
    } finally {
      vi.useRealTimers();
    }
  });

  it('attributes hints, word solve results, and truth explanations to System while keeping user guesses and story lines on the user', async () => {
    await setupRoom();

    listener.onChatEvent({
      type: 'COMMENT_POSTED',
      comment: {
        id: 'sys-hint',
        type: 'TEXT',
        authorId: 'host',
        content: 'Word hint: _ r o _ (4 letters)',
        createdAt: '2026-01-01T00:01:00Z',
      },
    });
    listener.onChatEvent({
      type: 'COMMENT_POSTED',
      comment: {
        id: 'sys-result',
        type: 'TEXT',
        authorId: 'host',
        content: '🎯 User B solved the word! (#1 · +100 pts · 4.0s)',
        createdAt: '2026-01-01T00:01:05Z',
      },
    });
    listener.onChatEvent({
      type: 'COMMENT_POSTED',
      comment: {
        id: 'sys-exp',
        type: 'TEXT',
        authorId: 'host',
        content: 'Why #2 was odd: Never visited Lisbon.',
        createdAt: '2026-01-01T00:01:10Z',
      },
    });
    listener.onChatEvent({
      type: 'COMMENT_POSTED',
      comment: {
        id: 'user-guess',
        type: 'TEXT',
        authorId: 'user-b',
        content: 'Guess: frog',
        createdAt: '2026-01-01T00:01:04Z',
      },
    });
    listener.onChatEvent({
      type: 'COMMENT_POSTED',
      comment: {
        id: 'user-story',
        type: 'TEXT',
        authorId: 'user-c',
        content: 'Story: Then the train arrived.',
        createdAt: '2026-01-01T00:01:15Z',
      },
    });

    const msgs = store.chat.messages();
    const hintMsg = msgs.find((m) => m.id === 'sys-hint');
    const resultMsg = msgs.find((m) => m.id === 'sys-result');
    const expMsg = msgs.find((m) => m.id === 'sys-exp');
    const guessMsg = msgs.find((m) => m.id === 'user-guess');
    const storyMsg = msgs.find((m) => m.id === 'user-story');

    expect(hintMsg).toMatchObject({
      author: 'System',
      isSystem: true,
      systemKind: 'hint',
      isHost: false,
      isYou: false,
    });
    expect(hintMsg?.authorId).toBeUndefined();

    expect(resultMsg).toMatchObject({
      author: 'System',
      isSystem: true,
      systemKind: 'result',
      isHost: false,
      isYou: false,
      text: 'User B solved the word! (#1 · +100 pts · 4.0s)',
    });
    expect(expMsg).toMatchObject({
      author: 'System',
      isSystem: true,
      systemKind: 'explanation',
      isHost: false,
      isYou: false,
    });

    expect(guessMsg?.isSystem).toBeUndefined();
    expect(guessMsg?.author).toBe('User B');
    expect(guessMsg?.authorId).toBe('user-b');

    expect(storyMsg?.isSystem).toBeUndefined();
    expect(storyMsg?.author).toBe('User C');
    expect(storyMsg?.authorId).toBe('user-c');

    expect(store.chat.latestNotification()).toBeNull();

    store.chat.setReplyTarget('User B', 'user-guess', 'Guess: frog');
    store.chat.sendMessage('Word hint: f r _ g (4 letters)', undefined, undefined, undefined, {
      standalone: true,
    });
    const standaloneReq = http.expectOne('/api/v1/voice-rooms/room-1/comments');
    expect(standaloneReq.request.body).toEqual({
      type: 'TEXT',
      content: 'Word hint: f r _ g (4 letters)',
      replyTo: null,
    });
    standaloneReq.flush({
      id: 'sys-hint-2',
      type: 'TEXT',
      authorId: 'host',
      content: 'Word hint: f r _ g (4 letters)',
      createdAt: '2026-01-01T00:01:20Z',
    });
    expect(store.chat.replyTarget()).toBe('User B');
    http.verify();
  });
});

