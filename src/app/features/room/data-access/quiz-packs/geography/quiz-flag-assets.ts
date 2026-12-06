import { QUIZ_COUNTRY_CODES } from './quiz-country-codes';

const FLAG_CLASS_BY_ASSET_ID = new Map(
  QUIZ_COUNTRY_CODES.map((countryCode, index) => [
    `flag-${String(index + 1).padStart(3, '0')}`,
    `fi-${countryCode.toLowerCase()}`,
  ]),
);

export function quizFlagIconClass(assetId: string | null | undefined): string | null {
  const flagClass = assetId ? FLAG_CLASS_BY_ASSET_ID.get(assetId) : undefined;
  return flagClass ? `fi fis ${flagClass}` : null;
}
