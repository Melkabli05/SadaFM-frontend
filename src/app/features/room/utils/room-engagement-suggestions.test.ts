import assert from 'node:assert/strict';
import test from 'node:test';
import { STORY_TWIST_STARTERS } from '../data-access/engagement-suggestion-packs/story-chain-prompts';
import {
  applyStoryTwist,
  detectRoomTheme,
  formatWordMask,
  getSmartEngagementSuggestions,
} from './room-engagement-suggestions';

test('formatWordMask hides letters and preserves word separators cleanly', () => {
  assert.equal(formatWordMask('train'), '_ _ _ _ _');
  assert.equal(formatWordMask('deja vu'), '_ _ _ _  /  _ _');
  assert.equal(formatWordMask('   '), '');
});

test('applyStoryTwist prepends a starter without duplicating it', () => {
  assert.equal(applyStoryTwist('', 'Plot twist:'), 'Plot twist: ');
  assert.equal(
    applyStoryTwist('the lights went out.', 'Plot twist:'),
    'Plot twist: the lights went out.',
  );
  assert.equal(
    applyStoryTwist('Plot twist: the bus vanished.', 'Plot twist:'),
    'Plot twist: the bus vanished.',
  );
  assert.ok(STORY_TWIST_STARTERS.length >= 4);
});

test('getSmartEngagementSuggestions ships themed word packs and valid quiz packs without AI boilerplate', () => {
  const travel = getSmartEngagementSuggestions({
    roomTitle: 'Tokyo Travel Stories',
    practiseLang: 'Japanese',
    speakerCount: 3,
    listenerCount: 5,
  });

  assert.equal(detectRoomTheme('Tokyo Travel Stories', ''), 'travel');
  assert.ok(travel.quizPresets.length >= 3);
  for (const quiz of travel.quizPresets) {
    assert.equal(quiz.options.length, 4);
    assert.ok(quiz.answerIndex >= 0 && quiz.answerIndex < 4);
  }
  assert.ok(travel.wordCluePresets.length >= 3);
  assert.equal(travel.wordCluePresets[0]?.answerText, 'layover');

  const coffee = getSmartEngagementSuggestions({
    roomTitle: 'Morning Espresso Chat',
    speakerCount: 2,
    listenerCount: 2,
  });
  assert.equal(coffee.wordCluePresets[0]?.answerText, 'espresso');
});
