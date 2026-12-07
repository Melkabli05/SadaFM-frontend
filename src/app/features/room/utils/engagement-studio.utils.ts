import type { EngagementMode } from '../../../shared/models/voice-room.model';
import { textDirection } from '../data-access/quiz-packs/quiz-pack-locale';
import type { PrebuiltQuizPack, QuizPackLanguageCode } from '../data-access/quiz-packs/quiz-pack.model';
import type {
  DifficultyFilter,
  EngagementDifficulty,
  EngagementSuggestion,
} from '../models/engagement-suggestion.model';
import {
  countByDifficulty,
  difficultyLabel,
  filterItemsByDifficulty,
  type QuizChainItem,
} from './engagement-categories';

export interface StudioQuizPackSample {
  readonly prompt: string;
  readonly flagAssetId?: string;
  readonly difficulty?: EngagementDifficulty;
  readonly dir: 'ltr' | 'rtl';
}

export interface StudioQuizPackPreview {
  readonly packId: string;
  readonly title: string;
  readonly description: string;
  readonly categoryLabel: string;
  readonly languageLabel: string;
  readonly direction: 'ltr' | 'rtl';
  readonly difficultyFilter: DifficultyFilter;
  readonly selectedQuestionCount: number;
  readonly filteredQuestionCount: number;
  readonly totalPackQuestions: number;
  readonly difficultyCounts: Readonly<Record<EngagementDifficulty, number>>;
  readonly estimatedMinutesLabel: string;
  readonly hasFlags: boolean;
  readonly samples: readonly StudioQuizPackSample[];
}

export interface StudioActivitySummary {
  readonly headline: string;
  readonly defaultsLine: string;
  readonly autoRule: string;
  readonly previewPrompt: string | null;
  readonly previewDir: 'ltr' | 'rtl';
}

const LANGUAGE_LABELS: Readonly<Record<QuizPackLanguageCode, string>> = {
  en: 'English',
  fr: 'Français',
  ar: 'العربية',
};

export function formatEstimatedPlayTime(questionCount: number, secondsPerQuestion: number): string {
  const safeCount = Math.max(1, questionCount);
  const safeSeconds = Math.max(10, secondsPerQuestion);
  const totalSeconds = safeCount * (safeSeconds + 6);
  const minutes = Math.max(1, Math.round(totalSeconds / 60));
  return `~${minutes} min`;
}

export function buildQuizPackPreview(
  pack: PrebuiltQuizPack | null,
  roundLength: number,
  durationSeconds = 15,
  sampleLimit = 3,
  difficultyFilter: DifficultyFilter = 'all',
  selectedItems: readonly QuizChainItem[] | null = null,
): StudioQuizPackPreview | null {
  if (!pack) return null;
  const totalPackQuestions = pack.items.length;
  const difficultyCounts = countByDifficulty(pack.items);
  const filteredItems = filterItemsByDifficulty(pack.items, difficultyFilter);
  const filteredQuestionCount = filteredItems.length;
  const selectedQuestionCount =
    filteredQuestionCount === 0 ? 0 : Math.min(Math.max(1, roundLength), filteredQuestionCount);
  const filteredIds = new Set(filteredItems.map(({ id }) => id));
  const sampleItems = selectedItems
    ? selectedItems.filter(({ id }) => filteredIds.has(id))
    : filteredItems;
  const samples = sampleItems.slice(0, Math.max(1, sampleLimit)).map((item: QuizChainItem) => ({
    prompt: item.prompt,
    ...(item.flagAssetId ? { flagAssetId: item.flagAssetId } : {}),
    ...(item.difficulty ? { difficulty: item.difficulty } : {}),
    dir: textDirection(item.prompt),
  }));

  return {
    packId: pack.id,
    title: pack.title,
    description: pack.description,
    categoryLabel: pack.categoryLabel,
    languageLabel: LANGUAGE_LABELS[pack.languageCode] ?? pack.languageCode.toUpperCase(),
    direction: pack.languageCode === 'ar' ? 'rtl' : 'ltr',
    difficultyFilter,
    selectedQuestionCount,
    filteredQuestionCount,
    totalPackQuestions,
    difficultyCounts,
    estimatedMinutesLabel: formatEstimatedPlayTime(Math.max(1, selectedQuestionCount), durationSeconds),
    hasFlags: filteredItems.some((item) => Boolean(item.flagAssetId)),
    samples,
  };
}

