import type { PrebuiltQuizPack, QuizPackLanguageCode } from './quiz-pack.model';

const ARABIC_SCRIPT = /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]/u;
const COUNTRY_NAME_OVERRIDES: Partial<
  Record<Exclude<QuizPackLanguageCode, 'en'>, Readonly<Record<string, string>>>
> = {
  ar: { DK: 'الدنمارك' },
};

export function normalizeQuizPackLanguage(value: string | null | undefined): QuizPackLanguageCode {
  const language = value?.trim().toLowerCase().split(/[-_]/u)[0];
  return language === 'ar' || language === 'fr' ? language : 'en';
}

export function localizedCountryName(
  countryCode: string,
  fallback: string,
  languageCode: Exclude<QuizPackLanguageCode, 'en'>,
): string {
  const override = COUNTRY_NAME_OVERRIDES[languageCode]?.[countryCode];
  if (override) return override;

  try {
    return new Intl.DisplayNames([languageCode], { type: 'region' }).of(countryCode) || fallback;
  } catch {
    return fallback;
  }
}

export function textDirection(text: string | null | undefined): 'rtl' | 'ltr' {
  return text && ARABIC_SCRIPT.test(text) ? 'rtl' : 'ltr';
}

export function selectQuizPacksForLanguage(
  packs: readonly PrebuiltQuizPack[],
  languageCode: QuizPackLanguageCode,
): readonly PrebuiltQuizPack[] {
  if (languageCode === 'en') return packs.filter((pack) => pack.languageCode === 'en');

  const localizedSeries = new Set(
    packs.filter((pack) => pack.languageCode === languageCode).map((pack) => pack.seriesId),
  );

  return packs.filter(
    (pack) =>
      pack.languageCode === languageCode ||
      (pack.languageCode === 'en' && !localizedSeries.has(pack.seriesId)),
  );
}
