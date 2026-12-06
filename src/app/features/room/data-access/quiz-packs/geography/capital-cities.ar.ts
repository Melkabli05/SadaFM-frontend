import { countries } from 'countries-list';
import { defineQuizPack, questionsFromFacts } from '../quiz-pack.factory';
import { localizedCountryName } from '../quiz-pack-locale';
import { capitalOverrides } from './capital-cities';
import { QUIZ_COUNTRY_CODES } from './quiz-country-codes';

const prompts = [
  (country: string) => `ما عاصمة ${country}؟`,
  (country: string) => `ما المدينة التي تُعدّ عاصمة ${country}؟`,
  (country: string) => `أي مدينة هي عاصمة ${country}؟`,
  (country: string) => `إذا زرت ${country}، فما عاصمتها؟`,
] as const;

const questions = QUIZ_COUNTRY_CODES.map((code, index) => {
  const country = countries[code];
  return {
    prompt: prompts[index % prompts.length]!(localizedCountryName(code, country.name, 'ar')),
    answer: capitalOverrides[code] ?? country.capital,
    group: 'capitals',
  };
});

export const CAPITAL_CITIES_AR_PACK = defineQuizPack({
  id: 'capital-cities-ar',
  seriesId: 'capital-cities',
  languageCode: 'ar',
  title: 'عواصم العالم',
  description: 'اختر عاصمة كل دولة',
  icon: 'location_city',
  categoryId: 'geography',
  categoryLabel: 'الجغرافيا والسفر',
  questions: questionsFromFacts(questions),
});
