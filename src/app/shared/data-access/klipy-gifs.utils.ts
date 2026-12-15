import type { GifItem } from '../models/gif.model';

/**
 * Room targetLanguage -> KLIPY locale (ISO 3166 Alpha-2 country code, not a
 * language code). Only languages whose code is itself a country code get a
 * locale; anything else (e.g. Arabic) is omitted and KLIPY defaults.
 * Japanese maps to jp (Japan's country code).
 */
const KLIPY_LOCALE_BY_LANGUAGE: Readonly<Record<string, string>> = {
  de: 'de',
  es: 'es',
  fr: 'fr',
  it: 'it',
  ja: 'jp',
  pt: 'pt',
};

export function klipyLocaleForLanguage(language: string | null | undefined): string | null {
  if (!language) return null;
  return KLIPY_LOCALE_BY_LANGUAGE[language.toLowerCase()] ?? null;
}

interface KlipyRendition {
  readonly url: string;
  readonly width?: number;
  readonly height?: number;
}

const PREVIEW_RENDITION_PATHS: readonly (readonly [string, string])[] = [
  ['sm', 'webp'],
  ['sm', 'gif'],
  ['xs', 'webp'],
  ['xs', 'gif'],
  ['md', 'webp'],
  ['md', 'gif'],
  ['hd', 'webp'],
  ['hd', 'gif'],
];

const FEED_RENDITION_PATHS: readonly (readonly [string, string])[] = [
  ['md', 'gif'],
  ['hd', 'gif'],
  ['sm', 'gif'],
  ['md', 'webp'],
  ['hd', 'webp'],
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function toPositiveDimension(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value;
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return undefined;
}

function isHttpUrl(value: unknown): value is string {
  return typeof value === 'string' && /^https?:\/\//i.test(value.trim());
}

function parseKlipyRendition(raw: unknown): KlipyRendition | null {
  if (!isRecord(raw) || !isHttpUrl(raw['url'])) return null;
  const url = raw['url'].trim();
  const width = toPositiveDimension(raw['width']);
  const height = toPositiveDimension(raw['height']);
  return {
    url,
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined ? { height } : {}),
  };
}

function pickFirstRendition(
  file: Record<string, unknown>,
  candidates: readonly (readonly [string, string])[],
): KlipyRendition | null {
  for (const [sizeKey, formatKey] of candidates) {
    const sizeBucket = file[sizeKey];
    if (!isRecord(sizeBucket)) continue;
    const rendition = parseKlipyRendition(sizeBucket[formatKey]);
    if (rendition) return rendition;
  }
  return null;
}

function extractKlipyId(raw: Record<string, unknown>): string | null {
  const id = raw['id'];
  if (typeof id === 'string' && id.trim().length > 0) return id.trim();
  if (typeof id === 'number' && Number.isFinite(id)) return String(id);
  const slug = raw['slug'];
  if (typeof slug === 'string' && slug.trim().length > 0) return slug.trim();
  return null;
}

/** Small WebP preview for the picker grid; the medium GIF for the chat feed. */
export function toGifItem(raw: unknown): GifItem | null {
  if (!isRecord(raw)) return null;
  if (typeof raw['type'] === 'string' && raw['type'] !== 'gif') return null;
  const id = extractKlipyId(raw);
  const slug = raw['slug'];
  const providerId = typeof slug === 'string' && slug.trim() ? slug.trim() : undefined;
  if (!id) return null;
  const file = isRecord(raw['file']) ? raw['file'] : null;
  if (!file) return null;

  const preview = pickFirstRendition(file, PREVIEW_RENDITION_PATHS);
  const rendition = pickFirstRendition(file, FEED_RENDITION_PATHS);
  if (!preview?.url || !rendition?.url) return null;

  const still = pickFirstRendition(file, [
    ['sm', 'jpg'],
    ['sm', 'jpeg'],
    ['sm', 'png'],
    ['xs', 'jpg'],
    ['xs', 'jpeg'],
    ['xs', 'png'],
  ]);
  const width = rendition.width ?? preview.width;
  const height = rendition.height ?? preview.height;

  return {
    id,
    ...(providerId ? { providerId } : {}),
    previewUrl: preview.url,
    ...(still ? { stillUrl: still.url } : {}),
    url: rendition.url,
    title: typeof raw['title'] === 'string' ? raw['title'] : '',
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined ? { height } : {}),
  };
}

export function extractKlipyItems(response: unknown): readonly unknown[] {
  if (!isRecord(response)) return [];
  const outer = response['data'];
  if (Array.isArray(outer)) return outer;
  if (!isRecord(outer)) return [];
  return Array.isArray(outer['data']) ? outer['data'] : [];
}

export function parseKlipyGifResponse(response: unknown): readonly GifItem[] {
  const mapped: GifItem[] = [];
  const seenIds = new Set<string>();
  for (const item of extractKlipyItems(response)) {
    const gif = toGifItem(item);
    if (!gif || seenIds.has(gif.id)) continue;
    seenIds.add(gif.id);
    mapped.push(gif);
  }
  return mapped;
}
