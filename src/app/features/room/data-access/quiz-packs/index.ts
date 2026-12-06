import { CAPITAL_CITIES_PACK } from './geography/capital-cities';
import { CAPITAL_CITIES_AR_PACK } from './geography/capital-cities.ar';
import { CAPITAL_CITIES_FR_PACK } from './geography/capital-cities.fr';
import { FLAG_CLUES_PACK } from './geography/flag-clues';
import { FLAG_CLUES_AR_PACK } from './geography/flag-clues.ar';
import { FLAG_CLUES_FR_PACK } from './geography/flag-clues.fr';
import { LANDMARKS_PACK } from './geography/landmarks';
import { EVERYDAY_ENGLISH_PACK } from './language/everyday-english';
import { FOOD_AROUND_WORLD_PACK } from './food/food-around-world';
import { EVERYDAY_SCIENCE_PACK } from './science/everyday-science';
import type { PrebuiltQuizPack } from './quiz-pack.model';

export const PREBUILT_QUIZ_PACKS: readonly PrebuiltQuizPack[] = [
  CAPITAL_CITIES_PACK,
  CAPITAL_CITIES_FR_PACK,
  CAPITAL_CITIES_AR_PACK,
  FLAG_CLUES_PACK,
  FLAG_CLUES_FR_PACK,
  FLAG_CLUES_AR_PACK,
  LANDMARKS_PACK,
  EVERYDAY_ENGLISH_PACK,
  FOOD_AROUND_WORLD_PACK,
  EVERYDAY_SCIENCE_PACK,
];

export type { PrebuiltQuizPack, QuizPackLanguageCode } from './quiz-pack.model';
export { QuizPackRotationStorage } from './quiz-pack-rotation-storage';
export { normalizeQuizPackLanguage, selectQuizPacksForLanguage } from './quiz-pack-locale';
