import type { GifItem } from '../../../shared/models/gif.model';
import { isAllowedKlipyUrl } from '../../dm/utils/dm.utils';

const maxRecent = 4;
const key = (account: string) => `sadafm:recent-dm-gifs:${account}`;

function isGif(item: unknown): item is GifItem {
  if (!item || typeof item !== 'object') return false;
  const candidate = item as Partial<GifItem>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.title === 'string' &&
    typeof candidate.url === 'string' &&
    isAllowedKlipyUrl(candidate.url) &&
    typeof candidate.previewUrl === 'string' &&
    isAllowedKlipyUrl(candidate.previewUrl) &&
    (candidate.stillUrl === undefined ||
      (typeof candidate.stillUrl === 'string' && isAllowedKlipyUrl(candidate.stillUrl)))
  );
}

export function readRecentGifs(win: Window | null, account: string): readonly GifItem[] {
  try {
    const entries: unknown = JSON.parse(win?.localStorage.getItem(key(account)) ?? '[]');
    return Array.isArray(entries) ? entries.slice(0, maxRecent).filter(isGif) : [];
  } catch {
    return [];
  }
}

export function rememberGif(
  win: Window | null,
  account: string,
  gif: GifItem,
  previous: readonly GifItem[],
): readonly GifItem[] {
  if (!isGif(gif)) return previous;
  const next = [gif, ...previous.filter((item) => item.id !== gif.id)].slice(0, maxRecent);
  try {
    win?.localStorage.setItem(key(account), JSON.stringify(next));
  } catch {
    // Search and recents in the current session still work without storage.
  }
  return next;
}
