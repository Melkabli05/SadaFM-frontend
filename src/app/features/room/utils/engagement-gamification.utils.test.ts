import assert from 'node:assert/strict';
import test from 'node:test';
import type { RoomActivity } from '../../../shared/models/voice-room.model';
import {
  applyQuizOutcomeToHud,
  applyTwoTruthsOutcomeToHud,
  createEmptyPersonalGameHudState,
  evaluateQuizRoundOutcome,
  evaluateStoryChainSummary,
  evaluateTwoTruthsOutcome,
  formatHotSeatTurnResultMessage,
  formatQuizResultMessage,
  formatStoryChatLine,
  formatStoryRoundSummaryMessage,
  formatTwoTruthsResultMessage,
  scoreForQuizAnswer,
  scoreForTruthsBluff,
  scoreForTruthsSpot,
  scoreStoryContribution,
  summarizeChoiceRoundStats,
} from './engagement-gamification.utils';

const EMOJI_REGEX = /\p{Extended_Pictographic}/u;

test('quiz scoring rewards faster accurate picks and summarizes room accuracy cleanly', () => {
  assert.ok(scoreForQuizAnswer(2.0) > scoreForQuizAnswer(12.0));
  assert.equal(scoreForQuizAnswer(1.0) <= 100, true);
  assert.equal(scoreForQuizAnswer(30.0), 60);

  const activity: RoomActivity = {
    id: 'q-1',
    type: 'QUIZ_ROUND',
    authorId: 'host-1',
    startedAt: 10_000,
    prompt: 'Capital of Portugal?',
    options: ['Porto', 'Lisbon', 'Madrid', 'Seville'],
    answerIndex: 1,
    counts: [1, 3, 0, 1],
  };

  const correct = evaluateQuizRoundOutcome({
    activity,
    myGuess: 1,
    pickedAtMs: 13_000,
  });
  assert.ok(correct);
  assert.equal(correct.isCorrect, true);
  assert.equal(correct.elapsedSec, 3);
  assert.equal(correct.stats.totalVotes, 5);
  assert.equal(correct.stats.correctCount, 3);
  assert.equal(correct.stats.accuracyPercent, 60);
  assert.ok(correct.points >= 90);

  const wrong = evaluateQuizRoundOutcome({
    activity,
    myGuess: 0,
    pickedAtMs: 12_000,
  });
  assert.equal(wrong?.isCorrect, false);
  assert.equal(wrong?.points, 0);

  let hud = createEmptyPersonalGameHudState();
  hud = applyQuizOutcomeToHud(hud, 'q-1', correct);
  assert.equal(hud.quizStreak, 1);
  assert.equal(hud.quizPoints, correct.points);
  // Idempotent on same activityId
  hud = applyQuizOutcomeToHud(hud, 'q-1', correct);
  assert.equal(hud.quizStreak, 1);

  hud = applyQuizOutcomeToHud(hud, 'q-2', wrong!);
  assert.equal(hud.quizStreak, 0);
  assert.equal(hud.quizBestStreak, 1);

  const notice = formatQuizResultMessage({
    answerText: correct.answerText,
    correctCount: correct.stats.correctCount,
    totalVotes: correct.stats.totalVotes,
    accuracyPercent: correct.stats.accuracyPercent,
  });
  assert.equal(notice, 'Quiz result: Lisbon — 3 of 5 answered right (60%)');
  assert.equal(EMOJI_REGEX.test(notice), false);
});