export function buildStudioActivitySummary(params: {
  readonly mode: EngagementMode;
  readonly tab: 'warmup' | 'poll' | 'mic' | 'submit-truths';
  readonly quizSource: 'packs' | 'browse';
  readonly quizCustomMode: boolean;
  readonly quizChainCount: number;
  readonly quizDurationSeconds: number;
  readonly packPreview: StudioQuizPackPreview | null;
  readonly activeQuizSuggestion: EngagementSuggestion | null;
  readonly customQuizQuestion: string;
  readonly wordCustomMode: boolean;
  readonly wordChainCount: number;
  readonly wordDurationSeconds: number;
  readonly selectedWordSuggestion: EngagementSuggestion | null;
  readonly customWordClue: string;
  readonly hotSeatPrompt: string;
  readonly hotSeatMinutes: number;
  readonly storyStem: string;
  readonly truthStatementsCount: number;
  readonly pollQuestion: string;
  readonly microMicEnabled: boolean;
}): StudioActivitySummary {
  if (params.tab === 'poll') {
    const prompt = params.pollQuestion.trim() || null;
    return {
      headline: 'Quick room poll',
      defaultsLine: '2 choices · Live vote bars',
      autoRule: 'Closes automatically once everyone votes or timer ends.',
      previewPrompt: prompt,
      previewDir: textDirection(prompt),
    };
  }

  if (params.tab === 'mic') {
    return {
      headline: '30-second mic pass',
      defaultsLine: params.microMicEnabled ? 'Open to listeners · 30s turns' : 'Invite-only turns · 30s',
      autoRule: 'Auto-tracks turn time with one-tap extend.',
      previewPrompt: null,
      previewDir: 'ltr',
    };
  }

  if (params.tab === 'submit-truths' || params.mode === 'TWO_TRUTHS') {
    return {
      headline: 'Two truths & a lie',
      defaultsLine: `${params.truthStatementsCount}/3 lines ready · 22s guess timer`,
      autoRule: 'Reveals the bluff automatically and awards points.',
      previewPrompt: null,
      previewDir: 'ltr',
    };
  }

  switch (params.mode) {
    case 'QUIZ_ROUND': {
      if (params.quizSource === 'packs' && params.packPreview) {
        const p = params.packPreview;
        const countLabel =
          p.difficultyFilter === 'all'
            ? `${p.selectedQuestionCount} of ${p.totalPackQuestions} questions`
            : `${p.selectedQuestionCount} of ${p.filteredQuestionCount} ${difficultyLabel(p.difficultyFilter).toLowerCase()} questions`;
        return {
          headline: p.title,
          defaultsLine: `${countLabel} · ${p.languageLabel} · ${params.quizDurationSeconds}s each · ${p.estimatedMinutesLabel}`,
          autoRule: 'Auto-reveals answers, advances chain, and opens final standings.',
          previewPrompt: p.samples[0]?.prompt ?? null,
          previewDir: p.direction,
        };
      }
      if (params.quizCustomMode) {
        const prompt = params.customQuizQuestion.trim() || null;
        return {
          headline: 'Custom question',
          defaultsLine: `Single round · ${params.quizDurationSeconds}s timer`,
          autoRule: 'Auto-reveals answer and scores fastest picks.',
          previewPrompt: prompt,
          previewDir: textDirection(prompt),
        };
      }
      const prompt = params.activeQuizSuggestion?.text?.trim() || null;
      const count = Math.max(1, params.quizChainCount);
      return {
        headline: count > 1 ? `${count}-question trivia chain` : 'Single trivia round',
        defaultsLine: `${count} ${count === 1 ? 'question' : 'questions'} · ${params.quizDurationSeconds}s each · ${formatEstimatedPlayTime(count, params.quizDurationSeconds)}`,
        autoRule: 'Auto-reveals answers and advances to next question.',
        previewPrompt: prompt,
        previewDir: textDirection(prompt),
      };
    }

    case 'WORD_CHALLENGE': {
      if (params.wordCustomMode) {
        const prompt = params.customWordClue.trim() || null;
        return {
          headline: 'Custom word clue',
          defaultsLine: `1 word · ${params.wordDurationSeconds}s timer`,
          autoRule: 'Reveals hints over time and awards fastest solver.',
          previewPrompt: prompt,
          previewDir: textDirection(prompt),
        };
      }
      const prompt = params.selectedWordSuggestion?.text?.trim() || null;
      const count = Math.max(1, params.wordChainCount);
      return {
        headline: count > 1 ? `${count}-word chain` : 'Single word clue',
        defaultsLine: `${count} ${count === 1 ? 'word' : 'words'} · ${params.wordDurationSeconds}s each`,
        autoRule: 'Hints unlock automatically and top solvers earn bonus points.',
        previewPrompt: prompt,
        previewDir: textDirection(prompt),
      };
    }

    case 'HOT_SEAT': {
      const prompt = params.hotSeatPrompt.trim() || null;
      return {
        headline: 'Hot seat spotlight',
        defaultsLine: `${params.hotSeatMinutes} min per turn · Auto-rotates speakers`,
        autoRule: 'Advances turns automatically when speakers finish or time runs out.',
        previewPrompt: prompt,
        previewDir: textDirection(prompt),
      };
    }

    case 'FINISH_SENTENCE': {
      const prompt = params.storyStem.trim() || null;
      return {
        headline: 'Collaborative story chain',
        defaultsLine: '5 story beats · Shared turn queue',
        autoRule: 'Rotates speakers automatically and tracks story points.',
        previewPrompt: prompt,
        previewDir: textDirection(prompt),
      };
    }
  }
}
