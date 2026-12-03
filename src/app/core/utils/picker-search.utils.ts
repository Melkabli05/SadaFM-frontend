export interface PickerOptionItem {
  readonly value: string;
  readonly label: string;
  readonly sublabel?: string | null;
  readonly sublabelLang?: string | null;
  readonly flagCode?: string | null;
  readonly rtlSublabel?: boolean;
  readonly popularRank?: number;
  readonly searchTerms: readonly string[];
}

export interface IndexedPickerOption<T extends PickerOptionItem = PickerOptionItem> {
  readonly item: T;
  readonly normalizedCode: string;
  readonly normalizedLabel: string;
  readonly compactLabel: string;
  readonly normalizedTerms: readonly string[];
  readonly compactTerms: readonly string[];
}

export interface PickerPartition<T extends PickerOptionItem = PickerOptionItem> {
  readonly mode: 'browse' | 'search';
  readonly popular: readonly T[];
  readonly rest: readonly T[];
  readonly results: readonly T[];
  readonly totalCount: number;
}

const COMBINING_MARKS_RE = /[\u0300-\u036f\u064B-\u065F\u0670]/g;
const PUNCTUATION_RE = /['’`\-_.,/()]+/g;
const WHITESPACE_RE = /\s+/g;

export function normalizeSearchText(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .normalize('NFD')
    .replace(COMBINING_MARKS_RE, '')
    .toLowerCase()
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ı/g, 'i')
    .replace(/ß/g, 'ss')
    .replace(/ø/g, 'o')
    .replace(/æ/g, 'ae')
    .replace(/œ/g, 'oe')
    .replace(/ł/g, 'l')
    .replace(PUNCTUATION_RE, ' ')
    .replace(WHITESPACE_RE, ' ')
    .trim();
}

export function compactSearchText(normalized: string): string {
  return normalized.replace(WHITESPACE_RE, '');
}

export function indexPickerOptions<T extends PickerOptionItem>(
  items: readonly T[],
): readonly IndexedPickerOption<T>[] {
  return items.map((item) => {
    const normalizedLabel = normalizeSearchText(item.label);
    const normalizedTerms = Array.from(
      new Set(
        [item.label, item.sublabel ?? '', item.value, ...item.searchTerms]
          .map((term) => normalizeSearchText(term))
          .filter((term) => term.length > 0),
      ),
    );
    return {
      item,
      normalizedCode: normalizeSearchText(item.value),
      normalizedLabel,
      compactLabel: compactSearchText(normalizedLabel),
      normalizedTerms,
      compactTerms: normalizedTerms.map(compactSearchText),
    };
  });
}

export function scoreIndexedPickerOption<T extends PickerOptionItem>(
  entry: IndexedPickerOption<T>,
  normalizedQuery: string,
  compactQuery: string,
  queryTokens: readonly string[],
): number {
  if (!normalizedQuery) return 0;

  const popBoost = entry.item.popularRank !== undefined ? 40 : 0;

  if (entry.normalizedCode === normalizedQuery) return 1200 + popBoost;
  if (entry.normalizedLabel === normalizedQuery) return 1100 + popBoost;

  for (const term of entry.normalizedTerms) {
    if (term === normalizedQuery) return 1050 + popBoost;
  }

  if (entry.normalizedLabel.startsWith(normalizedQuery)) return 900 + popBoost;

  if (entry.normalizedLabel.includes(` ${normalizedQuery}`)) return 750 + popBoost;

  for (const term of entry.normalizedTerms) {
    if (term.startsWith(normalizedQuery) || term.includes(` ${normalizedQuery}`)) {
      return 700 + popBoost;
    }
  }

  if (
    compactQuery &&
    (entry.compactLabel.startsWith(compactQuery) || entry.compactLabel.includes(compactQuery))
  ) {
    return 650 + popBoost;
  }

  for (const compactTerm of entry.compactTerms) {
    if (compactQuery && compactTerm.includes(compactQuery)) {
      return 500 + popBoost;
    }
  }

  if (queryTokens.length > 1) {
    const allTokensMatch = queryTokens.every((token) =>
      entry.normalizedTerms.some((term) => term.includes(token)),
    );
    if (allTokensMatch) return 420 + popBoost;
  }

  for (const term of entry.normalizedTerms) {
    if (term.includes(normalizedQuery)) return 300 + popBoost;
  }

  return -1;
}

export function partitionPickerOptions<T extends PickerOptionItem>(
  indexedItems: readonly IndexedPickerOption<T>[],
  query: string,
  options?: {
    readonly browseAll?: boolean;
    readonly excludedValues?: ReadonlySet<string>;
    readonly maxSearchResults?: number;
  },
): PickerPartition<T> {
  const excluded = options?.excludedValues;
  const eligible = excluded?.size
    ? indexedItems.filter((entry) => !excluded.has(entry.item.value.toLowerCase()))
    : indexedItems;

  const normalizedQuery = normalizeSearchText(query);
  if (options?.browseAll || !normalizedQuery) {
    const popular = eligible
      .filter((entry) => entry.item.popularRank !== undefined)
      .sort((a, b) => (a.item.popularRank ?? 0) - (b.item.popularRank ?? 0))
      .map((entry) => entry.item);
    const rest = eligible
      .filter((entry) => entry.item.popularRank === undefined)
      .sort((a, b) => a.item.label.localeCompare(b.item.label))
      .map((entry) => entry.item);

    return {
      mode: 'browse',
      popular,
      rest,
      results: [],
      totalCount: popular.length + rest.length,
    };
  }

  const compactQuery = compactSearchText(normalizedQuery);
  const queryTokens = normalizedQuery.split(' ').filter(Boolean);
  const scored: { readonly item: T; readonly score: number }[] = [];

  for (const entry of eligible) {
    const score = scoreIndexedPickerOption(entry, normalizedQuery, compactQuery, queryTokens);
    if (score >= 0) {
      scored.push({ item: entry.item, score });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const popA = a.item.popularRank ?? Number.POSITIVE_INFINITY;
    const popB = b.item.popularRank ?? Number.POSITIVE_INFINITY;
    if (popA !== popB) return popA - popB;
    return a.item.label.localeCompare(b.item.label);
  });

  const limit = options?.maxSearchResults ?? 80;
  const results = scored.slice(0, limit).map((entry) => entry.item);
  return {
    mode: 'search',
    popular: [],
    rest: [],
    results,
    totalCount: scored.length,
  };
}
