import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNoopAuthForTests } from '../../../core/auth/auth.providers';
import { IdentityStore } from '../../../core/auth/identity';
import type { RoomMentionCandidate } from '../models/live-room.model';
import { RoomChatStore } from '../store/room-chat-store';
import { RoomStageStore } from '../store/room-stage-store';
import { RoomMentionHelper } from './room-mention-helper';

function makeCandidate(
  overrides: Partial<RoomMentionCandidate> & { userId: string },
): RoomMentionCandidate {
  const displayName = overrides.displayName ?? 'User';
  const username = overrides.username ?? 'user';
  return {
    displayName,
    username,
    handle: overrides.handle ?? username,
    avatarUrl: null,
    avatarText: displayName[0]?.toUpperCase() ?? 'U',
    avatarClass: 'grad',
    roleLabel: 'Participant',
    ...overrides,
  };
}

describe('RoomMentionHelper', () => {
  describe('isolated composer autocomplete and participant roster', () => {
    let helper: RoomMentionHelper;

    beforeEach(() => {
      TestBed.configureTestingModule({
        providers: [provideZonelessChangeDetection(), RoomMentionHelper],
      });
      helper = TestBed.inject(RoomMentionHelper);
    });

    it('tracks participants, supports upsert/remove, and excludes currentUserId from mentionCandidates', () => {
      const self = makeCandidate({
        userId: 'u-me',
        displayName: 'Me',
        username: 'me_user',
        roleLabel: 'Host',
      });
      const sofia = makeCandidate({
        userId: 'u-sofia',
        displayName: 'Sofia Ruiz',
        username: 'sofia_r',
        roleLabel: 'Speaker',
      });
      const mateo = makeCandidate({
        userId: 'u-mateo',
        displayName: 'Mateo Diaz',
        username: 'mateo_d',
        roleLabel: 'Listener',
      });

      helper.setParticipants([self, sofia], 'u-me');
      expect(helper.participants().map((p) => p.userId)).toEqual(['u-me', 'u-sofia']);
      expect(helper.mentionCandidates().map((p) => p.userId)).toEqual(['u-sofia']);

      helper.upsertParticipant(mateo);
      expect(helper.mentionCandidates().map((p) => p.userId)).toEqual(['u-sofia', 'u-mateo']);
      expect(helper.findParticipant('u-mateo')?.handle).toBe('mateo_d');

      helper.removeParticipant('u-sofia');
      expect(helper.mentionCandidates().map((p) => p.userId)).toEqual(['u-mateo']);
    });

    it('tracks discrete room snapshots from speakers, listeners, userDirectory, and recent authors', () => {
      helper.syncFromRoomState({
        currentUserId: 'u-host',
        speakers: [
          {
            id: 'u-host',
            name: 'Host',
            initial: 'H',
            chipClass: 'grad',
            role: 'host',
            muted: false,
            speaking: false,
          },
          {
            id: 'u-speaker',
            name: 'Carlos',
            initial: 'C',
            chipClass: 'grad',
            role: 'speaker',
            muted: false,
            speaking: false,
          },
        ],
        listeners: [
          {
            id: 'u-ana',
            name: 'Ana Gomez',
            initial: 'A',
            chipClass: 'grad',
            stageRequest: { kind: 'none' },
          },
        ],
        recentAuthorIds: ['u-past'],
      });

      expect(helper.participants().map((p) => p.userId)).toEqual([
        'u-host',
        'u-speaker',
        'u-ana',
        'u-past',
      ]);
      // Mention picker lists active room participants only (excluding self and departed recent authors)
      expect(helper.mentionCandidates().map((p) => p.userId)).toEqual(['u-speaker', 'u-ana']);
      expect(helper.findParticipant('u-speaker')?.roleLabel).toBe('Speaker');
      expect(helper.findParticipant('u-ana')?.handle).toBe('Ana_Gomez');
    });

    it('detects @ triggers, filters/highlights candidates, handles dismiss/re-open, and inserts structured mention tokens', () => {
      const sofia = makeCandidate({
        userId: 'u-sofia',
        displayName: 'Sofia Ruiz',
        username: 'sofia_r',
        roleLabel: 'Speaker',
      });
      const alice = makeCandidate({
        userId: 'u-alice',
        displayName: 'Alice Martin',
        username: 'alice_m',
        roleLabel: 'Listener',
      });
      helper.setParticipants([sofia, alice], 'u-me');

      // Non-trigger email pattern should not open autocomplete
      helper.onInputChange('contact@example.com', 19);
      expect(helper.isMenuOpen()).toBe(false);

      // Typing "@" opens full candidate list (prioritizing order)
      helper.onInputChange('Hello @', 7);
      expect(helper.isMenuOpen()).toBe(true);
      expect(helper.filteredCandidates().map((c) => c.userId)).toEqual(['u-sofia', 'u-alice']);

      // Keyboard highlight wrap-around
      helper.moveHighlight(1);
      expect(helper.highlightedCandidate()?.userId).toBe('u-alice');
      helper.moveHighlight(1);
      expect(helper.highlightedCandidate()?.userId).toBe('u-sofia');

      // Narrow query to Sofia, dismiss via Escape, then verify dismissal stays for that trigger
      helper.onInputChange('Hello @sof', 10);
      expect(helper.filteredCandidates().map((c) => c.userId)).toEqual(['u-sofia']);
      helper.dismiss();
      expect(helper.isMenuOpen()).toBe(false);

      // Multi-word query across spaces stays open until selected
      helper.onInputChange('Hello @sof and @Alice M', 23);
      expect(helper.isMenuOpen()).toBe(true);
      expect(helper.highlightedCandidate()?.userId).toBe('u-alice');

      const selection = helper.selectHighlighted('Hello @sof and @Alice M');
      expect(selection).toEqual({
        nextText: 'Hello @sof and @Alice Martin ',
        nextCaret: 29,
        nextMentions: [
          {
            userId: 'u-alice',
            offset: 15,
            length: 13,
            displayText: '@Alice Martin',
          },
        ],
      });
      expect(helper.isMenuOpen()).toBe(false);

      // Typing regular words after the settled mention does NOT re-open autocomplete
      helper.onInputChange('Hello @sof and @Alice Martin welcome!', 37);
      expect(helper.isMenuOpen()).toBe(false);

      // Editing text before the mention shifts offset cleanly
      helper.onInputChange('Hey! Hello @sof and @Alice Martin ', 5);
      expect(helper.mentions()).toEqual([
        {
          userId: 'u-alice',
          offset: 20,
          length: 13,
          displayText: '@Alice Martin',
        },
      ]);

      // Finalizing tokens outputs backend DTOs with userId + offset + length + metadata
      expect(helper.generateMentionTokens('Hey! Hello @sof and @Alice Martin')).toEqual([
        {
          userId: 'u-alice',
          offset: 20,
          length: 13,
          username: 'alice_m',
          displayName: 'Alice Martin',
        },
      ]);
    });

    it('auto-prepends @Display Name on reply-to-reply without duplicating and resolves manual @username tokens', () => {
      const mateo = makeCandidate({
        userId: 'u-mateo',
        displayName: 'Mateo Diaz',
        username: 'mateo_d',
      });
      const sofia = makeCandidate({
        userId: 'u-sofia',
        displayName: 'Sofia Ruiz',
        username: 'sofia_r',
      });
      helper.setParticipants([mateo, sofia], 'u-me');

      const first = helper.prependReplyMention('Great point', mateo);
      expect(first.nextText).toBe('@Mateo Diaz Great point');

      const second = helper.prependReplyMention(first.nextText, mateo);
      expect(second.nextText).toBe('@Mateo Diaz Great point');
      expect(second.nextMentions.length).toBe(1);

      const finalized = helper.generateMentionTokens('@Mateo Diaz Great point, ask @sofia_r');
      expect(finalized).toEqual([
        {
          userId: 'u-mateo',
          offset: 0,
          length: 11,
          username: 'mateo_d',
          displayName: 'Mateo Diaz',
        },
        {
          userId: 'u-sofia',
          offset: 29,
          length: 8,
          username: 'sofia_r',
          displayName: 'Sofia Ruiz',
        },
      ]);

      const segments = helper.buildSegments('@Mateo Diaz Great point', [
        { userId: 'u-mateo', offset: 0, length: 11, displayText: '@Mateo Diaz' },
      ]);
      expect(segments[0]).toEqual({
        kind: 'mention',
        text: '@Mateo Diaz',
        mention: { userId: 'u-mateo', offset: 0, length: 11, displayText: '@Mateo Diaz' },
      });

      helper.resetComposer();
      expect(helper.mentions()).toEqual([]);
      expect(helper.draftText()).toBe('');
    });

    it('respects setEnabled(false) when muted or correcting', () => {
      const sofia = makeCandidate({
        userId: 'u-sofia',
        displayName: 'Sofia Ruiz',
        username: 'sofia_r',
      });
      helper.setParticipants([sofia], 'u-me');
      helper.onInputChange('Hi @sof', 7);
      expect(helper.isMenuOpen()).toBe(true);

      helper.setEnabled(false);
      expect(helper.isMenuOpen()).toBe(false);

      helper.setEnabled(true);
      expect(helper.isMenuOpen()).toBe(true);
    });
  });

  describe('live RoomChatStore + RoomStageStore participant tracking', () => {
    it('tracks speakers, listeners, userDirectory handles, and recent comment authors reactively', () => {
      TestBed.configureTestingModule({
        providers: [
          provideZonelessChangeDetection(),
          provideRouter([]),
          provideHttpClient(),
          provideHttpClientTesting(),
          provideNoopAuthForTests(),
        ],
      });

      const identity = TestBed.inject(IdentityStore);
      const stageStore = TestBed.inject(RoomStageStore);
      TestBed.inject(RoomChatStore);
      const helper = TestBed.inject(RoomMentionHelper);

      identity.setProfile({
        id: 'u-host',
        username: 'host_user',
        displayName: 'Host User',
        bio: null,
        avatarUrl: null,
        countryCode: null,
        nativeLanguage: 'en',
        nativeLanguages: ['en'],
        learningLanguages: [],
        createdAt: '2026-01-01T00:00:00Z',
      });

      const snapshot = {
        speakers: [{ userId: 'u-host', displayName: 'Host User', isReconnecting: false }],
        audienceCount: 1,
        audience: {
          audiencePreview: [{ userId: 'u-ana', displayName: 'Ana Gomez', isReconnecting: false }],
          nextCursor: null,
          hasMoreAudience: false,
        },
        handRaiseQueue: [],
        chat: { comments: [], topic: null, muted: false, mutedUsers: [], reactions: [] },
      };

      stageStore.applySessionStart({
        room: {
          id: 'room-1',
          hostId: 'u-host',
          title: 'Practice',
          topic: '',
          targetLanguage: 'es',
          nativeLanguage: 'en',
          maxStageSeats: 6,
          speakers: ['u-host'],
          participantCount: 2,
          handRaiseCount: 0,
        },
        mediaUrl: 'wss://example.invalid',
        mediaToken: 'tok',
        role: 'HOST',
        canPublishAudio: true,
        snapshot,
      });
      stageStore.applyJoinSnapshot(snapshot);
      helper.addRecentAuthor('u-past');

      expect(helper.participants().map((p) => p.userId)).toEqual(['u-host', 'u-ana', 'u-past']);
      expect(helper.mentionCandidates().map((p) => p.userId)).toEqual(['u-ana']);
      expect(helper.findParticipant('u-ana')?.roleLabel).toBe('Listener');
      expect(helper.findParticipant('u-ana')?.handle).toBe('Ana_Gomez');
    });
  });
});
