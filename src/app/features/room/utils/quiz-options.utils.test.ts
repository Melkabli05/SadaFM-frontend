import { afterEach, describe, expect, it, vi } from 'vitest';
import { shuffleQuizOptions } from './quiz-options.utils';

describe('shuffleQuizOptions', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps the correct answer aligned after shuffling', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const options: readonly [string, string, string, string] = [
      'Lisbon',
      'Istanbul',
      'Vienna',
      'Cairo',
    ];

    const result = shuffleQuizOptions(options, 1);

    expect(result.options).toHaveLength(options.length);
    expect(new Set(result.options)).toEqual(new Set(options));
    expect(result.options[result.answerIndex]).toBe('Istanbul');
  });

  it('omits empty array slots instead of returning undefined as an option', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const options = new Array<string>(3);
    options[0] = 'left';
    options[2] = 'right';

    const result = shuffleQuizOptions(options, 2);

    expect(result.options).toEqual(['right', 'left']);
    expect(result.options[result.answerIndex]).toBe('right');
  });
});
