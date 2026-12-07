export type QuizAnswerIndex = 0 | 1 | 2 | 3;

export function normalizeQuizAnswerIndex(index: number): QuizAnswerIndex {
  switch (index) {
    case 1:
      return 1;
    case 2:
      return 2;
    case 3:
      return 3;
    default:
      return 0;
  }
}

export function shuffleQuizOptions<T extends readonly string[]>(
  options: T,
  answerIndex: number,
): { readonly options: readonly string[]; readonly answerIndex: number } {
  const correct = options[answerIndex];
  const indices = options.map((_, i) => i);
  for (let i = indices.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const currentIndex = indices[i];
    const swapIndex = indices[j];
    if (currentIndex !== undefined && swapIndex !== undefined) {
      indices[i] = swapIndex;
      indices[j] = currentIndex;
    }
  }
  const shuffled = indices.flatMap((i) => {
    const option = options[i];
    return option === undefined ? [] : [option];
  });
  const nextAnswer =
    correct !== undefined ? Math.max(0, shuffled.indexOf(correct)) : Math.max(0, answerIndex);
  return { options: shuffled, answerIndex: nextAnswer };
}
