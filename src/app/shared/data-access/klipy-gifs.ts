import { httpResource } from '@angular/common/http';
import { computed, inject, Service, signal, type Signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { debounceTime } from 'rxjs';
import { IdentityStore } from '../../core/auth/identity';
import { environment } from '../../../environments/environment';
import type { GifItem } from '../models/gif.model';
import { parseKlipyGifResponse } from './klipy-gifs.utils';

export { klipyLocaleForLanguage } from './klipy-gifs.utils';

// GIF search against KLIPY (klipy.com), called directly from the browser — there is
// no backend proxy. The KLIPY key comes from the generated environment
// (NG_APP_KLIPY_API_KEY, set in Vercel) and is never hardcoded here.
// Docs: https://docs.klipy.com — search is GET api/v1/{app_key}/gifs/search,
// trending is GET api/v1/{app_key}/gifs/trending, the key is a path parameter.

const KLIPY_API_BASE = 'https://api.klipy.com/api/v1';
const KLIPY_SEARCH_PAGE_SIZE = 32;
const KLIPY_SEARCH_DEBOUNCE_MS = 350;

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

  private readonly searchResource = httpResource<readonly GifItem[]>(
    () => {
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
    },
    {
      parse: (response: unknown) => parseKlipyGifResponse(response),
    },
  );

  readonly results: Signal<readonly GifItem[]> = computed(() =>
    this.searchResource.hasValue() ? this.searchResource.value() : [],
  );
  readonly loading: Signal<boolean> = computed(
    () =>
      this.searchResource.isLoading() || (this.active() && this.query() !== this.debouncedQuery()),
  );
  readonly error: Signal<boolean> = computed(() => Boolean(this.searchResource.error()));

  /** Starts (or re-runs) a search; an empty query shows trending GIFs. */
  search(query: string): void {
    if (this.active() && this.query() === query && this.searchResource.error()) {
      this.searchResource.reload();
      return;
    }
    this.active.set(true);
    this.query.set(query);
  }

  /** KLIPY locale for the current room; null means KLIPY's default. */
  setLocale(locale: string | null): void {
    this.localeState.set(locale);
  }
}
