import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { Observable } from 'rxjs';
import { API_BASE_URL } from '../../../core/http/api-base-url.token';
import { VoiceRoomApi } from './voice-room-api';

const API_BASE = 'https://api.example.test/api';
const ROOM_ID = 'room-1';
const TARGET_USER_ID = 'user/2';
const COMMENT_ID = 'comment/3';

interface RoomApiCall {
  readonly method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  readonly path: string;
  readonly body: unknown;
  readonly invoke: (api: VoiceRoomApi) => Observable<unknown>;
}

describe('VoiceRoomApi HTTP contract', () => {
  let api: VoiceRoomApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: API_BASE },
        VoiceRoomApi,
      ],
    });
    api = TestBed.inject(VoiceRoomApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function expectCall(call: RoomApiCall): void {
    call.invoke(api).subscribe();
    const request = http.expectOne(`${API_BASE}/v1/voice-rooms/${ROOM_ID}/${call.path}`);
    expect(request.request.method).toBe(call.method);
    expect(request.request.body).toEqual(call.body);
    request.flush({});
  }

  it('keeps snapshot and chat reads as GETs and encodes audience cursors', () => {
    api.getSnapshot(ROOM_ID).subscribe();
    const snapshot = http.expectOne(`${API_BASE}/v1/voice-rooms/${ROOM_ID}/participants/snapshot`);
    expect(snapshot.request.method).toBe('GET');
    expect(snapshot.request.body).toBeNull();
    snapshot.flush({});

    api.getChatState(ROOM_ID).subscribe();
    const chat = http.expectOne(`${API_BASE}/v1/voice-rooms/${ROOM_ID}/comments`);
    expect(chat.request.method).toBe('GET');
    expect(chat.request.body).toBeNull();
    chat.flush({});

    api.getAudience(ROOM_ID, 'page 2/+').subscribe();
    const audience = http.expectOne(
      (request) => request.url === `${API_BASE}/v1/voice-rooms/${ROOM_ID}/participants/audience`,
    );
    expect(audience.request.method).toBe('GET');
    expect(audience.request.params.get('cursor')).toBe('page 2/+');
    audience.flush({});

    api.getAudience(ROOM_ID, null).subscribe();
    const firstAudiencePage = http.expectOne(
      `${API_BASE}/v1/voice-rooms/${ROOM_ID}/participants/audience`,
    );
    expect(firstAudiencePage.request.params.has('cursor')).toBe(false);
    firstAudiencePage.flush({});
  });

  it('preserves participant, stage, and moderator methods, paths, and payloads', () => {
    const calls: readonly RoomApiCall[] = [
      {
        method: 'POST',
        path: 'participants/join',
        body: null,
        invoke: (client) => client.join(ROOM_ID),
      },
      {
        method: 'POST',
        path: 'keepalive',
        body: null,
        invoke: (client) => client.keepalive(ROOM_ID),
      },
      {
        method: 'POST',
        path: 'invites',
        body: { targetUserId: TARGET_USER_ID },
        invoke: (client) => client.inviteToRoom(ROOM_ID, TARGET_USER_ID),
      },
      {
        method: 'POST',
        path: 'participants/leave',
        body: null,
        invoke: (client) => client.leave(ROOM_ID),
      },
      {
        method: 'POST',
        path: 'participants/leave',
        body: { successorUserId: TARGET_USER_ID },
        invoke: (client) => client.leave(ROOM_ID, TARGET_USER_ID),
      },
      {
        method: 'DELETE',
        path: 'participants/user%2F2',
        body: null,
        invoke: (client) => client.kickParticipant(ROOM_ID, TARGET_USER_ID),
      },
      {
        method: 'POST',
        path: 'stage/join',
        body: null,
        invoke: (client) => client.claimStageSeat(ROOM_ID),
      },
      {
        method: 'POST',
        path: 'stage/leave',
        body: null,
        invoke: (client) => client.leaveStageSeat(ROOM_ID),
      },
      {
        method: 'POST',
        path: 'stage/raise-hand',
        body: null,
        invoke: (client) => client.raiseHand(ROOM_ID),
      },
      {
        method: 'DELETE',
        path: 'stage/raise-hand',
        body: null,
        invoke: (client) => client.lowerHand(ROOM_ID),
      },
      {
        method: 'DELETE',
        path: 'stage/raise-hand/user%2F2',
        body: null,
        invoke: (client) => client.dismissHandRaise(ROOM_ID, TARGET_USER_ID),
      },
      {
        method: 'POST',
        path: 'stage/promote/user%2F2',
        body: null,
        invoke: (client) => client.promoteSpeaker(ROOM_ID, TARGET_USER_ID),
      },
      {
        method: 'POST',
        path: 'stage/demote/user%2F2',
        body: null,
        invoke: (client) => client.demoteSpeaker(ROOM_ID, TARGET_USER_ID),
      },
      {
        method: 'POST',
        path: 'moderators/user%2F2',
        body: null,
        invoke: (client) => client.grantModerator(ROOM_ID, TARGET_USER_ID),
      },
      {
        method: 'DELETE',
        path: 'moderators/user%2F2',
        body: null,
        invoke: (client) => client.revokeModerator(ROOM_ID, TARGET_USER_ID),
      },
      {
        method: 'POST',
        path: 'stage/mute/user%2F2',
        body: null,
        invoke: (client) => client.muteSpeaker(ROOM_ID, TARGET_USER_ID),
      },
      {
        method: 'DELETE',
        path: 'stage/mute/user%2F2',
        body: null,
        invoke: (client) => client.unmuteSpeaker(ROOM_ID, TARGET_USER_ID),
      },
      {
        method: 'PUT',
        path: 'stage/self-mute',
        body: { muted: true },
        invoke: (client) => client.updateSelfMute(ROOM_ID, true),
      },
      {
        method: 'POST',
        path: 'stage/invite/user%2F2',
        body: null,
        invoke: (client) => client.inviteToStage(ROOM_ID, TARGET_USER_ID),
      },
      {
        method: 'DELETE',
        path: 'stage/invite/user%2F2',
        body: null,
        invoke: (client) => client.cancelStageInvite(ROOM_ID, TARGET_USER_ID),
      },
      {
        method: 'POST',
        path: 'stage/invite/accept',
        body: null,
        invoke: (client) => client.acceptStageInvite(ROOM_ID),
      },
      {
        method: 'POST',
        path: 'stage/invite/decline',
        body: null,
        invoke: (client) => client.declineStageInvite(ROOM_ID),
      },
    ];

    calls.forEach(expectCall);
  });

  it('preserves engagement paths and server-owned action payloads', () => {
    const activity: Parameters<VoiceRoomApi['startActivity']>[1] = {
      type: 'QUIZ_ROUND',
      prompt: 'Which city spans two continents?',
      options: ['Lisbon', 'Istanbul'],
      answerIndex: 1,
      durationSeconds: 15,
      quizChain: {
        categoryLabel: 'Geography',
        items: [{ prompt: 'Name a capital.', options: ['Rabat', 'Rome'], answerIndex: 0 }],
      },
    };
    const statements = { id: 'activity-1', statements: ['One', 'Two', 'Three'], oddIndex: 2 };
    const calls: readonly RoomApiCall[] = [
      {
        method: 'POST',
        path: 'activity',
        body: activity,
        invoke: (client) => client.startActivity(ROOM_ID, activity),
      },
      {
        method: 'POST',
        path: 'activity/word-chain/next',
        body: { id: 'activity-1' },
        invoke: (client) => client.advanceWordChain(ROOM_ID, 'activity-1'),
      },
      {
        method: 'POST',
        path: 'activity/word-chain/stop',
        body: { id: 'activity-1' },
        invoke: (client) => client.stopWordChain(ROOM_ID, 'activity-1'),
      },
      {
        method: 'POST',
        path: 'activity/story-line',
        body: { text: 'The train arrived late.' },
        invoke: (client) => client.submitStoryLine(ROOM_ID, 'The train arrived late.'),
      },
      {
        method: 'POST',
        path: 'activity/word-guess',
        body: { guess: 'espresso' },
        invoke: (client) => client.submitWordGuess(ROOM_ID, 'espresso'),
      },
      {
        method: 'POST',
        path: 'activity/word-guess',
        body: { guess: 'espresso', id: 'word-a' },
        invoke: (client) => client.submitWordGuess(ROOM_ID, 'espresso', 'word-a'),
      },
      {
        method: 'POST',
        path: 'activity/story-line',
        body: { text: 'The train arrived late.', id: 'story-a', expectedTurn: 4 },
        invoke: (client) =>
          client.submitStoryLine(ROOM_ID, 'The train arrived late.', 'story-a', 4),
      },
      {
        method: 'POST',
        path: 'activity/reveal',
        body: { id: 'activity-1' },
        invoke: (client) => client.revealActivity(ROOM_ID, 'activity-1'),
      },
      {
        method: 'POST',
        path: 'activity/word-hint',
        body: { id: 'activity-1' },
        invoke: (client) => client.revealWordHint(ROOM_ID, 'activity-1'),
      },
      {
        method: 'POST',
        path: 'activity/next-turn',
        body: { id: 'activity-1', speakerUserId: TARGET_USER_ID, expectedTurn: 3 },
        invoke: (client) => client.nextActivityTurn(ROOM_ID, 'activity-1', TARGET_USER_ID, 3),
      },
      {
        method: 'POST',
        path: 'activity/statements',
        body: statements,
        invoke: (client) => client.submitStatements(ROOM_ID, statements),
      },
      {
        method: 'POST',
        path: 'activity/guess',
        body: { id: 'activity-1', choice: 1 },
        invoke: (client) => client.guessActivity(ROOM_ID, 'activity-1', 1),
      },
      {
        method: 'DELETE',
        path: 'activity',
        body: null,
        invoke: (client) => client.clearActivity(ROOM_ID),
      },
      {
        method: 'POST',
        path: 'activity/poll',
        body: { question: 'Coffee or tea?', optionA: 'Coffee', optionB: 'Tea' },
        invoke: (client) => client.openPoll(ROOM_ID, 'Coffee or tea?', 'Coffee', 'Tea'),
      },
      {
        method: 'POST',
        path: 'activity/poll/vote',
        body: { id: 'poll-1', choice: 'B' },
        invoke: (client) => client.votePoll(ROOM_ID, 'poll-1', 'B'),
      },
      {
        method: 'DELETE',
        path: 'activity/poll',
        body: { id: 'poll-1' },
        invoke: (client) => client.closePoll(ROOM_ID, 'poll-1'),
      },
    ];

    calls.forEach(expectCall);
  });

  it('preserves stage communication, microphone invite, and network-mode payloads', () => {
    const calls: readonly RoomApiCall[] = [
      {
        method: 'POST',
        path: 'stage/micro-mic',
        body: { enabled: true },
        invoke: (client) => client.toggleMicroMic(ROOM_ID, true),
      },
      {
        method: 'POST',
        path: 'stage/micro-mic/join',
        body: { requestedMode: 'MICRO_MIC', shareIntent: false },
        invoke: (client) => client.joinMicroMic(ROOM_ID),
      },
      {
        method: 'POST',
        path: 'stage/promote/user%2F2',
        body: { mode: 'MICRO_MIC' },
        invoke: (client) => client.promoteMicroMic(ROOM_ID, TARGET_USER_ID),
      },
      {
        method: 'POST',
        path: 'stage/micro-mic/extend/user%2F2',
        body: null,
        invoke: (client) => client.extendMicroMic(ROOM_ID, TARGET_USER_ID),
      },
      {
        method: 'POST',
        path: 'stage/invite/user%2F2',
        body: { note: 'Want to add your thought?' },
        invoke: (client) =>
          client.inviteToMic(ROOM_ID, TARGET_USER_ID, 'Want to add your thought?'),
      },
      {
        method: 'POST',
        path: 'stage/invite/respond',
        body: { id: 'invite-1', accept: false },
        invoke: (client) => client.respondToMicInvite(ROOM_ID, 'invite-1', false),
      },
      {
        method: 'POST',
        path: 'stage/network-mode',
        body: {
          mode: 'LOW_BANDWIDTH',
          secondaryTrackSidsToDrop: ['TR_2'],
          primaryTrackSidsToKeep: ['TR_1'],
        },
        invoke: (client) => client.updateNetworkMode(ROOM_ID, 'LOW_BANDWIDTH', ['TR_2'], ['TR_1']),
      },
    ];

    calls.forEach(expectCall);
  });

  it('preserves chat, topic, pin, reaction, and host-transfer contracts', () => {
    const comment: Parameters<VoiceRoomApi['postComment']>[1] = {
      type: 'TEXT',
      content: 'Hello room',
    };
    const calls: readonly RoomApiCall[] = [
      {
        method: 'POST',
        path: 'comments',
        body: comment,
        invoke: (client) => client.postComment(ROOM_ID, comment),
      },
      {
        method: 'DELETE',
        path: 'comments/comment%2F3',
        body: null,
        invoke: (client) => client.deleteComment(ROOM_ID, COMMENT_ID),
      },
      {
        method: 'PUT',
        path: 'comments/comment%2F3/reaction',
        body: { reaction: 'CLAP' },
        invoke: (client) => client.reactToComment(ROOM_ID, COMMENT_ID, 'CLAP'),
      },
      {
        method: 'DELETE',
        path: 'comments/comment%2F3/reaction',
        body: null,
        invoke: (client) => client.removeCommentReaction(ROOM_ID, COMMENT_ID),
      },
      {
        method: 'POST',
        path: 'comments/mute/user%2F2',
        body: null,
        invoke: (client) => client.muteChatUser(ROOM_ID, TARGET_USER_ID),
      },
      {
        method: 'DELETE',
        path: 'comments/mute/user%2F2',
        body: null,
        invoke: (client) => client.unmuteChatUser(ROOM_ID, TARGET_USER_ID),
      },
      {
        method: 'PUT',
        path: 'comments/topic',
        body: { text: 'Language and memory' },
        invoke: (client) => client.pinTopic(ROOM_ID, 'Language and memory'),
      },
      {
        method: 'DELETE',
        path: 'comments/topic',
        body: null,
        invoke: (client) => client.clearTopic(ROOM_ID),
      },
      {
        method: 'PUT',
        path: 'comments/comment%2F3/pin',
        body: {},
        invoke: (client) => client.pinComment(ROOM_ID, COMMENT_ID),
      },
      {
        method: 'DELETE',
        path: 'comments/comment%2F3/pin',
        body: null,
        invoke: (client) => client.unpinComment(ROOM_ID, COMMENT_ID),
      },
      {
        method: 'POST',
        path: 'transfer-host',
        body: { toUserId: TARGET_USER_ID },
        invoke: (client) => client.transferHost(ROOM_ID, TARGET_USER_ID),
      },
      {
        method: 'POST',
        path: 'reactions',
        body: { reaction: 'CLAP' },
        invoke: (client) => client.sendReaction(ROOM_ID, 'CLAP'),
      },
    ];

    calls.forEach(expectCall);
  });
});
