import {
  isBackendReaction,
  type BackendReaction,
  type CommentReactionTallyDto,
} from '../../../shared/models/voice-room.model';

export function applyReactionDelta(
  counts: Readonly<Partial<Record<BackendReaction, number>>>,
  from: BackendReaction | null,
  to: BackendReaction | null,
): Partial<Record<BackendReaction, number>> {
  const next = sanitizeReactionCounts(counts);
  if (from === to) {
    return next;
  }
  if (from) {
    const dec = Math.max(0, (next[from] ?? 0) - 1);
    if (dec > 0) {
      next[from] = dec;
    } else {
      delete next[from];
    }
  }
  if (to) {
    next[to] = (next[to] ?? 0) + 1;
  }
  return next;
}

export function sanitizeReactionCounts(
  counts: Readonly<Partial<Record<BackendReaction, number>>>,
): Partial<Record<BackendReaction, number>> {
  const clean: Partial<Record<BackendReaction, number>> = {};
  for (const [code, value] of Object.entries(counts)) {
    if (isBackendReaction(code) && typeof value === 'number' && Number.isFinite(value)) {
      const normalized = Math.floor(value);
      if (normalized > 0) {
        clean[code] = normalized;
      }
    }
  }
  return clean;
}

export function normalizeReactionTally(
  tally: CommentReactionTallyDto | undefined,
): CommentReactionTallyDto {
  if (!tally) {
    return { counts: {}, mine: null };
  }
  const counts = sanitizeReactionCounts(tally.counts);
  const mine = isBackendReaction(tally.mine) ? tally.mine : null;
  if (mine && (counts[mine] ?? 0) < 1) {
    counts[mine] = 1;
  }
  return { counts, mine };
}

export function handleReactionRowKeydown(event: KeyboardEvent): void {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  const row = event.currentTarget;
  if (!(row instanceof HTMLElement)) return;
  const items = Array.from(row.querySelectorAll<HTMLButtonElement>('[mat-menu-item]'));
  const active = document.activeElement;
  if (!(active instanceof HTMLButtonElement)) return;
  const index = items.indexOf(active);
  if (index === -1 || items.length === 0) return;

  event.preventDefault();
  event.stopPropagation();
  const next = (index + (event.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length;
  items[next]?.focus();
}
