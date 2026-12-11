import { countries } from 'countries-list';
import { defineQuizPack, questionsFromFacts } from '../quiz-pack.factory';
import { QUIZ_COUNTRY_CODES } from './quiz-country-codes';

// Country names that take the definite article in running text.
const countryDisplayNames: Partial<Record<(typeof QUIZ_COUNTRY_CODES)[number], string>> = {
  US: 'the United States',
  GB: 'the United Kingdom',
  NL: 'the Netherlands',
  AE: 'the United Arab Emirates',
  PH: 'the Philippines',
};

export const FLAG_CLUES_PACK = defineQuizPack({
  id: 'flag-clues',
  seriesId: 'flag-clues',
  languageCode: 'en',
  title: 'Flags & countries',
  description: 'Name the country from its flag',
  icon: 'flag',
  categoryId: 'geography',
  categoryLabel: 'Geography & Travel',
  questions: questionsFromFacts(
    QUIZ_COUNTRY_CODES.map((code, index) => ({
      prompt: 'Which country’s flag is this?',
      answer: countries[code].name,
      explanation: `That is the flag of ${countryDisplayNames[code] ?? countries[code].name}.`,
      group: 'flags',
      flagAssetId: `flag-${String(index + 1).padStart(3, '0')}`,
    })),
  ),
});
