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
