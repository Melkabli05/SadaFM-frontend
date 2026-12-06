import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatQuizChainSummaryMessage,
  HOT_SEAT_QUICK_PROPS,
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

test('HOT_SEAT_QUICK_PROPS and STORY_CHAIN_TARGET_LINES remain valid icon-first constants', () => {
  assert.equal(STORY_CHAIN_TARGET_LINES, 5);
  assert.deepEqual(
    HOT_SEAT_QUICK_PROPS.map((item) => item.reaction),
    ['CLAP', 'FIRE', 'THANKS'],
  );
  for (const prop of HOT_SEAT_QUICK_PROPS) {
    assert.equal(EMOJI_REGEX.test(prop.label), false);
    assert.ok(prop.icon.length > 0);
  }
});
