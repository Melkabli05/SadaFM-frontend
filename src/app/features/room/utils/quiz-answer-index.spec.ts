import { describe, expect, it } from 'vitest';
import { normalizeQuizAnswerIndex } from './quiz-options.utils';

describe('normalizeQuizAnswerIndex', () => {
  it('accepts only the four supported answer positions', () => {
    expect([0, 1, 2, 3].map(normalizeQuizAnswerIndex)).toEqual([0, 1, 2, 3]);
    expect(normalizeQuizAnswerIndex(-1)).toBe(0);
    expect(normalizeQuizAnswerIndex(1.5)).toBe(0);
    expect(normalizeQuizAnswerIndex(4)).toBe(0);
  });
});
