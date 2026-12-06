import type { EngagementCategoryId, QuizChainItem } from '../../utils/engagement-categories';

export type QuizPackLanguageCode = 'en' | 'fr' | 'ar';
export type QuizPackDifficulty = 'easy' | 'medium' | 'hard';
export type QuizPackSeriesId =
  | 'capital-cities'
  | 'flag-clues'
  | 'landmarks'
  | 'everyday-english'
  | 'food-around-world'
  | 'everyday-science';

export interface PrebuiltQuizPack {
  readonly id: string;
  readonly seriesId: QuizPackSeriesId;
  readonly difficulty: QuizPackDifficulty;
  readonly languageCode: QuizPackLanguageCode;
  readonly title: string;
  readonly description: string;
  readonly icon: string;
  readonly categoryId: EngagementCategoryId;
  readonly categoryLabel: string;
  readonly items: readonly QuizChainItem[];
}

export interface QuizPackQuestion {
  readonly prompt: string;
  readonly options: readonly [string, string, string, string];
  readonly answerIndex: number;
  readonly flagAssetId?: string;
}

export interface QuizPackFact {
  readonly prompt: string;
  readonly answer: string;
  readonly group?: string;
  readonly distractorExclusions?: readonly string[];
  readonly flagAssetId?: string;
}

export interface QuizPackDefinition extends Omit<PrebuiltQuizPack, 'items' | 'difficulty'> {
  readonly questions: readonly QuizPackQuestion[];
}
