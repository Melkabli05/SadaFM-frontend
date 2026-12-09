import { LANGUAGE_CATALOG } from '../../../core/utils/language-codes';

export const LANGUAGE_FILTER_CHIPS = [
  { value: 'all', label: 'All languages' },
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Spanish' },
  { value: 'fr', label: 'French' },
  { value: 'ar', label: 'Arabic' },
  { value: 'ja', label: 'Japanese' },
  { value: 'de', label: 'German' },
] as const;

export type RoomLangFilter = string;

export interface LanguageFilterChip {
  readonly value: RoomLangFilter;
  readonly label: string;
}

const LANGUAGE_CODES = new Set(LANGUAGE_CATALOG.map((language) => language.code));

export function parseRoomLangFilter(raw: string | null): RoomLangFilter {
  if (!raw) return 'all';
  const normalized = raw.trim().toLowerCase().split('-')[0] ?? '';
  return LANGUAGE_CODES.has(normalized) ? normalized : 'all';
}

export const ROOM_CARD_AVATAR_LIMIT = 4;

export const ROOM_DOT_BY_LANG: Readonly<Record<string, string>> = {
  en: 'dot-brand-blue',
  es: 'dot-positive',
  fr: 'dot-nb-error',
  ar: 'dot-positive',
  ja: 'dot-positive',
  de: 'dot-brand-blue',
};

export const ROOMS_SSE_IDLE_TIMEOUT_MS = 45_000;
export const ROOMS_SSE_FIRST_EVENT_TIMEOUT_MS = 25_000;
export const ROOMS_LIST_PAGE_SIZE = 100;
export const ROOMS_POLL_INTERVAL_MS = 15_000;
export const ROOMS_RECONNECT_POLL_DELAY_MS = 60_000;
export const ROOMS_RECONNECT_BASE_DELAY_MS = 1_500;
export const ROOMS_POLL_AFTER_ATTEMPTS = 3;
