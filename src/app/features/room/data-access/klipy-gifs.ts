import { httpResource } from '@angular/common/http';
import { computed, inject, Service, signal, type Signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { debounceTime } from 'rxjs';
import { IdentityStore } from '../../../core/auth/identity';
import { environment } from '../../../../environments/environment';
import type { GifItem } from '../../../shared/models/voice-room.model';

// GIF search against KLIPY (klipy.com), called directly from the browser — there is
// no backend proxy. The KLIPY key comes from the generated environment
// (NG_APP_KLIPY_API_KEY, set in Vercel) and is never hardcoded here.
// Docs: https://docs.klipy.com — search is GET api/v1/{app_key}/gifs/search,
// trending is GET api/v1/{app_key}/gifs/trending, the key is a path parameter.

const KLIPY_API_BASE = 'https://api.klipy.com/api/v1';
const KLIPY_SEARCH_PAGE_SIZE = 16;
const KLIPY_SEARCH_DEBOUNCE_MS = 350;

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
  readonly width: number;
  readonly height: number;
  readonly size?: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseKlipyRendition(raw: unknown): KlipyRendition | null {
  if (!isRecord(raw)) return null;
  const { url, width, height, size } = raw;
  if (typeof url !== 'string' || typeof width !== 'number' || typeof height !== 'number') {
    return null;
  }
  return typeof size === 'number' ? { url, width, height, size } : { url, width, height };
}

/** Small WebP preview for the picker grid; the medium GIF for the chat feed. */
function toGifItem(raw: unknown): GifItem | null {
  if (!isRecord(raw) || typeof raw['id'] !== 'string') return null;
  const file = isRecord(raw['file']) ? raw['file'] : null;
  const sm = file && isRecord(file['sm']) ? file['sm'] : null;
  const md = file && isRecord(file['md']) ? file['md'] : null;
  const preview = sm ? parseKlipyRendition(sm['webp']) : null;
  const rendition = md ? parseKlipyRendition(md['gif']) : null;
  if (!preview?.url || !rendition?.url) return null;
  return {
    id: raw['id'],
    previewUrl: preview.url,
    url: rendition.url,
    title: typeof raw['title'] === 'string' ? raw['title'] : '',
    width: rendition.width,
    height: rendition.height,
  };
}

function extractKlipyItems(response: unknown): readonly unknown[] {
  if (!isRecord(response)) return [];
  const outer = response['data'];
  if (!isRecord(outer)) return [];
  return Array.isArray(outer['data']) ? outer['data'] : [];
}

@Service()
export class KlipyGifSearch {
  private readonly apiKey = environment.klipyApiKey;
  private readonly identity = inject(IdentityStore, { optional: true });

  private readonly query = signal('');
  private readonly active = signal(false);
  private readonly localeState = signal<string | null>(null);

  private readonly debouncedQuery = toSignal(
    toObservable(this.query).pipe(debounceTime(KLIPY_SEARCH_DEBOUNCE_MS)),
    { initialValue: '' },
  );

  private readonly searchResource = httpResource<readonly GifItem[]>(() => {
    // Nothing is fetched until the picker is opened (search() is called).
    if (!this.active()) return undefined;
    const apiKey = this.apiKey;
    if (!apiKey || apiKey.startsWith('YOUR_')) return undefined;
    const query = this.debouncedQuery().trim();
    const endpoint = query ? 'gifs/search' : 'gifs/trending';
    const params: Record<string, string> = {
      per_page: String(KLIPY_SEARCH_PAGE_SIZE),
      content_filter: 'medium',
    };
    if (query) params['q'] = query;
    // Opaque internal SadaFM user id — never the Auth0 sub.
    const customerId = this.identity?.userId();
    if (customerId) params['customer_id'] = customerId;
    const locale = this.localeState();
    if (locale) params['locale'] = locale;
    return {
      url: `${KLIPY_API_BASE}/${encodeURIComponent(apiKey)}/${endpoint}`,
      params,
    };
  }, {
    parse: (response: unknown) => {
      const mapped: GifItem[] = [];
      for (const item of extractKlipyItems(response)) {
        const gif = toGifItem(item);
        if (gif) mapped.push(gif);
      }
      return mapped;
    },
  });

  readonly results: Signal<readonly GifItem[]> = computed(
    () => this.searchResource.value() ?? [],
  );
  readonly loading: Signal<boolean> = computed(() => this.searchResource.isLoading());

  /** Starts (or re-runs) a search; an empty query shows trending GIFs. */
  search(query: string): void {
    this.active.set(true);
    this.query.set(query);
  }

  /** KLIPY locale for the current room; null means KLIPY's default. */
  setLocale(locale: string | null): void {
    this.localeState.set(locale);
  }
}