test('two truths evaluates guesser spot score vs author bluff score cleanly without emojis', () => {
  const activity: RoomActivity = {
    id: 'tt-1',
    type: 'TWO_TRUTHS',
    authorId: 'author-1',
    startedAt: 50_000,
    statements: ['I hate tea', 'I climbed Fuji', 'I speak 4 languages'],
    counts: [3, 1, 1],
    oddIndex: 1,
  };

  const guesserWin = evaluateTwoTruthsOutcome({
    activity,
    myGuess: 1,
    currentUserId: 'viewer-2',
    pickedAtMs: 54_000,
  });
  assert.equal(guesserWin?.role, 'guesser');
  assert.equal(guesserWin?.isCorrect, true);
  assert.equal(guesserWin?.spottedCount, 1);
  assert.equal(guesserWin?.fooledCount, 4);
  assert.equal(guesserWin?.points, scoreForTruthsSpot(4));

  const authorOutcome = evaluateTwoTruthsOutcome({
    activity,
    myGuess: null,
    currentUserId: 'author-1',
  });
  assert.equal(authorOutcome?.role, 'author');
  assert.equal(authorOutcome?.bluffWin, true);
  assert.equal(authorOutcome?.fooledCount, 4);
  assert.equal(authorOutcome?.points, scoreForTruthsBluff(4, 5));

  let hud = createEmptyPersonalGameHudState();
  hud = applyTwoTruthsOutcomeToHud(hud, 'tt-1', guesserWin!);
  assert.equal(hud.truthsSpottedCount, 1);
  assert.equal(hud.truthsStreak, 1);

  const notice = formatTwoTruthsResultMessage({
    oddIndex: 1,
    oddStatement: 'I climbed Fuji',
    fooledCount: 4,
    totalVotes: 5,
  });
  assert.equal(notice, 'Two truths result: Lie was #2 (I climbed Fuji) — fooled 4 of 5');
  assert.equal(EMOJI_REGEX.test(notice), false);
});

test('story chain scores twist bonuses, aggregates contributors, and formats chat lines cleanly', () => {
  const basic = scoreStoryContribution('the dog jumped out');
  const twist = scoreStoryContribution('Plot twist: the waiter brought out an entire birthday cake');
  assert.equal(basic.usedTwist, false);
  assert.equal(basic.points, 20);
  assert.equal(twist.usedTwist, true);
  assert.equal(twist.points, 45);

  const summary = evaluateStoryChainSummary([
    { id: '1', authorId: 'u1', author: 'Maya', text: 'the door clicked shut right behind me.', isYou: false },
    { id: '2', authorId: 'u2', author: 'Sam', text: 'Plot twist: the neighbor tossed down a spare key.', isYou: true },
    { id: '3', authorId: 'u1', author: 'Maya', text: 'Suddenly the rain started pouring over us.', isYou: false },
    { id: '4', authorId: 'u3', author: 'Ali', text: 'We laughed and ran inside.', isYou: false },
    { id: '5', authorId: 'u2', author: 'Sam', text: 'Turns out it was the wrong apartment key.', isYou: true },
  ]);

  assert.equal(summary.lineCount, 5);
  assert.equal(summary.goalReached, true);
  assert.equal(summary.progressPercent, 100);
  assert.equal(summary.contributorCount, 3);
  assert.equal(summary.contributors[0]?.author, 'Sam');
  assert.equal(summary.contributors[0]?.twistCount, 2);

  assert.equal(formatStoryChatLine('story:  we ran to the train '), 'Story: we ran to the train');
  assert.equal(formatStoryChatLine('we ran to the train'), 'Story: we ran to the train');

  const wrapMsg = formatStoryRoundSummaryMessage({
    lineCount: summary.lineCount,
    contributorCount: summary.contributorCount,
    topAuthor: summary.contributors[0]?.author,
  });
  assert.equal(wrapMsg, 'Story round: 5 lines added by 3 speakers · Lead: Sam');
  assert.equal(EMOJI_REGEX.test(wrapMsg), false);
});

test('hot seat turn summary and choice stats handle zero counts gracefully', () => {
  assert.deepEqual(summarizeChoiceRoundStats(null, 0), {
    totalVotes: 0,
    correctCount: 0,
    wrongCount: 0,
    accuracyPercent: 0,
  });
  assert.equal(
    formatHotSeatTurnResultMessage({ speakerName: 'Tariq', propsCount: 0 }),
    'Hot seat: Tariq finished their turn',
  );
  assert.equal(
    formatHotSeatTurnResultMessage({ speakerName: 'Tariq', propsCount: 4 }),
    'Hot seat: Tariq finished their turn (4 props)',
  );
  assert.equal(
    EMOJI_REGEX.test(formatHotSeatTurnResultMessage({ speakerName: 'Tariq', propsCount: 4 })),
    false,
  );
});
