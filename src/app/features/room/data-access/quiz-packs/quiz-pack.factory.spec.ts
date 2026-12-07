import { describe, expect, it } from 'vitest';
import { questionsFromFacts } from './quiz-pack.factory';

describe('questionsFromFacts', () => {
  it('creates distinct options and keeps each answer at its declared index', () => {
    const questions = questionsFromFacts([
      { prompt: 'Brazil', answer: 'Brasília', group: 'capitals' },
      { prompt: 'France', answer: 'Paris', group: 'capitals' },
      { prompt: 'Japan', answer: 'Tokyo', group: 'capitals' },
      { prompt: 'Italy', answer: 'Rome', group: 'capitals' },
    ]);

    expect(questions).toHaveLength(4);
    for (const question of questions) {
      expect(question.options).toHaveLength(4);
      expect(new Set(question.options).size).toBe(4);
    }
    expect(questions.map((question) => question.options[question.answerIndex])).toEqual([
      'Brasília',
      'Paris',
      'Tokyo',
      'Rome',
    ]);
  });

  it('reports content groups that do not have enough distinct distractors', () => {
    expect(() =>
      questionsFromFacts([
        { prompt: 'First', answer: 'One', group: 'small' },
        { prompt: 'Second', answer: 'Two', group: 'small' },
        { prompt: 'Third', answer: 'Three', group: 'small' },
      ]),
    ).toThrow('Quiz pack fact group "small" needs at least four distinct answers');
  });
});
