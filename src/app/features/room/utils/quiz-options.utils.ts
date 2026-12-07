export function shuffleQuizOptions<T extends readonly string[]>(
  options: T,
  answerIndex: number,
): { readonly options: readonly string[]; readonly answerIndex: number } {
  const correct = options[answerIndex];
  const indices = options.map((_, i) => i);
  for (let i = indices.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i]!, indices[j]!] = [indices[j]!, indices[i]!];
  }
  const shuffled = indices.map((i) => options[i]!);
  const nextAnswer =
    correct !== undefined ? Math.max(0, shuffled.indexOf(correct)) : Math.max(0, answerIndex);
  return { options: shuffled, answerIndex: nextAnswer };
}
