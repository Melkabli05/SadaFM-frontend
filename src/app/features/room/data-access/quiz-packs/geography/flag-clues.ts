import { countries } from 'countries-list';
import { defineQuizPack, questionsFromFacts } from '../quiz-pack.factory';
import { QUIZ_COUNTRY_CODES } from './quiz-country-codes';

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
      prompt: 'Which country is shown by this flag?',
      answer: countries[code].name,
      explanation: `That is the flag of ${countries[code].name}.`,
      group: 'flags',
      flagAssetId: `flag-${String(index + 1).padStart(3, '0')}`,
    })),
  ),
});
