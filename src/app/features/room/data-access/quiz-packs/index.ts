import { CAPITAL_CITIES_PACK } from './geography/capital-cities';
import { CAPITAL_CITIES_AR_PACK } from './geography/capital-cities.ar';
import { CAPITAL_CITIES_FR_PACK } from './geography/capital-cities.fr';
import { FLAG_CLUES_PACK } from './geography/flag-clues';
import { FLAG_CLUES_AR_PACK } from './geography/flag-clues.ar';
import { FLAG_CLUES_FR_PACK } from './geography/flag-clues.fr';
import { LANDMARKS_PACK } from './geography/landmarks';
import { LANDMARKS_AR_PACK } from './geography/landmarks.ar';
import { LANDMARKS_FR_PACK } from './geography/landmarks.fr';
import { EVERYDAY_ENGLISH_PACK } from './language/everyday-english';
import { EVERYDAY_ENGLISH_AR_PACK } from './language/everyday-english.ar';
import { EVERYDAY_ENGLISH_FR_PACK } from './language/everyday-english.fr';
import { FOOD_AROUND_WORLD_PACK } from './food/food-around-world';
import { FOOD_AROUND_WORLD_AR_PACK } from './food/food-around-world.ar';
import { FOOD_AROUND_WORLD_FR_PACK } from './food/food-around-world.fr';
import { EVERYDAY_SCIENCE_PACK } from './science/everyday-science';
import { EVERYDAY_SCIENCE_AR_PACK } from './science/everyday-science.ar';
import { EVERYDAY_SCIENCE_FR_PACK } from './science/everyday-science.fr';
import type { PrebuiltQuizPack } from './quiz-pack.model';

export const PREBUILT_QUIZ_PACKS: readonly PrebuiltQuizPack[] = [
  CAPITAL_CITIES_PACK,
  CAPITAL_CITIES_FR_PACK,
  CAPITAL_CITIES_AR_PACK,
  FLAG_CLUES_PACK,
  FLAG_CLUES_FR_PACK,
  FLAG_CLUES_AR_PACK,
  LANDMARKS_PACK,
  LANDMARKS_FR_PACK,
  LANDMARKS_AR_PACK,
  EVERYDAY_ENGLISH_PACK,
  EVERYDAY_ENGLISH_FR_PACK,
  EVERYDAY_ENGLISH_AR_PACK,
  FOOD_AROUND_WORLD_PACK,
  FOOD_AROUND_WORLD_FR_PACK,
  FOOD_AROUND_WORLD_AR_PACK,
  EVERYDAY_SCIENCE_PACK,
  EVERYDAY_SCIENCE_FR_PACK,
  EVERYDAY_SCIENCE_AR_PACK,
];

export type {
  PrebuiltQuizPack,
  QuizPackDifficulty,
  QuizPackLanguageCode,
  QuizPackSeriesId,
} from './quiz-pack.model';
export { QuizPackRotationStorage } from './quiz-pack-rotation-storage';
export { normalizeQuizPackLanguage, selectQuizPacksForLanguage } from './quiz-pack-locale';
