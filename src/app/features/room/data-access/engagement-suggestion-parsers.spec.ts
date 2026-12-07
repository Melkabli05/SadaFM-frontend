import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseTriviaSuggestions } from './engagement-suggestion-parsers';

describe('parseTriviaSuggestions', () => {
  afterEach(() => vi.restoreAllMocks());

  it('keeps the correct answer aligned after shuffling options', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);

    const [suggestion] = parseTriviaSuggestions({
      response_code: 0,
      results: [
        {
          category: 'Science%20%26%20Nature',
          difficulty: 'easy',
          question: 'Which%20answer%20is%20correct%3F',
          correct_answer: 'Right%20answer',
          incorrect_answers: ['Wrong%20one', 'Wrong%20two', 'Wrong%20three'],
        },
      ],
    });

    expect(suggestion?.options).toHaveLength(4);
    expect(suggestion?.options?.[suggestion.answerIndex ?? -1]).toBe('Right answer');
    expect(suggestion?.text).toBe('Which answer is correct?');
    expect(suggestion?.difficulty).toBe('easy');
  });

  it('drops malformed, incomplete, and duplicate-answer questions', () => {
    const suggestions = parseTriviaSuggestions({
      response_code: 0,
      results: [
        {
          question: 'Missing%20correct%20answer',
          correct_answer: 'Answer',
          incorrect_answers: ['One', 'Two'],
        },
        {
          question: 'Duplicate%20answers',
          correct_answer: 'Same',
          incorrect_answers: ['Same', 'Other', 'Another'],
        },
        {
          question: 'Bad%20encoding%ZZ',
          correct_answer: 'Answer',
          incorrect_answers: ['One', 'Two', 'Three'],
        },
      ],
    });

    expect(suggestions).toEqual([]);
  });
});
