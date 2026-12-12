import { describe, expect, it } from 'vitest';
import { matchReasonText, matchReasonTexts } from './match-reason-text';

describe('matchReasonText', () => {
  it('names the languages on both sides of the exchange', () => {
    expect(matchReasonText({ code: 'NATIVE_TARGET_MATCH', values: ['es'] })).toContain('Spanish');
    expect(matchReasonText({ code: 'TARGET_NATIVE_MATCH', values: ['ar'] })).toContain('Arabic');
  });

  it('lists shared interests in plain words', () => {
    const text = matchReasonText({ code: 'SHARED_INTERESTS', values: ['MUSIC', 'RUNNING'] });
    expect(text).toBe('You both like music and running');
  });

  it('keeps the learning-level reason concise', () => {
    expect(matchReasonText({ code: 'SIMILAR_LEVEL', values: [] })).toBe('Similar learning levels');
  });

  it('pluralises overlap hours', () => {
    expect(matchReasonText({ code: 'AVAILABILITY_OVERLAP', values: ['1'] })).toContain(
      '1 hour a week',
    );
    expect(matchReasonText({ code: 'AVAILABILITY_OVERLAP', values: ['5'] })).toContain(
      '5 hours a week',
    );
  });

  it('returns nothing without an explanation and honours the limit', () => {
    expect(matchReasonTexts(null)).toEqual([]);
    const explanation = {
      score: 80,
      reasons: [
        { code: 'SIMILAR_LEVEL' as const, values: [] },
        { code: 'SHARED_OBJECTIVES' as const, values: ['TRAVEL'] },
      ],
    };
    expect(matchReasonTexts(explanation, 1)).toHaveLength(1);
    expect(matchReasonTexts(explanation)).toHaveLength(2);
  });
});
