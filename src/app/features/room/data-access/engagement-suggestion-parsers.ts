import type { EngagementSuggestion } from '../models/engagement-suggestion.model';
import {
  classifyCategoryFromLabel,
  getEngagementCategoryOption,
  type EngagementCategoryId,
} from '../utils/engagement-categories';

export function parseTriviaSuggestions(
  response: unknown,
  requestedCategoryId: EngagementCategoryId = 'all',
): readonly EngagementSuggestion[] {
  const payload = readRecord(response);
  if (payload?.['response_code'] !== 0) return [];

  return readArray(payload['results']).flatMap((rawQuestion, index) => {
    const question = readRecord(rawQuestion);
    if (!question) return [];

    const prompt = decodeUrl3986(question['question'], 200);
    const correctAnswer = decodeUrl3986(question['correct_answer'], 160);
    const rawCategory = decodeUrl3986(question['category'], 80);
    const rawDifficulty = decodeUrl3986(question['difficulty'], 16)?.toLowerCase();
    const difficulty =
      rawDifficulty === 'easy' || rawDifficulty === 'medium' || rawDifficulty === 'hard'
        ? rawDifficulty
        : undefined;
    const incorrectAnswers = readArray(question['incorrect_answers'])
      .map((answer) => decodeUrl3986(answer, 160))
      .filter((answer): answer is string => answer !== null);
    if (!prompt || !correctAnswer || incorrectAnswers.length !== 3) return [];

    const options = shuffle([correctAnswer, ...incorrectAnswers]);
    if (new Set(options).size !== options.length) return [];

    const categoryId = rawCategory ? classifyCategoryFromLabel(rawCategory) : requestedCategoryId;
    const categoryLabel =
      rawCategory ??
      (categoryId !== 'all' ? getEngagementCategoryOption(categoryId).label : undefined);

    return [
      {
        id: `quiz-${index}-${prompt.slice(0, 24)}`,
        mode: 'QUIZ_ROUND',
        text: prompt,
        options,
        answerIndex: options.indexOf(correctAnswer),
        ...(difficulty ? { difficulty } : {}),
        ...(categoryId !== 'all' ? { categoryId } : {}),
        ...(categoryLabel ? { categoryLabel } : {}),
      },
    ];
  });
}

function decodeUrl3986(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  try {
    return cleanText(decodeURIComponent(value), maxLength);
  } catch {
    return null;
  }
}

function shuffle<T>(values: readonly T[]): T[] {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    const current = result[index];
    const swap = result[swapIndex];
    if (current !== undefined && swap !== undefined) {
      result[index] = swap;
      result[swapIndex] = current;
    }
  }
  return result;
}

function cleanText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.replace(/\s+/g, ' ').trim().slice(0, maxLength);
  return cleaned.length > 0 ? cleaned : null;
}

function readRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function readArray(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : [];
}
