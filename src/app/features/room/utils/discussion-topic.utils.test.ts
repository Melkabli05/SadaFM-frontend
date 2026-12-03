import assert from 'node:assert/strict';
import test from 'node:test';
import { buildDiscussionTopicPresentation } from './discussion-topic.utils';

test('buildDiscussionTopicPresentation returns null for empty or whitespace topics', () => {
  assert.equal(buildDiscussionTopicPresentation(null), null);
  assert.equal(buildDiscussionTopicPresentation('   \n  '), null);
});

test('buildDiscussionTopicPresentation detects short vs expandable multi-line topics', () => {
  const shortTopic = buildDiscussionTopicPresentation('Favorite morning drink?');
  assert.ok(shortTopic);
  assert.equal(shortTopic.canExpand, false);
  assert.equal(shortTopic.ariaLabel, 'Chat topic: Favorite morning drink?');

  const longTopic = buildDiscussionTopicPresentation(
    'Share one idiom you heard this week, tell us what situation it fits best, and try using it in a quick example sentence.',
  );
  assert.ok(longTopic);
  assert.equal(longTopic.canExpand, true);

  const multiline = buildDiscussionTopicPresentation('Prompt 1\nPrompt 2\nPrompt 3');
  assert.ok(multiline);
  assert.equal(multiline.canExpand, true);
});
