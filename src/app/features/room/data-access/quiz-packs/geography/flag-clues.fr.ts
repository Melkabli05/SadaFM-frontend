import { countries } from 'countries-list';
import { defineQuizPack, questionsFromFacts } from '../quiz-pack.factory';
import { localizedCountryName } from '../quiz-pack-locale';
import { QUIZ_COUNTRY_CODES } from './quiz-country-codes';

export const FLAG_CLUES_FR_PACK = defineQuizPack({
  id: 'flag-clues-fr',
  seriesId: 'flag-clues',
  languageCode: 'fr',
  title: 'Drapeaux et pays',
  description: 'Devinez le pays à partir de son drapeau',
  icon: 'flag',
  categoryId: 'geography',
  categoryLabel: 'Géographie et voyages',
  questions: questionsFromFacts(
    QUIZ_COUNTRY_CODES.map((code, index) => ({
      prompt: 'Quel pays est représenté par ce drapeau ?',
      answer: localizedCountryName(code, countries[code].name, 'fr'),
      group: 'flags',
      flagAssetId: `flag-${String(index + 1).padStart(3, '0')}`,
    })),
  ),
});
