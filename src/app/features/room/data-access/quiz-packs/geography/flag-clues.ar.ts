import { countries } from 'countries-list';
import { defineQuizPack, questionsFromFacts } from '../quiz-pack.factory';
import { localizedCountryName } from '../quiz-pack-locale';
import { QUIZ_COUNTRY_CODES } from './quiz-country-codes';

export const FLAG_CLUES_AR_PACK = defineQuizPack({
  id: 'flag-clues-ar',
  seriesId: 'flag-clues',
  languageCode: 'ar',
  title: 'الأعلام والدول',
  description: 'خمّن الدولة من علمها',
  icon: 'flag',
  categoryId: 'geography',
  categoryLabel: 'الجغرافيا والسفر',
  questions: questionsFromFacts(
    QUIZ_COUNTRY_CODES.map((code, index) => ({
      prompt: 'ما الدولة التي يظهرها هذا العلم؟',
      answer: localizedCountryName(code, countries[code].name, 'ar'),
      group: 'flags',
      flagAssetId: `flag-${String(index + 1).padStart(3, '0')}`,
    })),
  ),
});
