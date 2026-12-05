import type { QuizChainItem } from '../utils/engagement-categories';

export interface SavedQuizDeck {
  readonly id: string;
  readonly name: string;
  readonly categoryLabel: string;
  readonly items: readonly QuizChainItem[];
  readonly createdAt: number;
}
