import type { RoomActivity } from '../../../shared/models/voice-room.model';
import type { ConfirmActionDialogData } from '../models/live-room.model';

export type ActiveGameReplacementCopy = Pick<
  ConfirmActionDialogData,
  'title' | 'message' | 'confirmLabel'
>;

export function getActiveGameReplacementCopy(
  active: RoomActivity,
): ActiveGameReplacementCopy | null {
  switch (active.type) {
    case 'QUIZ_ROUND': {
      const revealed = active.answerIndex !== null && active.answerIndex !== undefined;
      const hasVotes = (active.counts ?? []).some((count) => count > 0);
      const hasRemainingChain = (active.quizChain?.remainingCount ?? 0) > 0;
      if ((!revealed && hasVotes) || hasRemainingChain) {
        return {
          title: 'Replace this quiz?',
          message: 'Starting a new game will end this quiz and clear its votes.',
          confirmLabel: 'Replace quiz',
        };
      }
      return null;
    }
    case 'WORD_CHALLENGE': {
      const solvedOrRevealed = Boolean(active.answerText?.trim());
      const hasRemainingChain = (active.wordChain?.remainingCount ?? 0) > 0;
      if (!solvedOrRevealed || hasRemainingChain) {
        return {
          title: 'Replace this word clue?',
          message: 'Starting a new game will end this word clue round.',
          confirmLabel: 'Replace word',
        };
      }
      return null;
    }
    case 'TWO_TRUTHS': {
      const revealed = active.oddIndex !== null && active.oddIndex !== undefined;
      if (!revealed) {
        return {
          title: 'Replace two truths?',
          message: 'Starting a new game will end the current Two truths round.',
          confirmLabel: 'Replace round',
        };
      }
      return null;
    }
    case 'FINISH_SENTENCE': {
      const hasLines = (active.storyLines?.length ?? 0) > 0;
      const goalReached = Boolean(active.storySummary?.goalReached);
      if (hasLines && !goalReached) {
        return {
          title: 'Replace this story?',
          message: 'Starting a new game will end the current story chain.',
          confirmLabel: 'Replace story',
        };
      }
      return null;
    }
    default:
      return null;
  }
}
