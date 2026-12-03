import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COUNTRY_CATALOG,
  LANGUAGE_CATALOG,
  POPULAR_COUNTRY_CODES,
  POPULAR_LANGUAGE_CODES,
} from './language-codes';
import {
  indexPickerOptions,
  normalizeSearchText,
  partitionPickerOptions,
  type PickerOptionItem,
} from './picker-search.utils';

const popularLangRank = new Map(POPULAR_LANGUAGE_CODES.map((code, idx) => [code, idx]));
const languageItems: readonly PickerOptionItem[] = LANGUAGE_CATALOG.map((entry) => ({
  value: entry.code,
  label: entry.name,
  sublabel: entry.nativeName !== entry.name ? entry.nativeName : null,
  flagCode: entry.flagCountryCode,
  popularRank: popularLangRank.get(entry.code),
  searchTerms: [entry.name, entry.nativeName, entry.code, ...entry.aliases],
}));
const indexedLanguages = indexPickerOptions(languageItems);

const popularCountryRank = new Map(POPULAR_COUNTRY_CODES.map((code, idx) => [code, idx]));
const countryItems: readonly PickerOptionItem[] = COUNTRY_CATALOG.map((entry) => ({
  value: entry.code,
  label: entry.name,
  sublabel: entry.nativeName !== entry.name ? entry.nativeName : null,
  flagCode: entry.flagCode,
  popularRank: popularCountryRank.get(entry.code),
  searchTerms: [entry.name, entry.nativeName, entry.code, ...entry.aliases],
}));
const indexedCountries = indexPickerOptions(countryItems);

test('normalizes diacritics and punctuation cleanly', () => {
  assert.equal(normalizeSearchText("Côte d’Ivoire"), 'cote d ivoire');
  assert.equal(normalizeSearchText('  Türkiye '), 'turkiye');
  assert.equal(normalizeSearchText('Français'), 'francais');
});

test('browse mode puts popular languages and countries first in exact priority order, followed by the rest alphabetically', () => {
  const langPartition = partitionPickerOptions(indexedLanguages, '');
  assert.equal(langPartition.mode, 'browse');
  assert.deepEqual(
    langPartition.popular.slice(0, 6).map((item) => item.value),
    ['en', 'es', 'fr', 'ar', 'ja', 'ko'],
  );
  assert.equal(
    langPartition.popular.length + langPartition.rest.length,
    LANGUAGE_CATALOG.length,
  );
  assert.ok(langPartition.rest[0]!.label.localeCompare(langPartition.rest[1]!.label) <= 0);

  const countryPartition = partitionPickerOptions(indexedCountries, '');
  assert.equal(countryPartition.mode, 'browse');
  assert.deepEqual(
    countryPartition.popular.slice(0, 7).map((item) => item.value),
    ['US', 'GB', 'CA', 'FR', 'ES', 'DE', 'MA'],
  );
  assert.equal(
    countryPartition.popular.length + countryPartition.rest.length,
    COUNTRY_CATALOG.length,
  );
  assert.ok(countryPartition.rest.some((item) => item.value === 'ZW'));
});

test('search handles ISO codes, diacritics, native scripts, and common aliases with exact/prefix ranking', () => {
  const esCode = partitionPickerOptions(indexedLanguages, 'es');
  assert.equal(esCode.results[0]?.value, 'es');

  const mandarin = partitionPickerOptions(indexedLanguages, 'mandarin');
  assert.equal(mandarin.results[0]?.value, 'zh');

  const farsi = partitionPickerOptions(indexedLanguages, 'farsi');
  assert.equal(farsi.results[0]?.value, 'fa');

  const arabicScript = partitionPickerOptions(indexedLanguages, 'العربية');
  assert.equal(arabicScript.results[0]?.value, 'ar');

  const usa = partitionPickerOptions(indexedCountries, 'usa');
  assert.equal(usa.results[0]?.value, 'US');

  const uk = partitionPickerOptions(indexedCountries, 'uk');
  assert.equal(uk.results[0]?.value, 'GB');

  const turkey = partitionPickerOptions(indexedCountries, 'turkey');
  assert.equal(turkey.results[0]?.value, 'TR');

  const cote = partitionPickerOptions(indexedCountries, 'cote divoire');
  assert.ok(cote.results.some((item) => item.value === 'CI'));

  const morocco = partitionPickerOptions(indexedCountries, 'maroc');
  assert.equal(morocco.results[0]?.value, 'MA');
});

test('browseAll overrides current query and excludedValues filters out already-selected codes', () => {
  const browsingWithQuery = partitionPickerOptions(indexedCountries, 'Morocco', {
    browseAll: true,
  });
  assert.equal(browsingWithQuery.mode, 'browse');
  assert.ok(browsingWithQuery.popular.length > 0);

  const excluded = partitionPickerOptions(indexedLanguages, '', {
    excludedValues: new Set(['en', 'es']),
  });
  assert.equal(
    excluded.popular.some((item) => item.value === 'en' || item.value === 'es'),
    false,
  );
});

test('country search normalizes Arabic alef variants, European scripts, and multilingual aliases', () => {
  const uaeNoHamza = partitionPickerOptions(indexedCountries, 'الامارات');
  assert.equal(uaeNoHamza.results[0]?.value, 'AE');

  const ksaArabic = partitionPickerOptions(indexedCountries, 'السعودية');
  assert.equal(ksaArabic.results[0]?.value, 'SA');

  const deutschland = partitionPickerOptions(indexedCountries, 'Deutschland');
  assert.equal(deutschland.results[0]?.value, 'DE');

  const brasil = partitionPickerOptions(indexedCountries, 'Brasil');
  assert.equal(brasil.results[0]?.value, 'BR');
});

