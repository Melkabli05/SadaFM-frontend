import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildWordTileGroups,
  formatWordGuessMessage,
  getRoomSystemMessageKind,
  isRoomSystemMessageText,
  normalizeRoomSystemMessageText,
  sortWordLeaderboard,
  type WordLeaderboardEntry,
} from './word-clue-game.utils';

test('formatWordGuessMessage trims whitespace and enforces guess prefix', () => {
  assert.equal(formatWordGuessMessage('  espresso  '), 'Guess: espresso');
  assert.equal(formatWordGuessMessage('   '), '');
});

test('buildWordTileGroups handles hint patterns and full multi-word reveals cleanly', () => {
  const tiles = buildWordTileGroups({ hintPattern: 'i _ _  /  _ _ _ _ _' });
  assert.equal(tiles.length, 2);
  assert.equal(tiles[0]?.tiles.length, 3);
  assert.equal(tiles[0]?.tiles[0]?.revealed, true);
  assert.equal(tiles[0]?.tiles[0]?.display, 'i');
  assert.equal(tiles[0]?.tiles[1]?.revealed, false);
  assert.equal(tiles[1]?.tiles.length, 5);

  const revealedTiles = buildWordTileGroups({ answerText: 'ice cream', revealAll: true });
  assert.equal(revealedTiles[1]?.tiles.every((t) => t.revealed), true);
});

test('system message detection flags hints, solve announcements, and truth notes, and strips legacy emojis', () => {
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

test('sortWordLeaderboard orders by points, streak, solve count, and fastest solve time', () => {
  const entries: WordLeaderboardEntry[] = [
    { userId: 'u-1', name: 'Maya', points: 100, solvedCount: 1, streak: 0, fastestSec: 3.2, isYou: false },
    { userId: 'u-2', name: 'Sam', points: 175, solvedCount: 2, streak: 2, fastestSec: 2.1, isYou: true },
  ];

  const sorted = sortWordLeaderboard(entries);
  assert.equal(sorted[0]?.name, 'Sam');
  assert.equal(sorted[0]?.points, 175);
  assert.equal(sorted[0]?.streak, 2);
  assert.equal(sorted[1]?.name, 'Maya');
});
