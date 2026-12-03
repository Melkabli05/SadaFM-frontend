import assert from 'node:assert/strict';
import test from 'node:test';
import type { DiscussionMessage } from '../models/live-room.model';
import { buildStagePinnedPresentation } from './stage-pinned.utils';

function makeMessage(overrides: Partial<DiscussionMessage> = {}): DiscussionMessage {
  return {
    id: 'msg-1',
    author: 'Amira',
    avatarText: 'A',
    avatarClass: 'avatar-chip-blue',
    timeLabel: '20:14',
    text: 'Try describing your morning routine without checking notes.',
    reactions: [],
    ...overrides,
  };
}

test('buildStagePinnedPresentation formats a concise stage note without expand toggle', () => {
  const result = buildStagePinnedPresentation(makeMessage());
  assert.equal(result.kindLabel, 'Stage note');
  assert.equal(result.hasCorrection, false);
  assert.equal(result.canExpand, false);
  assert.equal(result.bodyText, 'Try describing your morning routine without checking notes.');
  assert.equal(
    result.ariaLabel,
    'Pinned stage note from Amira: Try describing your morning routine without checking notes.',
  );
});

test('buildStagePinnedPresentation enables expand toggle for long or multi-line notes', () => {
  const longText =
    'Let us each share two expressions we picked up this week, explain when a native speaker would actually use them, and practice them aloud together.';
  const longResult = buildStagePinnedPresentation(makeMessage({ text: longText }));
  assert.equal(longResult.canExpand, true);

  const multilineResult = buildStagePinnedPresentation(
    makeMessage({ text: 'Line one\nLine two\nLine three' }),
  );
  assert.equal(multilineResult.canExpand, true);
});

test('buildStagePinnedPresentation formats pinned language corrections cleanly', () => {
  const corrected = buildStagePinnedPresentation(
    makeMessage({
      author: 'Tariq',
      text: 'I am agree → I agree',
      correction: {
        originalParts: [
          { text: 'I', changed: false },
          { text: 'am', changed: true },
          { text: 'agree', changed: false },
        ],
        correctedParts: [
          { text: 'I', changed: false },
          { text: 'agree', changed: true },
        ],
        tip: 'Use agree directly as a verb.',
      },
    }),
  );

  assert.equal(corrected.kindLabel, 'Phrase tip');
  assert.equal(corrected.hasCorrection, true);
  assert.equal(corrected.originalText, 'I am agree');
  assert.equal(corrected.correctedText, 'I agree');
  assert.equal(corrected.tipText, 'Use agree directly as a verb.');
  assert.equal(corrected.canExpand, false);
  assert.equal(corrected.ariaLabel, 'Pinned phrase tip from Tariq: I am agree to I agree');
});
