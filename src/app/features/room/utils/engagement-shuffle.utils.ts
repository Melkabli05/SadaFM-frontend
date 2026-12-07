export interface RandomUnseenPick<T> {
  readonly item: T | null;
  readonly recentKeys: readonly string[];
}

export function pickRandomUnseen<T>(
  items: readonly T[],
  keyOf: (item: T) => string,
  currentKey: string | null,
  recentKeys: readonly string[],
  random: () => number = Math.random,
): RandomUnseenPick<T> {
  const keyedItems = new Map<string, T>();
  for (const item of items) {
    const key = keyOf(item).trim();
    if (key) keyedItems.set(key, item);
  }

  const entries = [...keyedItems.entries()];
  if (entries.length === 0) return { item: null, recentKeys: [] };

  const validKeys = new Set(keyedItems.keys());
  const seen = new Set(recentKeys.filter((key) => validKeys.has(key)));
  const currentIsAvailable = currentKey !== null && validKeys.has(currentKey);
  if (currentIsAvailable) seen.add(currentKey);

  let candidates = entries.filter(([key]) => key !== currentKey && !seen.has(key));
  const startsNewCycle = candidates.length === 0;
  if (startsNewCycle) {
    candidates = entries.filter(([key]) => key !== currentKey);
  }
  if (candidates.length === 0) candidates = entries;

  const index = Math.min(candidates.length - 1, Math.floor(random() * candidates.length));
  const [selectedKey, item] = candidates[index]!;
  const nextRecentKeys = new Set(startsNewCycle ? [] : seen);
  if (currentIsAvailable) nextRecentKeys.add(currentKey);
  nextRecentKeys.add(selectedKey);

  return { item, recentKeys: [...nextRecentKeys] };
}
