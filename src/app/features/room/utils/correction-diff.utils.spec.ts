import { computeCorrectionDiff } from './correction-diff.utils';

describe('computeCorrectionDiff', () => {
  it('marks only the changed word and preserves punctuation and spacing', () => {
    const diff = computeCorrectionDiff('I goed, yesterday.', 'I went, yesterday.');

    expect(diff.originalParts).toEqual([
      { text: 'I ', changed: false },
      { text: 'goed', changed: true },
      { text: ', yesterday.', changed: false },
    ]);
    expect(diff.correctedParts).toEqual([
      { text: 'I ', changed: false },
      { text: 'went', changed: true },
      { text: ', yesterday.', changed: false },
    ]);
    expect(diff.originalParts.map((part) => part.text).join('')).toBe('I goed, yesterday.');
    expect(diff.correctedParts.map((part) => part.text).join('')).toBe('I went, yesterday.');
  });

  it('segments Arabic corrections by words and preserves mixed-direction content', () => {
    const original = 'I like اللغة العربية.';
    const corrected = 'I love اللغة العربية.';
    const diff = computeCorrectionDiff(original, corrected);

    expect(diff.originalParts.filter((part) => part.changed)).toEqual([
      { text: 'like', changed: true },
    ]);
    expect(diff.correctedParts.filter((part) => part.changed)).toEqual([
      { text: 'love', changed: true },
    ]);
    expect(diff.originalParts.map((part) => part.text).join('')).toBe(original);
    expect(diff.correctedParts.map((part) => part.text).join('')).toBe(corrected);
  });

  it('treats a corrected punctuation mark as a local change', () => {
    const diff = computeCorrectionDiff('مرحبا؟', 'مرحبا!');

    expect(diff.originalParts).toEqual([
      { text: 'مرحبا', changed: false },
      { text: '؟', changed: true },
    ]);
    expect(diff.correctedParts).toEqual([
      { text: 'مرحبا', changed: false },
      { text: '!', changed: true },
    ]);
  });
});
