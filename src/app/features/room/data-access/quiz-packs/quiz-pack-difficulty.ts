import type { QuizPackDifficulty, QuizPackSeriesId } from './quiz-pack.model';

const QUIZ_PACK_DIFFICULTY_BY_SERIES: Readonly<Record<QuizPackSeriesId, QuizPackDifficulty>> = {
  'everyday-english': 'easy',
  'flag-clues': 'easy',
  'capital-cities': 'medium',
  'food-around-world': 'medium',
  landmarks: 'hard',
  'everyday-science': 'hard',
};

export function quizPackDifficulty(seriesId: QuizPackSeriesId): QuizPackDifficulty {
  return QUIZ_PACK_DIFFICULTY_BY_SERIES[seriesId];
}
