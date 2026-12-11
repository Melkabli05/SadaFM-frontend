import { countries } from 'countries-list';
import { defineQuizPack, questionsFromFacts } from '../quiz-pack.factory';
import { QUIZ_COUNTRY_CODES } from './quiz-country-codes';

const capitalQuestionTemplates = [
  (country: string) => `What city is the capital of ${country}?`,
  (country: string) => `Name the capital city of ${country}.`,
  (country: string) => `Which city serves as the capital of ${country}?`,
  (country: string) => `If you visit ${country}, which city is its capital?`,
] as const;

export const capitalOverrides: Partial<Record<(typeof QUIZ_COUNTRY_CODES)[number], string>> = {
  LK: 'Sri Jayawardenepura Kotte',
  ZA: 'Pretoria',
};

const capitalPromptOverrides: Partial<Record<(typeof QUIZ_COUNTRY_CODES)[number], string>> = {
  ZA: 'Which city is South Africa’s administrative capital?',
};

export const CAPITAL_CITIES_PACK = defineQuizPack({
  id: 'capital-cities',
  seriesId: 'capital-cities',
  languageCode: 'en',
  title: 'Capital cities',
  description: 'Find the city behind the country name',
  icon: 'location_city',
  categoryId: 'geography',
  categoryLabel: 'Geography & Travel',
  questions: questionsFromFacts(
    QUIZ_COUNTRY_CODES.map((code, index) => {
      const country = countries[code];
      const promptTemplate =
        capitalQuestionTemplates[index % capitalQuestionTemplates.length] ??
        capitalQuestionTemplates[0];
      const prompt =
        capitalPromptOverrides[code] ??
        promptTemplate(country.name);

      const capital = capitalOverrides[code] ?? country.capital;
      return {
        prompt,
        answer: capital,
        explanation:
          code === 'ZA'
            ? 'Pretoria is South Africa’s administrative capital.'
            : `${capital} is the capital of ${country.name}.`,
        group: 'capitals',
      };
    }),
  ),
});
