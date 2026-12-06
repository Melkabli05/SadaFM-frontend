import type { EngagementCategoryId, QuizChainItem } from '../../utils/engagement-categories';

export interface PrebuiltQuizPack {
  readonly id: string;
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
}

export interface QuizPackDefinition extends Omit<PrebuiltQuizPack, 'items'> {
  readonly questions: readonly QuizPackQuestion[];
}
