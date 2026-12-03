import {
  COUNTRY_CATALOG,
  LANGUAGE_CATALOG,
  POPULAR_COUNTRY_CODES,
  POPULAR_LANGUAGE_CODES,
} from '../../../core/utils/language-codes';
import {
  indexPickerOptions,
  type IndexedPickerOption,
  type PickerOptionItem,
} from '../../../core/utils/picker-search.utils';

const POPULAR_LANG_RANK = new Map(POPULAR_LANGUAGE_CODES.map((code, idx) => [code, idx]));
const POPULAR_COUNTRY_RANK = new Map(POPULAR_COUNTRY_CODES.map((code, idx) => [code, idx]));

function safeIntlDisplayName(
  type: 'language' | 'region',
  locale: string,
  code: string,
): string | null {
  try {
    const formatted = new Intl.DisplayNames([locale], { type }).of(code);
    return formatted && formatted.toLowerCase() !== code.toLowerCase() ? formatted : null;
  } catch {
    return null;
  }
}

function resolveCurrentLocale(): string {
  if (typeof navigator !== 'undefined' && navigator.language) {
    return navigator.language;
  }
  return 'en';
}

const RTL_SCRIPT_RE = /[\u0591-\u07FF\uFB1D-\uFDFD\uFE70-\uFEFC]/;

export function buildLanguagePickerItems(
  locale = resolveCurrentLocale(),
): readonly PickerOptionItem[] {
  return LANGUAGE_CATALOG.map((entry) => {
    const localized = safeIntlDisplayName('language', locale, entry.code) ?? entry.name;
    const native =
      safeIntlDisplayName('language', entry.code, entry.code) ?? entry.nativeName ?? entry.name;
    const sublabel = native.toLowerCase() !== localized.toLowerCase() ? native : null;
    return {
      value: entry.code,
      label: localized,
      sublabel,
      sublabelLang: entry.code,
      flagCode: entry.flagCountryCode,
      rtlSublabel:
        entry.code === 'ar' ||
        entry.code === 'fa' ||
        entry.code === 'he' ||
        entry.code === 'ur' ||
        (sublabel ? RTL_SCRIPT_RE.test(sublabel) : false),
      popularRank: POPULAR_LANG_RANK.get(entry.code),
      searchTerms: [
        localized,
        entry.name,
        entry.nativeName,
        sublabel ?? '',
        entry.code,
        ...entry.aliases,
      ],
    };
  });
}

export function buildCountryPickerItems(
  locale = resolveCurrentLocale(),
): readonly PickerOptionItem[] {
  return COUNTRY_CATALOG.map((entry) => {
    const localized = safeIntlDisplayName('region', locale, entry.code) ?? entry.name;
    const native = entry.nativeName;
    const sublabel = native && native.toLowerCase() !== localized.toLowerCase() ? native : null;
    return {
      value: entry.code,
      label: localized,
      sublabel,
      sublabelLang: null,
      flagCode: entry.flagCode,
      rtlSublabel: sublabel ? RTL_SCRIPT_RE.test(sublabel) : false,
      popularRank: POPULAR_COUNTRY_RANK.get(entry.code),
      searchTerms: [
        localized,
        entry.name,
        entry.nativeName,
        entry.code,
        ...entry.aliases,
      ],
    };
  });
}

let cachedLanguageIndex: {
  readonly locale: string;
  readonly index: readonly IndexedPickerOption[];
} | null = null;

let cachedCountryIndex: {
  readonly locale: string;
  readonly index: readonly IndexedPickerOption[];
} | null = null;

export function getIndexedLanguageOptions(
  locale = resolveCurrentLocale(),
): readonly IndexedPickerOption[] {
  if (!cachedLanguageIndex || cachedLanguageIndex.locale !== locale) {
    cachedLanguageIndex = {
      locale,
      index: indexPickerOptions(buildLanguagePickerItems(locale)),
    };
  }
  return cachedLanguageIndex.index;
}

export function getIndexedCountryOptions(
  locale = resolveCurrentLocale(),
): readonly IndexedPickerOption[] {
  if (!cachedCountryIndex || cachedCountryIndex.locale !== locale) {
    cachedCountryIndex = {
      locale,
      index: indexPickerOptions(buildCountryPickerItems(locale)),
    };
  }
  return cachedCountryIndex.index;
}
