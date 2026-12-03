import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDiscussionTopicPresentation,
  buildTopicReplyPreview,
  canSaveTopicDraft,
  normalizeTopicDraft,
} from './discussion-topic.utils';

test('buildDiscussionTopicPresentation returns null for empty or whitespace topics', () => {
  assert.equal(buildDiscussionTopicPresentation(null), null);
  assert.equal(buildDiscussionTopicPresentation('   \n  '), null);
});

test('buildDiscussionTopicPresentation detects short vs expandable topics and builds concise reply previews', () => {
  const shortTopic = buildDiscussionTopicPresentation('Favorite morning drink?');
  assert.ok(shortTopic);
  assert.equal(shortTopic.canExpand, false);
  assert.equal(shortTopic.replyPreview, 'Favorite morning drink?');
  assert.equal(shortTopic.ariaLabel, 'Chat topic: Favorite morning drink?');

  const longTopic = buildDiscussionTopicPresentation(
    'Share one idiom you heard this week, tell us what situation it fits best, and try using it in a quick example sentence.',
  );
  assert.ok(longTopic);
  assert.equal(longTopic.canExpand, true);
  assert.ok(longTopic.replyPreview.length <= 72);
  assert.ok(longTopic.replyPreview.endsWith('…'));

  const multiline = buildDiscussionTopicPresentation('Prompt 1\nPrompt 2\nPrompt 3');
  assert.ok(multiline);
  assert.equal(multiline.canExpand, true);
  assert.equal(buildTopicReplyPreview('Prompt 1\nPrompt 2'), 'Prompt 1 Prompt 2');
});

test('normalizeTopicDraft and canSaveTopicDraft validate non-empty changed topics cleanly', () => {
  assert.equal(normalizeTopicDraft('  Coffee   chat\n '), 'Coffee   chat');
  assert.equal(canSaveTopicDraft('   ', null), false);
  assert.equal(canSaveTopicDraft('Same topic', '  Same topic '), false);
  assert.equal(canSaveTopicDraft('Updated topic', 'Same topic'), true);
  assert.equal(canSaveTopicDraft('https://cdn.example.com/pic.png', null), false);
});
