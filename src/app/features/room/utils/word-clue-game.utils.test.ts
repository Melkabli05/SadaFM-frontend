import assert from 'node:assert/strict';
import test from 'node:test';
import type { DiscussionMessage } from '../models/live-room.model';
import {
  applyRoundSolversToLeaderboard,
  buildWordHintPattern,
  buildWordTileGroups,
  evaluateRoomWordGuesses,
  evaluateWordGuess,
  extractCandidateGuess,
  extractLatestWordHint,
  extractWordSolveAnnouncements,
  formatWordGuessMessage,
  formatWordHintMessage,
  formatWordSolveAnnouncement,
  getRoomSystemMessageKind,
  isRoomSystemMessageText,
  pickNextWordHintIndex,
  scoreForWordSolve,
  sortWordLeaderboard,
  type WordLeaderboardEntry,
} from './word-clue-game.utils';

function makeMsg(
  id: string,
  author: string,
  text: string,
  extra: Partial<DiscussionMessage> = {},
): DiscussionMessage {
  return {
    id,
    author,
    avatarText: author[0] ?? 'U',
    avatarClass: 'c1',
    timeLabel: 'now',
    text,
    reactions: [],
    ...extra,
  };
}

test('evaluateWordGuess normalizes accents/punctuation and distinguishes exact, close, and miss', () => {
  assert.equal(evaluateWordGuess('  Café! ', 'cafe'), 'exact');
  assert.equal(evaluateWordGuess(extractCandidateGuess('Guess: espresso')!, 'espresso'), 'exact');
  assert.equal(evaluateWordGuess('espreso', 'espresso'), 'close');
  assert.equal(evaluateWordGuess('cappuccino', 'espresso'), 'miss');
  assert.equal(formatWordGuessMessage('  espresso  '), 'Guess: espresso');
});

test('progressive word hint pattern, letter picker, and multi-word tiles keep unrevealed chars hidden', () => {
  const revealed = new Set<number>();
  const firstIdx = pickNextWordHintIndex('ice cream', revealed);
  assert.equal(firstIdx, 0);
  revealed.add(firstIdx!);

  const pattern = buildWordHintPattern('ice cream', revealed, false);
  assert.equal(pattern, 'i _ _  /  _ _ _ _ _');

  const tiles = buildWordTileGroups({ hintPattern: pattern });
  assert.equal(tiles.length, 2);
  assert.equal(tiles[0]?.tiles.length, 3);
  assert.equal(tiles[0]?.tiles[0]?.revealed, true);
  assert.equal(tiles[0]?.tiles[0]?.display, 'i');
  assert.equal(tiles[0]?.tiles[1]?.revealed, false);
  assert.equal(tiles[1]?.tiles.length, 5);

  const revealedTiles = buildWordTileGroups({ answerText: 'ice cream', revealAll: true });
  assert.equal(revealedTiles[1]?.tiles.every((t) => t.revealed), true);
});

test('extractLatestWordHint and evaluateRoomWordGuesses ignore pre-round messages and rank speed solvers', () => {
  const startedAt = 100_000;
  const messages: readonly DiscussionMessage[] = [
    makeMsg('old-1', 'Maya', 'espresso', { authorId: 'u-1', createdAtMs: 80_000 }),
    makeMsg('hint-1', 'Host', formatWordHintMessage('e _ _ _ _ _ _ o', 8), {
      authorId: 'host-1',
      createdAtMs: 102_000,
    }),
    makeMsg('guess-close', 'Sam', 'espreso', { authorId: 'u-2', createdAtMs: 103_000 }),
    makeMsg('guess-maya', 'Maya', 'Guess: espresso', { authorId: 'u-1', createdAtMs: 104_500 }),
    makeMsg('guess-sam', 'Sam', 'Espresso!', { authorId: 'u-2', createdAtMs: 107_000 }),
  ];

  const hint = extractLatestWordHint(messages, startedAt);
  assert.equal(hint?.pattern, 'e _ _ _ _ _ _ o');
  assert.equal(hint?.letterCount, 8);
  assert.equal(hint?.revealedCount, 2);

  const evalResult = evaluateRoomWordGuesses({
    messages,
    answerText: 'espresso',
    startedAtMs: startedAt,
    currentUserId: 'u-2',
    hintsUsed: 1,
    authorIdToExclude: 'host-1',
  });

  assert.equal(evalResult.solvers.length, 2);
  assert.equal(evalResult.solvers[0]?.name, 'Maya');
  assert.equal(evalResult.solvers[0]?.rank, 1);
  assert.equal(evalResult.solvers[0]?.points, scoreForWordSolve(0, 1));
  assert.equal(evalResult.solvers[0]?.elapsedSec, 4.5);
  assert.equal(evalResult.solvers[1]?.name, 'Sam');
  assert.equal(evalResult.solvers[1]?.isYou, true);
  assert.equal(evalResult.hasCloseGuess, true);

  const announcement = formatWordSolveAnnouncement({
    authorName: 'Maya',
    rank: 1,
    points: 90,
    elapsedSec: 4.5,
  });
  assert.equal(announcement, 'Maya solved the word! (#1 · +90 pts · 4.5s)');
  assert.equal(/\p{Extended_Pictographic}/u.test(announcement), false);

  const parsed = extractWordSolveAnnouncements(
    [
      makeMsg('ann-1', 'System', announcement, { createdAtMs: 105_000 }),
      makeMsg('ann-legacy', 'Host', '🎯 Sam solved the word! (#2 · +75 pts · 7.0s)', {
        createdAtMs: 108_000,
      }),
    ],
    {
      minTimestampMs: startedAt,
      resolveParticipant: (name) => (name === 'Maya' ? { userId: 'u-1', isYou: false } : null),
    },
  );
  assert.equal(parsed[0]?.name, 'Maya');
  assert.equal(parsed[0]?.points, 90);
  assert.equal(parsed[1]?.name, 'Sam');
  assert.equal(parsed[1]?.points, 75);
});

