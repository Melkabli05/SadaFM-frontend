/** Preserve existing card positions on feed updates. New rooms appear at the end. */
export function stableDirectoryOrder<T extends { readonly id: string }>(
  previous: readonly T[],
  ranked: readonly T[],
): readonly T[] {
  const current = new Map(ranked.map((room) => [room.id, room]));
  const retained: T[] = [];
  for (const { id } of previous) {
    const latest = current.get(id);
    if (!latest) continue;
    retained.push(latest);
    current.delete(id);
  }
  return [...retained, ...current.values()];
}
