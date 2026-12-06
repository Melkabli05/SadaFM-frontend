import { CAPITAL_CITIES_PACK } from './geography/capital-cities';
import { FLAG_CLUES_PACK } from './geography/flag-clues';
import { LANDMARKS_PACK } from './geography/landmarks';
import { EVERYDAY_ENGLISH_PACK } from './language/everyday-english';
import { FOOD_AROUND_WORLD_PACK } from './food/food-around-world';
import { EVERYDAY_SCIENCE_PACK } from './science/everyday-science';
import type { PrebuiltQuizPack } from './quiz-pack.model';

export const PREBUILT_QUIZ_PACKS: readonly PrebuiltQuizPack[] = [
  CAPITAL_CITIES_PACK,
  FLAG_CLUES_PACK,
  LANDMARKS_PACK,
  EVERYDAY_ENGLISH_PACK,
  FOOD_AROUND_WORLD_PACK,
  EVERYDAY_SCIENCE_PACK,
];

export type { PrebuiltQuizPack } from './quiz-pack.model';
export { QuizPackRotationStorage } from './quiz-pack-rotation-storage';
