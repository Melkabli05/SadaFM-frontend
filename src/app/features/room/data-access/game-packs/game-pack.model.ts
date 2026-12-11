import type { EngagementDifficulty } from '../../models/engagement-suggestion.model';
import type { EngagementCategoryId } from '../../utils/engagement-categories';
import type { QuizPackLanguageCode } from '../quiz-packs/quiz-pack.model';

export type GamePackMode =
  | 'HOT_SEAT'
  | 'WORD_CHALLENGE'
  | 'FINISH_SENTENCE'
  | 'TWO_TRUTHS'
  | 'POLL';

export interface GamePackItemBase {
  readonly id: string;
  readonly difficulty: EngagementDifficulty;
}

export interface HotSeatPackItem extends GamePackItemBase {
  readonly prompt: string;
  /** Short follow-up questions the host can ask after the first answer. */
  readonly followUps?: readonly string[];
  /** One useful word/phrase for answering, with a plain-English gloss. */
  readonly vocabHint?: string;
}

export interface WordCluePackItem extends GamePackItemBase {
  readonly clue: string;
  readonly answerText: string;
  readonly categoryLabel?: string;
}

export interface StoryChainPackItem extends GamePackItemBase {
  readonly stem: string;
}

export interface TwoTruthsPackItem extends GamePackItemBase {
  readonly label: string;
  readonly statements: readonly [string, string, string];
  readonly oddIndex: 0 | 1 | 2;
  readonly explanation?: string;
}

export interface PollPackItem extends GamePackItemBase {
  readonly label: string;
  readonly question: string;
  readonly optionA: string;
  readonly optionB: string;
}

export interface PrebuiltGamePack<
  TItem extends GamePackItemBase = GamePackItemBase,
  TMode extends GamePackMode = GamePackMode,
> {
  readonly id: string;
  readonly seriesId: string;
  readonly mode: TMode;
  readonly languageCode: QuizPackLanguageCode;
  readonly title: string;
  readonly description: string;
  readonly categoryId: EngagementCategoryId;
  readonly categoryLabel: string;
  readonly keywords: readonly string[];
  readonly items: readonly TItem[];
}

export type HotSeatGamePack = PrebuiltGamePack<HotSeatPackItem, 'HOT_SEAT'>;
export type WordClueGamePack = PrebuiltGamePack<WordCluePackItem, 'WORD_CHALLENGE'>;
export type StoryChainGamePack = PrebuiltGamePack<StoryChainPackItem, 'FINISH_SENTENCE'>;
export type TwoTruthsGamePack = PrebuiltGamePack<TwoTruthsPackItem, 'TWO_TRUTHS'>;
export type PollGamePack = PrebuiltGamePack<PollPackItem, 'POLL'>;

export type AnyGamePack =
  | HotSeatGamePack
  | WordClueGamePack
  | StoryChainGamePack
  | TwoTruthsGamePack
  | PollGamePack;
