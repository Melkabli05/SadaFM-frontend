import type { EngagementMode } from '../../../shared/models/voice-room.model';
import type { EngagementDifficulty } from './engagement-suggestion.model';
import type { EngagementCategoryId } from './engagement-category.model';

export type RoomTheme =
  | 'coffee_food'
  | 'travel'
  | 'culture_slang'
  | 'daily_life'
  | 'career_study'
  | 'books_language'
  | 'film_tv'
  | 'music'
  | 'technology'
  | 'science'
  | 'history'
  | 'sports'
  | 'animals'
  | 'relationships'
  | 'hobbies'
  | 'wellness'
  | 'general';

export type RoomEnergyState = 'quiet_stage' | 'crowded_audience' | 'balanced';

export interface RoomEngagementContext {
  readonly roomTitle?: string;
  readonly roomTopic?: string;
  readonly practiseLang?: string;
  readonly categoryId?: EngagementCategoryId;
  readonly speakerCount?: number;
  readonly listenerCount?: number;
  readonly microMicEnabled?: boolean;
}

export interface SmartPollPreset {
  readonly label: string;
  readonly question: string;
  readonly optionA: string;
  readonly optionB: string;
  readonly difficulty?: EngagementDifficulty;
}

export interface SmartTruthsTemplate {
  readonly label: string;
  readonly category: 'facts' | 'language';
  readonly statements: readonly [string, string, string];
  readonly oddIndex: 0 | 1 | 2;
  readonly explanation?: string;
  readonly difficulty?: EngagementDifficulty;
}

export interface SmartQuizPreset {
  readonly id: string;
  readonly label: string;
  readonly question: string;
  readonly options: readonly [string, string, string, string];
  readonly answerIndex: 0 | 1 | 2 | 3;
  readonly difficulty?: EngagementDifficulty;
}

export interface SmartWordCluePreset {
  readonly id: string;
  readonly clue: string;
  readonly answerText: string;
  readonly category: string;
  readonly difficulty?: EngagementDifficulty;
}

export interface SmartAutoPickAction {
  readonly kind: 'QUIZ_CHAIN' | 'HOT_SEAT' | 'POLL' | 'MICRO_MIC' | 'FINISH_SENTENCE';
  readonly iconKind: EngagementMode | 'POLL' | 'MIC';
  readonly label: string;
  readonly reason: string;
  readonly quizCount?: number;
  readonly categoryLabel?: string;
  readonly quizItems?: readonly SmartQuizPreset[];
  readonly prompt?: string;
  readonly stem?: string;
  readonly durationSeconds?: number;
  readonly poll?: SmartPollPreset;
}

export interface SmartSparkSuggestion {
  readonly mode: 'HOT_SEAT' | 'FINISH_SENTENCE' | 'POLL' | 'QUIZ_ROUND' | 'MICRO_MIC';
  readonly badge: string;
  readonly preview: string;
  readonly prompt?: string;
  readonly stem?: string;
  readonly durationSeconds?: number;
  readonly quizItems?: readonly SmartQuizPreset[];
  readonly categoryLabel?: string;
  readonly poll?: SmartPollPreset;
}

export interface SmartEngagementSuggestions {
  readonly theme: RoomTheme;
  readonly energyState: RoomEnergyState;
  readonly contextLabel: string;
  readonly recommendedTab: 'warmup' | 'poll';
  readonly recommendedMode: EngagementMode;
  readonly recommendedDurationMinutes: 1 | 2 | 3;
  readonly autoPick: SmartAutoPickAction;
  readonly autoPickDeck: readonly SmartAutoPickAction[];
  readonly hotSeatPrompts: readonly string[];
  readonly finishSentenceStems: readonly string[];
  readonly storyTwistStarters: readonly string[];
  readonly storyContinuations: readonly string[];
  readonly quizPresets: readonly SmartQuizPreset[];
  readonly wordCluePresets: readonly SmartWordCluePreset[];
  readonly pollPresets: readonly SmartPollPreset[];
  readonly twoTruthsTemplates: readonly SmartTruthsTemplate[];
  readonly inviteNotes: readonly string[];
  readonly smartSpark: SmartSparkSuggestion;
  readonly sparkDeck: readonly SmartSparkSuggestion[];
}
