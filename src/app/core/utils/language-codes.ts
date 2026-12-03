import { countries, getEmojiFlag, languages, TCountryCode, TLanguageCode } from 'countries-list';

export type RoomLangChipKey = 'all' | 'es' | 'en' | 'fr' | 'ar' | 'ja' | 'de';

export interface LanguageCatalogEntry {
  readonly code: string;
  readonly name: string;
  readonly nativeName: string;
  readonly aliases: readonly string[];
  readonly flag: string;
  readonly flagCountryCode: string | null;
}

export interface CountryCatalogEntry {
  readonly code: string;
  readonly name: string;
  readonly nativeName: string;
  readonly aliases: readonly string[];
  readonly flagCode: string;
}

export const POPULAR_LANGUAGE_CODES: readonly string[] = [
  'en',
  'es',
  'fr',
  'ar',
  'ja',
  'ko',
  'de',
  'pt',
  'it',
  'zh',
  'tr',
  'ru',
  'hi',
  'nl',
  'id',
  'pl',
];

export const POPULAR_COUNTRY_CODES: readonly string[] = [
  'US',
  'GB',
  'CA',
  'FR',
  'ES',
  'DE',
  'MA',
  'EG',
  'SA',
  'AE',
  'JP',
  'KR',
  'BR',
  'IT',
  'TR',
  'IN',
  'AU',
  'MX',
  'NL',
  'PT',
  'DZ',
  'TN',
  'ID',
  'PL',
  'CN',
];

const POPULAR_LANGUAGE_SET = new Set(POPULAR_LANGUAGE_CODES);
const POPULAR_COUNTRY_SET = new Set(POPULAR_COUNTRY_CODES);

const PRIMARY_COUNTRY_FOR_LANGUAGE: Readonly<Record<string, TCountryCode>> = {
  en: 'GB',
  es: 'ES',
  fr: 'FR',
  ar: 'SA',
  ja: 'JP',
  de: 'DE',
  pt: 'BR',
  ko: 'KR',
  zh: 'CN',
  it: 'IT',
  tr: 'TR',
  ru: 'RU',
  hi: 'IN',
  nl: 'NL',
  id: 'ID',
  pl: 'PL',
};

const LANGUAGE_SEARCH_ALIASES: Readonly<Record<string, readonly string[]>> = {
  ar: ['darija', 'maghrebi', 'fusha', 'عربي'],
  bn: ['bangla'],
  de: ['deutsch', 'allemand', 'alemania'],
  el: ['hellenic', 'ellinika'],
  en: ['anglais', 'ingles'],
  es: ['castilian', 'castellano', 'espagnol'],
  fa: ['farsi', 'iranian', 'persian'],
  fr: ['francais', 'frances'],
  he: ['ivrit'],
  id: ['bahasa', 'bahasa indonesia'],
  ja: ['nihongo', 'nippon', 'japonais'],
  ko: ['hangul', 'hangeul', 'coreen'],
  ms: ['bahasa melayu', 'malaysian'],
  nl: ['flemish', 'vlaams', 'nederlands', 'hollands'],
  no: ['norsk', 'bokmal', 'nynorsk'],
  pt: ['brazilian', 'portugais', 'brasileiro'],
  ru: ['russe', 'russkiy'],
  sw: ['kiswahili'],
  tl: ['filipino'],
  tr: ['turkiye', 'turkce'],
  zh: ['mandarin', 'cantonese', 'putonghua', 'chinois'],
};

const COUNTRY_SEARCH_ALIASES: Readonly<Record<string, readonly string[]>> = {
  AE: ['uae', 'emirates', 'dubai', 'abu dhabi', 'الامارات'],
  AT: ['osterreich', 'autriche'],
  AU: ['oz', 'aussie', 'australie'],
  BE: ['belgique', 'belgie', 'belgica'],
  BR: ['brasil', 'bresil'],
  CD: ['drc', 'dr congo', 'congo kinshasa'],
  CH: ['suisse', 'schweiz', 'svizzera', 'suiza'],
  CI: ['ivory coast', 'cote divoire'],
  CN: ['prc', 'mainland china', 'chine', 'zhongguo'],
  CZ: ['czech republic', 'czechia'],
  DE: ['deutschland', 'allemagne', 'alemania', 'alemanha'],
  DK: ['danmark', 'danemark', 'dinamarca'],
  DZ: ['algerie', 'aljazair', 'dzayer', 'argelia'],
  EG: ['misr', 'masr', 'egypte', 'egipto'],
  ES: ['espana', 'espagne', 'espanha'],
  FI: ['suomi', 'finlande', 'finlandia'],
  FR: ['republique francaise', 'francia'],
  GB: [
    'uk',
    'united kingdom',
    'britain',
    'great britain',
    'england',
    'scotland',
    'wales',
    'northern ireland',
    'royaume uni',
    'reino unido',
  ],
  GR: ['hellas', 'grece', 'grecia'],
  IE: ['eire', 'irlande', 'irlanda'],
  IN: ['bharat', 'inde'],
  IQ: ['irak'],
  IT: ['italia', 'italie'],
  JO: ['jordanie', 'الاردن'],
  JP: ['nippon', 'nihon', 'japon'],
  KP: ['north korea', 'dprk'],
  KR: ['korea', 'south korea', 'rok', 'coree', 'corea del sur'],
  LB: ['liban', 'libano'],
  MA: ['maroc', 'marruecos', 'maghrib', 'al maghrib'],
  MX: ['mejico', 'mexique'],
  NL: ['holland', 'nederland', 'pays bas', 'paises bajos'],
  NO: ['norge', 'norvege', 'noruega'],
  NZ: ['aotearoa', 'nouvelle zelande', 'nueva zelanda'],
  PH: ['pilipinas', 'filipinas'],
  PL: ['polska', 'pologne', 'polonia'],
  PS: ['palestine', 'palestina'],
  PT: ['portugal'],
  RU: ['russia', 'russian federation', 'russie', 'rusia'],
  SA: ['ksa', 'saudi', 'saudi arabia', 'arabie saoudite', 'السعودية'],
  SE: ['sverige', 'suede', 'suecia'],
  SY: ['syrie', 'سوريا'],
  TN: ['tunisie', 'tunes', 'tunez'],
  TR: ['turkey', 'turkiye', 'turquie', 'turquia'],
  TW: ['taiwan', 'roc'],
  UA: ['ukrayina', 'ucrania'],
  US: ['usa', 'us', 'america', 'united states of america', 'etats unis', 'estados unidos'],
  VA: ['vatican', 'holy see'],
  ZA: ['south africa', 'rsa', 'afrique du sud', 'sudafrica'],
};

