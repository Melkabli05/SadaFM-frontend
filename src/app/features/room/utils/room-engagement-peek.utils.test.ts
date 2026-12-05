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

test('buildEngagementPeekModel surfaces Quiz, Two Truths, Story Chain, and Hot Seat live gamification metadata', () => {
  const now = 30_000;

  const quizPeek = buildEngagementPeekModel({
    snapshot: {
      revision: 4,
      serverNow: now,
      microMicEnabled: false,
      myGuess: 1,
      activity: {
        id: 'quiz-2',
        type: 'QUIZ_ROUND',
        authorId: 'host-1',
        startedAt: now - 4_000,
        endsAt: now + 6_000,
        prompt: 'What scales evenly across cities?',
        options: ['A', 'B', 'C', 'D'],
        answerIndex: 1,
        counts: [1, 3, 0, 1],
      },
    },
    visiblePoll: null,
    focus: 'activity',
    nowMs: now,
    quizMeta: {
      sessionPoints: 185,
      streak: 2,
      isCorrect: true,
      roundPoints: 92,
      correctCount: 3,
      totalVotes: 5,
    },
  });
  if (!quizPeek) throw new Error('Expected quizPeek');
  assert.equal(quizPeek.metaLabel, '185 pts');
  assert.equal(quizPeek.hint, 'Right (+92 pts · 2 streak) · 3/5 right');

  const truthsPeek = buildEngagementPeekModel({
    snapshot: {
      revision: 5,
      serverNow: now,
      microMicEnabled: false,
      activity: {
        id: 'truth-1',
        type: 'TWO_TRUTHS',
        authorId: 'host-1',
        startedAt: now - 4_000,
        endsAt: now + 5_000,
        prompt: 'Spot the lie',
        statements: ['True 1', 'Lie 2', 'True 3'],
        oddIndex: 1,
        counts: [2, 1, 1],
      },
    },
    visiblePoll: null,
    focus: 'activity',
    nowMs: now,
    truthsMeta: {
      sessionPoints: 115,
      streak: 1,
      isAuthor: true,
      fooledCount: 3,
      totalVotes: 4,
      roundPoints: 115,
    },
  });
  if (!truthsPeek) throw new Error('Expected truthsPeek');
  assert.equal(truthsPeek.hint, 'Fooled 3 of 4 (+115 pts)');
  assert.equal(truthsPeek.metaLabel, '115 pts');

  const storyPeek = buildEngagementPeekModel({
    snapshot: {
      revision: 6,
      serverNow: now,
      microMicEnabled: false,
      activity: {
        id: 'story-1',
        type: 'FINISH_SENTENCE',
        authorId: 'host-1',
        startedAt: now - 10_000,
        prompt: 'The train stopped between two stations and...',
      },
    },
    visiblePoll: null,
    focus: 'activity',
    nowMs: now,
    storyMeta: {
      lineCount: 3,
      targetBeats: 5,
      contributorCount: 2,
      latestLine: 'someone knocked twice on the window.',
    },
  });
  if (!storyPeek) throw new Error('Expected storyPeek');
  assert.equal(storyPeek.metaLabel, '3/5 lines · 2 speakers');
  assert.equal(storyPeek.hint, 'someone knocked twice on the window.');

  const hotSeatPeek = buildEngagementPeekModel({
    snapshot: {
      revision: 7,
      serverNow: now,
      microMicEnabled: false,
      activity: {
        id: 'hs-1',
        type: 'HOT_SEAT',
        authorId: 'host-1',
        startedAt: now - 8_000,
        endsAt: now + 22_000,
        prompt: 'Rapid-fire Q&A',
        speakerUserId: 'u-maya',
      },
    },
    visiblePoll: null,
    focus: 'activity',
    nowMs: now,
    hotSeatMeta: {
      speakerName: 'Maya',
      propsCount: 4,
    },
  });
  if (!hotSeatPeek) throw new Error('Expected hotSeatPeek');
  assert.equal(hotSeatPeek.hint, 'On mic: Maya · 4 props');
});
