import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyActivityParticipationProgress,
  applyPollVoteProgress,
  applyStoryLineProgress,
  applyWordRoundMissed,
  applyWordSolveProgress,
  createEmptyEngagementProgress,
  ENGAGEMENT_BADGE_CATALOG,
  evaluateEngagementBadges,
  normalizeEngagementProgress,
  summarizeEngagementProgress,
} from './engagement-badges.utils';

test('badge catalog has no emojis and balances word clue and engagement goals', () => {
  const emojiRegex = /\p{Extended_Pictographic}/u;
  assert.equal(ENGAGEMENT_BADGE_CATALOG.length, 8);
  for (const badge of ENGAGEMENT_BADGE_CATALOG) {
    assert.equal(emojiRegex.test(badge.title), false, `Emoji found in title: ${badge.title}`);
    assert.equal(
      emojiRegex.test(badge.description),
      false,
      `Emoji found in desc: ${badge.description}`,
    );
  }
});

test('applyWordSolveProgress awards solves, first-place speed badge, and consecutive streak badge idempotently', () => {
  let state = createEmptyEngagementProgress();

  let res = applyWordSolveProgress(state, {
    activityId: 'w-1',
    rank: 2,
    points: 75,
    elapsedSec: 6.4,
    timestampIso: '2026-12-01T10:00:00Z',
    dayKey: '2026-12-01',
  });
  state = res.state;
  assert.deepEqual(
    res.newlyUnlocked.map((b) => b.id),
    ['first_word_solve'],
  );
  assert.equal(state.wordSolvesCount, 1);
  assert.equal(state.wordCurrentStreak, 1);
  assert.equal(state.wordPointsTotal, 75);

  const duplicate = applyWordSolveProgress(state, {
    activityId: 'w-1',
    rank: 1,
    points: 100,
    elapsedSec: 2.0,
  });
  assert.equal(duplicate.newlyUnlocked.length, 0);
  assert.equal(duplicate.state.wordSolvesCount, 1);

  res = applyWordSolveProgress(state, {
    activityId: 'w-2',
    rank: 1,
    points: 100,
    elapsedSec: 3.1,
    timestampIso: '2026-12-01T10:05:00Z',
    dayKey: '2026-12-01',
  });
  state = res.state;
  assert.deepEqual(
    res.newlyUnlocked.map((b) => b.id),
    ['speed_solver'],
  );
  assert.equal(state.wordCurrentStreak, 2);
  assert.equal(state.wordFastestSolveSec, 3.1);

  res = applyWordSolveProgress(state, {
    activityId: 'w-3',
    rank: 2,
    points: 75,
    elapsedSec: 5.2,
    timestampIso: '2026-12-01T10:10:00Z',
    dayKey: '2026-12-01',
  });
  state = res.state;
  assert.deepEqual(
    res.newlyUnlocked.map((b) => b.id),
    ['word_streak_3', 'active_participant'],
  );
  assert.equal(state.wordBestStreak, 3);

  state = applyActivityParticipationProgress(state, {
    activityId: 'w-4',
    dayKey: '2026-12-01',
  }).state;
  state = applyWordRoundMissed(state, 'w-4');
  assert.equal(state.wordCurrentStreak, 0);
  assert.equal(state.wordBestStreak, 3);
});

test('consistent engagement badges unlock for activities, polls, stories, and multiple active days', () => {
  let state = createEmptyEngagementProgress();

  for (const [idx, actId] of ['a-1', 'a-2', 'a-3'].entries()) {
    const res = applyActivityParticipationProgress(state, {
      activityId: actId,
      dayKey: idx === 0 ? '2026-12-01' : idx === 1 ? '2026-12-02' : '2026-12-03',
    });
    state = res.state;
  }

  for (const pollId of ['p-1', 'p-2', 'p-3', 'p-4', 'p-5']) {
    state = applyPollVoteProgress(state, { pollId, dayKey: '2026-12-03' }).state;
  }

  state = applyPollVoteProgress(state, { pollId: 'p-5', dayKey: '2026-12-03' }).state;
  assert.equal(state.pollsVotedCount, 5);

  for (let i = 0; i < 5; i++) {
    state = applyStoryLineProgress(state, { dayKey: '2026-12-03' }).state;
  }

  const badges = evaluateEngagementBadges(state);
  const byId = new Map(badges.map((b) => [b.definition.id, b]));
  assert.equal(byId.get('active_participant')?.unlocked, true);
  assert.equal(byId.get('consistent_days_3')?.unlocked, true);
  assert.equal(byId.get('poll_contributor')?.unlocked, true);
  assert.equal(byId.get('story_builder')?.unlocked, true);
  assert.equal(state.currentDayStreak, 3);

  const summary = summarizeEngagementProgress(state, badges);
  assert.equal(summary.unlockedCount, 4);
  assert.equal(summary.totalActionsCount, 13);
});

test('normalizeEngagementProgress recovers safely from corrupt or partial JSON', () => {
  assert.deepEqual(normalizeEngagementProgress(null), createEmptyEngagementProgress());
  const recovered = normalizeEngagementProgress({
    wordSolvesCount: 4.9,
    wordBestStreak: -2,
    wordCurrentStreak: 2,
    activeDayKeys: ['2026-12-02', 'invalid', '2026-12-01', '2026-12-02'],
  });
  assert.equal(recovered.wordSolvesCount, 4);
  assert.equal(recovered.wordBestStreak, 2);
  assert.equal(recovered.activeDaysCount, 2);
  assert.deepEqual(recovered.activeDayKeys, ['2026-12-01', '2026-12-02']);
});
