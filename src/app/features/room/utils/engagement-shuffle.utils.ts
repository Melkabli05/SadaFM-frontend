export interface ShuffleHistory {
  readonly itemKeys: readonly string[];
  readonly groupKeys: readonly string[];
}

export interface RandomUnseenPick<T> {
  readonly item: T | null;
  readonly history: ShuffleHistory;
}

export interface PickRandomUnseenOptions<T> {
  readonly items: readonly T[];
  readonly keyOf: (item: T) => string;
  readonly groupOf?: (item: T) => string;
  readonly currentKey: string | null;
  readonly history: ShuffleHistory;
  readonly random?: () => number;
}

export function normalizeShuffleKey(value: string): string {
  return value
    .normalize('NFKC')
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function pickRandomUnseen<T>({
  items,
  keyOf,
  groupOf = () => 'all',
  currentKey,
  history,
  random = Math.random,
}: PickRandomUnseenOptions<T>): RandomUnseenPick<T> {
  const keyedItems = new Map<string, T>();
  for (const item of items) {
    const key = normalizeShuffleKey(keyOf(item));
    if (key) keyedItems.set(key, item);
  }

  const entries = [...keyedItems.entries()];
  if (entries.length === 0) {
    return { item: null, history: { itemKeys: [], groupKeys: [] } };
  }

  const validKeys = new Set(keyedItems.keys());
  const seenItems = new Set(
    history.itemKeys.map(normalizeShuffleKey).filter((key) => validKeys.has(key)),
  );
  const normalizedCurrentKey = currentKey ? normalizeShuffleKey(currentKey) : null;
  const currentIsAvailable = normalizedCurrentKey !== null && validKeys.has(normalizedCurrentKey);
  if (currentIsAvailable) seenItems.add(normalizedCurrentKey);

  let candidates = entries.filter(([key]) => key !== normalizedCurrentKey && !seenItems.has(key));
  const startsNewItemCycle = candidates.length === 0;
  if (startsNewItemCycle) {
    candidates = entries.filter(([key]) => key !== normalizedCurrentKey);
  }
  if (candidates.length === 0) candidates = entries;

  const groupedCandidates = new Map<string, [string, T][]>();
  for (const entry of candidates) {
    const groupKey = normalizeShuffleKey(groupOf(entry[1])) || 'all';
    const group = groupedCandidates.get(groupKey);
    if (group) group.push(entry);
    else groupedCandidates.set(groupKey, [entry]);
  }

  const validGroupKeys = new Set(groupedCandidates.keys());
  const seenGroups = new Set(
    history.groupKeys.map(normalizeShuffleKey).filter((key) => validGroupKeys.has(key)),
  );
  let availableGroups = [...groupedCandidates.keys()].filter((key) => !seenGroups.has(key));
  const startsNewGroupCycle = availableGroups.length === 0;
  if (startsNewGroupCycle) availableGroups = [...groupedCandidates.keys()];

  const selectedGroupKey = availableGroups[randomIndex(availableGroups.length, random)];
  if (selectedGroupKey === undefined) return { item: null, history };

  const groupItems = groupedCandidates.get(selectedGroupKey);
  if (!groupItems?.length) return { item: null, history };

  const selectedEntry = groupItems[randomIndex(groupItems.length, random)];
  if (!selectedEntry) return { item: null, history };
  const [selectedKey, item] = selectedEntry;

  const nextItemKeys = new Set(startsNewItemCycle ? [] : seenItems);
  if (currentIsAvailable && normalizedCurrentKey) nextItemKeys.add(normalizedCurrentKey);
  nextItemKeys.add(selectedKey);

  const nextGroupKeys = new Set(startsNewGroupCycle ? [] : seenGroups);
  nextGroupKeys.add(selectedGroupKey);

  return {
    item,
    history: { itemKeys: [...nextItemKeys], groupKeys: [...nextGroupKeys] },
  };
}

function randomIndex(length: number, random: () => number): number {
  if (length <= 1) return 0;
  const sample = random();
  if (!Number.isFinite(sample)) return 0;
  return Math.min(length - 1, Math.max(0, Math.floor(sample * length)));
}
