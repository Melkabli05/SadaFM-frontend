import { countries } from 'countries-list';
import { defineQuizPack, questionsFromFacts } from '../quiz-pack.factory';
import { localizedCountryName } from '../quiz-pack-locale';
import { capitalOverrides } from './capital-cities';
import { QUIZ_COUNTRY_CODES } from './quiz-country-codes';

const prompts = [
  (country: string) => `Pays : ${country}. Quelle est sa capitale ?`,
  (country: string) => `« ${country} » : trouvez la capitale.`,
  (country: string) => `Pour « ${country} », quelle est la capitale ?`,
  (country: string) => `Quelle capitale associez-vous à « ${country} » ?`,
] as const;

const questions = QUIZ_COUNTRY_CODES.map((code, index) => {
  const country = countries[code];
  return {
    prompt: prompts[index % prompts.length]!(localizedCountryName(code, country.name, 'fr')),
    answer: capitalOverrides[code] ?? country.capital,
    group: 'capitals',
  };
});

export const CAPITAL_CITIES_FR_PACK = defineQuizPack({
  id: 'capital-cities-fr',
  seriesId: 'capital-cities',
  languageCode: 'fr',
  title: 'Capitales',
  description: 'Trouvez la capitale de chaque pays',
  icon: 'location_city',
  categoryId: 'geography',
  categoryLabel: 'Géographie et voyages',
  questions: questionsFromFacts(questions),
});
