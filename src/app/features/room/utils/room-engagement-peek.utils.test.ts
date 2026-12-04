import assert from 'node:assert/strict';
import test from 'node:test';
import type { EngagementSnapshot } from '../../../shared/models/voice-room.model';
import { buildEngagementPeekModel } from './room-engagement-peek.utils';

test('buildEngagementPeekModel returns null when nothing is active', () => {
  assert.equal(
    buildEngagementPeekModel({
      snapshot: null,
      visiblePoll: null,
      focus: 'activity',
      nowMs: 1_000,
    }),
    null,
  );
});

test('buildEngagementPeekModel creates 1-tap A/B buttons for open polls and hides them when closed', () => {
  const openPoll = {
    id: 'poll-1',
    question: 'Coffee or tea?',
    optionA: 'Coffee',
    optionB: 'Tea',
    status: 'OPEN' as const,
    countA: 2,
    countB: 1,
  };
  const snapshot: EngagementSnapshot = {
    revision: 1,
    serverNow: 1_000,
    microMicEnabled: false,
    myPollVote: 'B',
    poll: openPoll,
  };

  const peek = buildEngagementPeekModel({
    snapshot,
    visiblePoll: openPoll,
    focus: 'poll',
    nowMs: 1_000,
  });

  assert.ok(peek);
  assert.equal(peek.kind, 'poll');
  assert.equal(peek.prompt, 'Coffee or tea?');
  assert.equal(peek.hint, 'A: Coffee · B: Tea');
  assert.equal(peek.metaLabel, '3 votes');
  assert.deepEqual(
    peek.buttons.map((b) => ({ label: b.label, picked: b.picked })),
    [
      { label: 'A', picked: false },
      { label: 'B', picked: true },
    ],
  );

  const closed = buildEngagementPeekModel({
    snapshot,
    visiblePoll: { ...openPoll, status: 'CLOSED' },
    focus: 'poll',
    nowMs: 1_000,
  });
  assert.equal(closed?.buttons.length, 0);
  assert.match(closed?.metaLabel ?? '', /^Final/);
});

test('buildEngagementPeekModel creates 1/2/3 buttons for Two Truths & Quick Quiz and switches cleanly with Poll', () => {
  const now = 10_000;
  const openPoll = {
    id: 'poll-1',
    question: 'Morning or night?',
    optionA: 'Morning',
    optionB: 'Night',
    status: 'OPEN' as const,
    countA: 1,
    countB: 0,
  };
  const snapshot: EngagementSnapshot = {
    revision: 2,
    serverNow: now,
    microMicEnabled: false,
    myGuess: 1,
    activity: {
      id: 'quiz-1',
      type: 'QUIZ_ROUND',
      authorId: 'host-1',
      startedAt: now - 5_000,
      endsAt: now + 8_000,
      prompt: 'Which phrase fits best?',
      options: ['Alpha', 'Beta', 'Gamma', 'Delta'],
      answerIndex: null,
      counts: [1, 2, 0, 0],
    },
    poll: openPoll,
  };

  const quizPeek = buildEngagementPeekModel({
    snapshot,
    visiblePoll: openPoll,
    focus: 'activity',
    nowMs: now,
  });

  assert.ok(quizPeek);
  assert.equal(quizPeek.kind, 'activity');
  assert.equal(quizPeek.timerLabel, '8s');
  assert.equal(quizPeek.endingSoon, true);
  assert.equal(quizPeek.hint, 'Picked #2: Beta');
  assert.equal(quizPeek.buttons.length, 4);
  assert.equal(quizPeek.buttons[1]?.picked, true);
  assert.equal(quizPeek.switchTarget, 'poll');
  assert.equal(quizPeek.switchLabel, 'Poll · Vote');

  const revealedSnapshot: EngagementSnapshot = {
    ...snapshot,
    activity: { ...snapshot.activity!, answerIndex: 2 },
  };
  const revealedPeek = buildEngagementPeekModel({
    snapshot: revealedSnapshot,
    visiblePoll: openPoll,
    focus: 'activity',
    nowMs: now,
  });
  assert.equal(revealedPeek?.buttons.length, 0);
  assert.equal(revealedPeek?.prompt, 'Answer: Gamma');

  const chainPeek = buildEngagementPeekModel({
    snapshot,
    visiblePoll: null,
    focus: 'activity',
    nowMs: now,
    chainMeta: {
      currentNumber: 2,
      totalCount: 5,
      remainingCount: 3,
      categoryLabel: 'Science & Nature',
    },
  });
  assert.equal(chainPeek?.metaLabel, 'Quiz 2/5 · 3 answered');
});

test('buildEngagementPeekModel surfaces Word Clue hint pattern, solver count, and chain progress', () => {
  const now = 20_000;
  const wordPeek = buildEngagementPeekModel({
    snapshot: {
      revision: 3,
      serverNow: now,
      microMicEnabled: false,
      activity: {
        id: 'word-1',
        type: 'WORD_CHALLENGE',
        authorId: 'host-1',
        startedAt: now - 4_000,
        prompt: 'Bold tiny coffee shot brewed under pressure.',
      },
    },
    visiblePoll: null,
    focus: 'activity',
    nowMs: now,
    wordMeta: {
      pattern: 'e _ _ _ _ _ _ o',
      letterCount: 8,
      solverCount: 2,
      chainNumber: 2,
      chainTotal: 3,
    },
  });

  assert.ok(wordPeek);
  assert.equal(wordPeek.hint, 'e _ _ _ _ _ _ o');
  assert.equal(wordPeek.metaLabel, 'Word 2/3 · 8 letters · 2 solved');
});
