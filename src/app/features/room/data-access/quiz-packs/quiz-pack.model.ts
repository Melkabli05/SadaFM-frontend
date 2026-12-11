import type { EngagementDifficulty } from '../../models/engagement-suggestion.model';
import type { EngagementCategoryId, QuizChainItem } from '../../utils/engagement-categories';

export type QuizPackLanguageCode = 'en' | 'fr' | 'ar';

export interface PrebuiltQuizPack {
  readonly id: string;
  readonly seriesId: string;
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
  readonly explanation?: string;
  readonly flagAssetId?: string;
  readonly difficulty?: EngagementDifficulty;
}

export interface QuizPackFact {
  readonly prompt: string;
  readonly answer: string;
  readonly explanation?: string;
  readonly group?: string;
  readonly distractorExclusions?: readonly string[];
  readonly flagAssetId?: string;
  readonly difficulty?: EngagementDifficulty;
}

export interface QuizPackDefinition extends Omit<PrebuiltQuizPack, 'items'> {
  readonly questions: readonly QuizPackQuestion[];
}
