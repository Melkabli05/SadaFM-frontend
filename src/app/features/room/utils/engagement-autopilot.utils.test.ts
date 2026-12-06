import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CLOSED_POLL_AUTO_DISMISS_MS,
  computeChoiceRevealDelayMs,
  computeHotSeatRotationDelayMs,
  computePollCloseDelayMs,
  computeQuizChainReviewSeconds,
  HOT_SEAT_SPEAKING_GRACE_MS,
} from './engagement-autopilot.utils';

test('computeHotSeatRotationDelayMs gives voice-aware grace buffer only when speaker is actively speaking', () => {
  const start = 10_000;
  const endsAt = start + 5_000;

  const quietDelay = computeHotSeatRotationDelayMs({
    endsAtMs: endsAt,
    serverOffsetMs: 0,
    nowMs: start,
    isSpeaking: false,
    isHost: true,
  });
  assert.equal(quietDelay, 6_500);

  const nearEndSpeakingDelay = computeHotSeatRotationDelayMs({
    endsAtMs: endsAt,
    serverOffsetMs: 0,
    nowMs: endsAt + 1_000,
    isSpeaking: true,
    isHost: true,
  });
  assert.equal(nearEndSpeakingDelay, HOT_SEAT_SPEAKING_GRACE_MS);

  const coModSpeakingDelay = computeHotSeatRotationDelayMs({
    endsAtMs: endsAt,
    serverOffsetMs: 0,
    nowMs: endsAt + 1_000,
    isSpeaking: true,
    isHost: false,
  });
  assert.equal(coModSpeakingDelay, HOT_SEAT_SPEAKING_GRACE_MS + 1_500);
});

test('poll, choice reveal, and review seconds helpers handle all-voted and countdown pacing cleanly', () => {
  assert.equal(CLOSED_POLL_AUTO_DISMISS_MS, 15_000);

  const allVotedPollDelay = computePollCloseDelayMs({
    peopleCount: 3,
    totalVotes: 3,
    observedAtMs: 1_000,
    nowMs: 2_000,
    pollAutoCloseMs: 45_000,
    isHost: true,
  });
  assert.equal(allVotedPollDelay, 1_500);

  const quizAllVotedDelay = computeChoiceRevealDelayMs({
    peopleCount: 4,
    totalVotes: 4,
    isQuiz: true,
    endsAtMs: null,
    startedAtMs: 10_000,
    serverOffsetMs: 0,
    nowMs: 12_000,
    fallbackMs: 30_000,
    isHost: false,
  });
  assert.equal(quizAllVotedDelay, 1_500);

  const reviewSecs = computeQuizChainReviewSeconds({
    startedAtServerMs: 20_000,
    advanceDelayMs: 4_000,
    serverOffsetMs: 0,
    nowMs: 22_300,
  });
  assert.equal(reviewSecs, 2);
});