test('system message detection flags hints, solve announcements, and truth notes, and strips legacy emojis', async () => {
  const { normalizeRoomSystemMessageText } = await import('./word-clue-game.utils');
  assert.equal(getRoomSystemMessageKind('Word hint: i _ _ _ _ _ _ _ _ _ (10 letters)'), 'hint');
  assert.equal(
    getRoomSystemMessageKind('Jilali solved the word! (#1 · +90 pts · 14.3s)'),
    'result',
  );
  assert.equal(
    normalizeRoomSystemMessageText('🎯 Sam solved the word! (#2 · +75 pts · 7.0s)'),
    'Sam solved the word! (#2 · +75 pts · 7.0s)',
  );
  assert.equal(
    getRoomSystemMessageKind('Why #2 was odd: I actually dislike sushi.'),
    'explanation',
  );
  assert.equal(
    getRoomSystemMessageKind('Quiz result: Tokyo — 4 of 5 answered right (80%)'),
    'result',
  );
  assert.equal(
    getRoomSystemMessageKind('Two truths result: Lie was #2 (I climbed Everest) — fooled 3 of 4'),
    'result',
  );
  assert.equal(
    getRoomSystemMessageKind('Story round: 5 lines added by 3 speakers · Lead: Maya'),
    'result',
  );
  assert.equal(
    getRoomSystemMessageKind('Hot seat: Maya finished their turn (4 props)'),
    'result',
  );
  assert.equal(isRoomSystemMessageText('Guess: imagination'), false);
  assert.equal(isRoomSystemMessageText('Story: Then the train stopped.'), false);
  assert.equal(isRoomSystemMessageText('Hello everyone!'), false);
  assert.equal(normalizeRoomSystemMessageText('Hello 👋'), 'Hello 👋');
});

test('applyRoundSolversToLeaderboard tracks cumulative points and active streaks across rounds', () => {
  let board: ReadonlyMap<string, WordLeaderboardEntry> = new Map();
  board = applyRoundSolversToLeaderboard(board, [
    { userId: 'u-1', name: 'Maya', rank: 1, points: 100, elapsedSec: 3.2, isYou: false },
    { userId: 'u-2', name: 'Sam', rank: 2, points: 75, elapsedSec: 5.0, isYou: true },
  ]);
  board = applyRoundSolversToLeaderboard(board, [
    { userId: 'u-2', name: 'Sam', rank: 1, points: 100, elapsedSec: 2.1, isYou: true },
  ]);

  const sorted = sortWordLeaderboard(board.values());
  assert.equal(sorted[0]?.name, 'Sam');
  assert.equal(sorted[0]?.points, 175);
  assert.equal(sorted[0]?.streak, 2);
  assert.equal(sorted[0]?.fastestSec, 2.1);

  assert.equal(sorted[1]?.name, 'Maya');
  assert.equal(sorted[1]?.points, 100);
  assert.equal(sorted[1]?.streak, 0);
});
