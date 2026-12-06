import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatQuizChainSummaryMessage,
  STORY_CHAIN_TARGET_LINES,
} from './engagement-gamification.utils';

const EMOJI_REGEX = /\p{Extended_Pictographic}/u;

test('formatQuizChainSummaryMessage summarizes sprints and category chains cleanly without emojis', () => {
  assert.equal(formatQuizChainSummaryMessage({ totalRounds: 5, categoryLabel: 'All topics' }), 'Sprint complete: 5 questions');
  assert.equal(
    formatQuizChainSummaryMessage({ totalRounds: 5, categoryLabel: 'Science & Nature' }),
    'Sprint complete: 5 questions (Science & Nature)',
  );
  assert.equal(
    formatQuizChainSummaryMessage({ totalRounds: 3, categoryLabel: 'Geography' }),
    'Quiz chain complete: 3 rounds (Geography)',
  );
  assert.equal(EMOJI_REGEX.test(formatQuizChainSummaryMessage({ totalRounds: 3 })), false);
});

test('STORY_CHAIN_TARGET_LINES remains the shared story goal', () => {
  assert.equal(STORY_CHAIN_TARGET_LINES, 5);
});
