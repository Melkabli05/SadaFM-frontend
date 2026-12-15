import type { Signal } from '@angular/core';
import type {
  EngagementSnapshot,
  EngagementMode,
} from '../../../../shared/models/voice-room.model';
import type { EngagementContentFetchOptions } from '../../data-access/engagement-content-catalog';
import type { RoomListener, RoomSpeaker } from '../../models/live-room.model';
import type { EngagementSuggestion } from '../../models/engagement-suggestion.model';
import type { QuizChainItem, WordChainItem } from '../../utils/engagement-categories';

export type EngagementStudioTab = 'warmup' | 'poll' | 'mic' | 'submit-truths';
export type SignalInput<T> = T | Signal<T>;

export interface StartActivityRequest {
  readonly onComplete?: (confirmed: boolean) => void;
  readonly type: EngagementMode;
  readonly prompt?: string;
  readonly stem?: string;
  readonly durationSeconds?: number;
  readonly speakerUserId?: string;
  readonly statements?: readonly string[];
  readonly oddIndex?: number;
  readonly options?: readonly string[];
  readonly answerIndex?: number;
  readonly explanation?: string;
  readonly answerText?: string;
  readonly oddExplanation?: string;
  readonly difficulty?: 'easy' | 'medium' | 'hard';
  readonly categoryLabel?: string;
  readonly packLabel?: string;
  readonly followUps?: readonly string[];
  readonly vocabHint?: string;
}

export interface StartQuizChainRequest {
  readonly onComplete?: (confirmed: boolean) => void;
  readonly items: readonly QuizChainItem[];
  readonly categoryLabel: string;
  readonly packId?: string;
  readonly durationSeconds?: number;
}

export interface StartWordChainRequest {
  readonly onComplete?: (confirmed: boolean) => void;
  readonly items: readonly WordChainItem[];
  readonly categoryLabel: string;
  readonly durationSeconds?: number;
}

export interface SubmitTruthsRequest {
  readonly onComplete?: (confirmed: boolean) => void;
  readonly activityId: string;
  readonly statements: readonly string[];
  readonly oddIndex: number;
  readonly oddExplanation?: string;
}

export interface OpenPollRequest {
  readonly onComplete?: (confirmed: boolean) => void;
  readonly question: string;
  readonly optionA: string;
  readonly optionB: string;
  readonly anonymous?: boolean;
  readonly hideResultsUntilClose?: boolean;
  readonly durationSeconds?: number;
}

export interface InviteToMicRequest {
  readonly userId: string;
  readonly note: string;
}

export interface RoomEngagementDialogData {
  readonly initialTab: EngagementStudioTab;
  readonly initialMode?: EngagementMode;
  readonly canModerate: SignalInput<boolean>;
  readonly isHost: SignalInput<boolean>;
  readonly isStageFull: SignalInput<boolean>;
  readonly contentSuggestions: Signal<readonly EngagementSuggestion[]>;
  readonly contentLoading: Signal<boolean>;
  readonly onLoadContent: (options?: EngagementContentFetchOptions) => void;
  readonly roomTitle?: SignalInput<string>;
  readonly roomTopic?: SignalInput<string>;
  readonly practiseLang?: SignalInput<string>;
  readonly targetLanguageCode?: SignalInput<string>;
  readonly snapshot: SignalInput<EngagementSnapshot | null>;
  readonly currentUserId?: SignalInput<string>;
  readonly listeners: SignalInput<readonly RoomListener[]>;
  readonly speakers: SignalInput<readonly RoomSpeaker[]>;
  readonly preselectedListenerId?: string;
  readonly preselectedNote?: string;
  readonly pendingSubmitActivityId?: string;
  readonly onStartActivity: (payload: StartActivityRequest) => void;
  readonly onStartQuizChain?: (payload: StartQuizChainRequest) => void;
  readonly onStartWordChain?: (payload: StartWordChainRequest) => void;
  readonly onSubmitStatements: (payload: SubmitTruthsRequest) => void;
  readonly onOpenPoll: (payload: OpenPollRequest) => void;
  readonly onToggleMicroMic: (enabled: boolean) => void;
  readonly onInviteToMic: (payload: InviteToMicRequest) => void;
  readonly onPromoteMicroMic: (userId: string) => void;
  readonly onExtendMicroMic: (userId: string) => void;
}