const FIRST_COUNTRY_BY_LANG = new Map<string, TCountryCode>();
const countryEntries: CountryCatalogEntry[] = [];

for (const [code, data] of Object.entries(countries) as [
  TCountryCode,
  (typeof countries)[TCountryCode] & { readonly alias?: readonly string[] },
][]) {
  if (code === 'EH') continue;
  const aliases = [...(data.alias ?? []), ...(COUNTRY_SEARCH_ALIASES[code] ?? [])];
  countryEntries.push({
    code,
    name: data.name,
    nativeName: data.native,
    aliases,
    flagCode: code === 'AC' || code === 'TA' ? 'sh' : code.toLowerCase(),
  });
  for (const lang of data.languages) {
    if (!FIRST_COUNTRY_BY_LANG.has(lang)) FIRST_COUNTRY_BY_LANG.set(lang, code);
  }
}

export const COUNTRY_CATALOG: readonly CountryCatalogEntry[] = countryEntries.sort((a, b) =>
  a.name.localeCompare(b.name),
);

export const LANGUAGE_CATALOG: readonly LanguageCatalogEntry[] = (
  Object.entries(languages) as [TLanguageCode, (typeof languages)[TLanguageCode]][]
)
  .map(([code, data]) => {
    const countryCode =
      PRIMARY_COUNTRY_FOR_LANGUAGE[code] ?? FIRST_COUNTRY_BY_LANG.get(code) ?? null;
    return {
      code,
      name: data.name,
      nativeName: data.native,
      aliases: LANGUAGE_SEARCH_ALIASES[code] ?? [],
      flag: countryCode ? getEmojiFlag(countryCode) : '🌐',
      flagCountryCode: countryCode ? countryCode.toLowerCase() : null,
    };
  })
  .sort((a, b) => a.name.localeCompare(b.name));

const LANG_BY_CODE = new Map(LANGUAGE_CATALOG.map((e) => [e.code.toLowerCase(), e]));
const COUNTRY_BY_CODE = new Map(COUNTRY_CATALOG.map((e) => [e.code, e]));

export const POPULAR_LANGUAGES: readonly LanguageCatalogEntry[] = POPULAR_LANGUAGE_CODES.map(
  (code) => LANG_BY_CODE.get(code),
).filter((entry): entry is LanguageCatalogEntry => entry !== undefined);

export const OTHER_LANGUAGES: readonly LanguageCatalogEntry[] = LANGUAGE_CATALOG.filter(
  (entry) => !POPULAR_LANGUAGE_SET.has(entry.code),
);

export const POPULAR_COUNTRIES: readonly CountryCatalogEntry[] = POPULAR_COUNTRY_CODES.map(
  (code) => COUNTRY_BY_CODE.get(code),
).filter((entry): entry is CountryCatalogEntry => entry !== undefined);

export const OTHER_COUNTRIES: readonly CountryCatalogEntry[] = COUNTRY_CATALOG.filter(
  (entry) => !POPULAR_COUNTRY_SET.has(entry.code),
);

function findLanguage(code: string | null | undefined): LanguageCatalogEntry | null {
  const baseCode = code?.trim().split('-')[0]?.toLowerCase() ?? '';
  return baseCode ? (LANG_BY_CODE.get(baseCode) ?? null) : null;
}

export function languageNameFor(code: string | null | undefined): string {
  return findLanguage(code)?.name ?? (code?.trim() || 'English');
}

export function languageFlagFor(code: string | null | undefined): string {
  return findLanguage(code)?.flag ?? '🌐';
}

export function languageLabelFor(code: string | null | undefined): string {
  return `${languageFlagFor(code)} ${languageNameFor(code)}`;
}

export function countryNameFor(code: string | null | undefined): string {
  const upper = code?.trim().toUpperCase();
  if (!upper) return '';
  const normalized = upper === 'EH' ? 'MA' : upper;
  return COUNTRY_BY_CODE.get(normalized)?.name ?? normalized;
}
