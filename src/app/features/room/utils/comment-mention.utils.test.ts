import type { RoomMentionCandidate } from '../models/live-room.model';
import {
  applyMentionCandidate,
  applyResolvedMentionNames,
  buildCommentSegments,
  commentMentionsUser,
  decodeWireCommentMentions,
  encodeWireCommentMentions,
  extractWireMentionUserIds,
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
    {
      userId: 'u-mohammed',
      displayName: 'Mohammed El-Kabli',
      username: 'mohammed_k',
      handle: 'mohammed_k',
      avatarUrl: null,
      avatarText: 'M',
      avatarClass: 'grad',
      roleLabel: 'Speaker',
    },
  ];

  it('detects active @mention triggers across spaces for multi-word display names and ignores settled mentions', () => {
    expect(findMentionTrigger('Hello @al', 9)).toEqual({ start: 6, end: 9, query: 'al' });
    expect(findMentionTrigger('Hello @Mohammed El', 18)).toEqual({
      start: 6,
      end: 18,
      query: 'Mohammed El',
    });
    expect(findMentionTrigger('Hello @Mohammed ', 16)).toEqual({
      start: 6,
      end: 16,
      query: 'Mohammed ',
    });
    // Reject email, immediate space after @, double space, and already-settled mentions
    expect(findMentionTrigger('email@domain.com', 16)).toBeNull();
    expect(findMentionTrigger('Hello @ ', 8)).toBeNull();
    expect(findMentionTrigger('Hello @Mohammed  test', 21)).toBeNull();
    expect(
      findMentionTrigger('Hello @Mohammed El-Kabli thanks', 31, [
        { userId: 'u-mohammed', offset: 6, length: 18, displayText: '@Mohammed El-Kabli' },
      ]),
    ).toBeNull();

    // Multi-word candidate filtering keeps matching after first space, closes when no match
    expect(filterMentionCandidates(candidates, 'Mohammed ').map((c) => c.userId)).toEqual([
      'u-mohammed',
    ]);
    expect(filterMentionCandidates(candidates, 'Mohammed El-K').map((c) => c.userId)).toEqual([
      'u-mohammed',
    ]);
    expect(filterMentionCandidates(candidates, 'Bob ').map((c) => c.userId)).toEqual(['u-bob']);
    expect(filterMentionCandidates(candidates, 'Bob Lee ')).toEqual([]);
  });

  it('inserts @Display Name bound to userId, reconciles edits, and finalizes offsets', () => {
    const trigger = findMentionTrigger('Hey @Moh', 8)!;
    const applied = applyMentionCandidate('Hey @Moh', trigger, candidates[2]!, []);
    expect(applied.nextText).toBe('Hey @Mohammed El-Kabli ');
    expect(applied.nextMentions).toEqual([
      { userId: 'u-mohammed', offset: 4, length: 18, displayText: '@Mohammed El-Kabli' },
    ]);
    // Settled mention does not re-open autocomplete at the new caret
    expect(findMentionTrigger(applied.nextText, applied.nextCaret, applied.nextMentions)).toBeNull();

    const shifted = reconcileDraftMentions(
      'Hi! Hey @Mohammed El-Kabli welcome',
      applied.nextMentions,
    );
    expect(shifted).toEqual([
      { userId: 'u-mohammed', offset: 8, length: 18, displayText: '@Mohammed El-Kabli' },
    ]);

    const finalized = finalizeCommentMentions(
      'Hi! Hey @Mohammed El-Kabli welcome',
      shifted,
      candidates,
    );
    expect(finalized).toEqual([
      {
        userId: 'u-mohammed',
        offset: 8,
        length: 18,
        username: 'mohammed_k',
        displayName: 'Mohammed El-Kabli',
      },
    ]);
  });

  it('prepends @Display Name when replying to a reply without duplicating', () => {
    const first = prependMentionToDraft('sounds good', [], candidates[1]!);
    expect(first.nextText).toBe('@Bob Lee sounds good');
    expect(first.nextMentions).toEqual([
      { userId: 'u-bob', offset: 0, length: 8, displayText: '@Bob Lee' },
    ]);

    const second = prependMentionToDraft('@Bob Lee sounds good', first.nextMentions, candidates[1]!);
    expect(second.nextText).toBe('@Bob Lee sounds good');
    expect(second.nextMentions.length).toBe(1);
  });

  it('encodes and decodes ID-backed wire mentions for duplicate display names, renames, departures, and 500-char caps', () => {
    const encoded = encodeWireCommentMentions('Hey @Sara and @Sara!', [
      { userId: 'u-sara-1', offset: 4, length: 5, displayName: 'Sara' },
      { userId: 'u-sara-2', offset: 14, length: 5, displayName: 'Sara' },
    ]);
    expect(encoded).toBe('Hey <@u-sara-1|Sara> and <@u-sara-2|Sara>!');
    expect(extractWireMentionUserIds(encoded)).toEqual(['u-sara-1', 'u-sara-2']);

    // u-sara-1 renamed to "Sara Benali", u-sara-2 departed (not in directory -> uses snapshot)
    const decoded = decodeWireCommentMentions(encoded, (uid) =>
      uid === 'u-sara-1' ? 'Sara Benali' : null,
    );
    expect(decoded.text).toBe('Hey @Sara Benali and @Sara!');
    expect(decoded.mentions).toEqual([
      { userId: 'u-sara-1', offset: 4, length: 12, displayText: '@Sara Benali' },
      { userId: 'u-sara-2', offset: 21, length: 5, displayText: '@Sara' },
    ]);

    // Compact <@userId> without snapshot falls back to "Former user" when account is gone
    const former = decodeWireCommentMentions('Thanks <@u-deleted>!', () => null);
    expect(former.text).toBe('Thanks @Former user!');
    expect(former.mentions).toEqual([
      { userId: 'u-deleted', offset: 7, length: 12, displayText: '@Former user' },
    ]);

    // Stays within maxLength by compacting to <@userId>
    const filler = 'x'.repeat(480);
    const nearLimit = `${filler} @Sara`;
    const compactEncoded = encodeWireCommentMentions(
      nearLimit,
      [{ userId: 'u-sara-1', offset: 481, length: 5, displayName: 'Sara With Very Long Display Name' }],
      500,
    );
    expect(compactEncoded.length).toBeLessThanOrEqual(500);
    expect(compactEncoded).toContain('<@u-sara-1>');
  });

  it('resolves live display names and shifts offsets cleanly for native structured mentions', () => {
    const resolved = applyResolvedMentionNames(
      'Hey @Sara and @Departed!',
      [
        { userId: 'u-sara-1', offset: 4, length: 5, displayName: 'Sara' },
        { userId: 'u-departed', offset: 14, length: 9, displayName: 'Departed' },
      ],
      (uid) => (uid === 'u-sara-1' ? 'Sara Benali' : null),
    );

    expect(resolved.text).toBe('Hey @Sara Benali and @Departed!');
    expect(resolved.mentions).toEqual([
      { userId: 'u-sara-1', offset: 4, length: 12, displayText: '@Sara Benali' },
      { userId: 'u-departed', offset: 21, length: 9, displayText: '@Departed' },
    ]);
  });

  it('never confuses duplicate display names in commentMentionsUser or untagged plain-text scanning', () => {
    const duplicateSaras: RoomMentionCandidate[] = [
      {
        userId: 'u-sara-1',
        displayName: 'Sara',
        username: 'sara_k',
        handle: 'sara_k',
        avatarUrl: null,
        avatarText: 'S',
        avatarClass: 'grad',
        roleLabel: 'Speaker',
      },
      {
        userId: 'u-sara-2',
        displayName: 'Sara',
        username: 'sara_m',
        handle: 'sara_m',
        avatarUrl: null,
        avatarText: 'S',
        avatarClass: 'grad',
        roleLabel: 'Listener',
      },
    ];

    // Wire-tagged u-sara-1 must match ONLY u-sara-1, never u-sara-2
    expect(commentMentionsUser('Hi <@u-sara-1|Sara>', undefined, 'u-sara-1', ['Sara'])).toBe(true);
    expect(commentMentionsUser('Hi <@u-sara-1|Sara>', undefined, 'u-sara-2', ['Sara'])).toBe(false);
    expect(commentMentionsUser('Hi @Sara', [{ userId: 'u-sara-1' }], 'u-sara-2', ['Sara'])).toBe(
      false,
    );

    // Plain-text "@Sara" without ID metadata must not guess between the two Saras
    expect(buildCommentSegments('Hi @Sara!', undefined, duplicateSaras)).toEqual([
      { kind: 'text', text: 'Hi @Sara!' },
    ]);
  });

  it('renders live display name for structured mentions and falls back to stored snapshot for departed users', () => {
    const liveSegments = buildCommentSegments(
      'Ask @old_handle for tips!',
      [{ userId: 'u-alice', offset: 4, length: 11, displayText: '@old_handle' }],
      candidates,
    );
    expect(liveSegments).toEqual([
      { kind: 'text', text: 'Ask ' },
      {
        kind: 'mention',
        text: '@Alice Martin',
        mention: { userId: 'u-alice', offset: 4, length: 11, displayText: '@Alice Martin' },
      },
      { kind: 'text', text: ' for tips!' },
    ]);

    const departedSegments = buildCommentSegments(
      'Ask @Old Snapshot for tips!',
      [{ userId: 'u-departed', offset: 4, length: 13, displayText: '@Old Snapshot' }],
      candidates,
    );
    expect(departedSegments).toEqual([
      { kind: 'text', text: 'Ask ' },
      {
        kind: 'mention',
        text: '@Old Snapshot',
        mention: { userId: 'u-departed', offset: 4, length: 13, displayText: '@Old Snapshot' },
      },
      { kind: 'text', text: ' for tips!' },
    ]);

    expect(commentMentionsUser('Ask @old_handle', [{ userId: 'u-alice' }], 'u-alice', [])).toBe(
      true,
    );
  });

  it('preserves HTML/XSS payloads as plain text and parses RTL mixed scripts and 30-char usernames', () => {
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
        text: '@Alice Martin',
        mention: { userId: 'u-alice', offset: 29, length: 8, displayText: '@Alice Martin' },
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
        text: '@Long Handle',
        mention: {
          userId: 'u-long',
          offset: 6,
          length: longHandle.length + 1,
          displayText: '@Long Handle',
        },
      },
      { kind: 'text', text: '، أهلاً بك' },
    ]);
  });
});
