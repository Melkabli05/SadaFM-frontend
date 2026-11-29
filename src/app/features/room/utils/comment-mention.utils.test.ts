import type { RoomMentionCandidate } from '../models/live-room.model';
import {
  applyMentionCandidate,
  buildCommentSegments,
  commentMentionsUser,
  filterMentionCandidates,
  finalizeCommentMentions,
  findMentionTrigger,
  prependMentionToDraft,
  reconcileDraftMentions,
} from './comment-mention.utils';

describe('comment-mention.utils', () => {
  const candidates: RoomMentionCandidate[] = [
    {
      userId: 'u-alice',
      displayName: 'Alice Martin',
      username: 'alice_m',
      handle: 'alice_m',
      avatarUrl: null,
      avatarText: 'A',
      avatarClass: 'grad',
      roleLabel: 'Host',
    },
    {
      userId: 'u-bob',
      displayName: 'Bob Lee',
      username: 'bob',
      handle: 'bob',
      avatarUrl: null,
      avatarText: 'B',
      avatarClass: 'grad',
      roleLabel: 'Speaker',
    },
  ];

  it('detects active @mention trigger before caret and filters candidates', () => {
    expect(findMentionTrigger('Hello @al', 9)).toEqual({ start: 6, end: 9, query: 'al' });
    expect(findMentionTrigger('email@domain.com', 16)).toBeNull();

    const filtered = filterMentionCandidates(candidates, 'al');
    expect(filtered.map((c) => c.userId)).toEqual(['u-alice']);
  });

  it('inserts structured mention metadata, reconciles edits, and finalizes offsets', () => {
    const trigger = findMentionTrigger('Hey @al', 7)!;
    const applied = applyMentionCandidate('Hey @al', trigger, candidates[0]!, []);
    expect(applied.nextText).toBe('Hey @alice_m ');
    expect(applied.nextMentions).toEqual([
      { userId: 'u-alice', offset: 4, length: 8, displayText: '@alice_m' },
    ]);

    const shifted = reconcileDraftMentions('Hi! Hey @alice_m welcome', applied.nextMentions);
    expect(shifted).toEqual([
      { userId: 'u-alice', offset: 8, length: 8, displayText: '@alice_m' },
    ]);

    const finalized = finalizeCommentMentions('Hi! Hey @alice_m welcome', shifted, candidates);
    expect(finalized).toEqual([
      {
        userId: 'u-alice',
        offset: 8,
        length: 8,
        username: 'alice_m',
        displayName: 'Alice Martin',
      },
    ]);
  });

  it('prepends @handle when replying to a reply without duplicating', () => {
    const first = prependMentionToDraft('sounds good', [], candidates[1]!);
    expect(first.nextText).toBe('@bob sounds good');
    expect(first.nextMentions).toEqual([
      { userId: 'u-bob', offset: 0, length: 4, displayText: '@bob' },
    ]);

    const second = prependMentionToDraft('@bob sounds good', first.nextMentions, candidates[1]!);
    expect(second.nextText).toBe('@bob sounds good');
    expect(second.nextMentions.length).toBe(1);
  });

  it('builds clickable comment segments from structured mentions even if display name changes', () => {
    const segments = buildCommentSegments(
      'Ask @old_handle for tips!',
      [{ userId: 'u-alice', offset: 4, length: 11, displayText: '@old_handle' }],
      candidates,
    );
    expect(segments).toEqual([
      { kind: 'text', text: 'Ask ' },
      {
        kind: 'mention',
        text: '@old_handle',
        mention: { userId: 'u-alice', offset: 4, length: 11, displayText: '@old_handle' },
      },
      { kind: 'text', text: ' for tips!' },
    ]);
    expect(commentMentionsUser('Ask @old_handle', [{ userId: 'u-alice' }], 'u-alice', [])).toBe(
      true,
    );
  });

  it('preserves HTML/XSS payloads as plain text and parses RTL mixed scripts and 30-char handles', () => {
    const longHandle = 'very_long_username_30_chars_01';
    const extended: RoomMentionCandidate[] = [
      ...candidates,
      {
        userId: 'u-long',
        displayName: 'Long Handle',
        username: longHandle,
        handle: longHandle,
        avatarUrl: null,
        avatarText: 'L',
        avatarClass: 'grad',
        roleLabel: 'Listener',
      },
    ];

    const xssSegments = buildCommentSegments(
      '<script>alert(1)</script> hi @alice_m <img src=x onerror=alert(1)>',
      undefined,
      extended,
    );
    expect(xssSegments).toEqual([
      { kind: 'text', text: '<script>alert(1)</script> hi ' },
      {
        kind: 'mention',
        text: '@alice_m',
        mention: { userId: 'u-alice', offset: 29, length: 8, displayText: '@alice_m' },
      },
      { kind: 'text', text: ' <img src=x onerror=alert(1)>' },
    ]);

    const rtlSegments = buildCommentSegments(
      `مرحبا @${longHandle}، أهلاً بك`,
      undefined,
      extended,
    );
    expect(rtlSegments).toEqual([
      { kind: 'text', text: 'مرحبا ' },
      {
        kind: 'mention',
        text: `@${longHandle}`,
        mention: {
          userId: 'u-long',
          offset: 6,
          length: longHandle.length + 1,
          displayText: `@${longHandle}`,
        },
      },
      { kind: 'text', text: '، أهلاً بك' },
    ]);
  });
});
