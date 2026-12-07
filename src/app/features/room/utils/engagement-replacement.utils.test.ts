import { describe, expect, it } from 'vitest';
import type { EngagementMode, RoomActivity } from '../../../shared/models/voice-room.model';
import { getActiveGameReplacementCopy } from './engagement-replacement.utils';

const storyLine = {
  id: 'line-1',
  userId: 'player-1',
  author: 'Player',
  text: 'A story begins.',
  points: 0,
  usedTwist: false,
  createdAt: 0,
};

function makeActivity(type: EngagementMode, overrides: Partial<RoomActivity> = {}): RoomActivity {
  return {
    id: 'activity-1',
    type,
    authorId: 'host-1',
    startedAt: 0,
    ...overrides,
  };
}

describe('getActiveGameReplacementCopy', () => {
  it('confirms quiz replacement only when votes can be cleared or a chain remains', () => {
    expect(getActiveGameReplacementCopy(makeActivity('QUIZ_ROUND'))).toBeNull();
    expect(
      getActiveGameReplacementCopy(makeActivity('QUIZ_ROUND', { counts: [1, 0] }))?.confirmLabel,
    ).toBe('Replace quiz');
    expect(
      getActiveGameReplacementCopy(
        makeActivity('QUIZ_ROUND', {
          answerIndex: 1,
          quizChain: { currentNumber: 1, totalCount: 2, remainingCount: 1, categoryLabel: 'Room' },
        }),
      )?.confirmLabel,
    ).toBe('Replace quiz');
    expect(
      getActiveGameReplacementCopy(makeActivity('QUIZ_ROUND', { answerIndex: 1, counts: [1] })),
    ).toBeNull();
  });

  it('confirms word clue replacement while unanswered or chained', () => {
    expect(getActiveGameReplacementCopy(makeActivity('WORD_CHALLENGE'))?.confirmLabel).toBe(
      'Replace word',
    );
    expect(
      getActiveGameReplacementCopy(makeActivity('WORD_CHALLENGE', { answerText: '  answer  ' })),
    ).toBeNull();
    expect(
      getActiveGameReplacementCopy(
        makeActivity('WORD_CHALLENGE', {
          answerText: 'answer',
          wordChain: { currentNumber: 1, totalCount: 2, remainingCount: 1, categoryLabel: 'Room' },
        }),
      )?.confirmLabel,
    ).toBe('Replace word');
  });

  it('confirms two truths replacement until the answer is revealed', () => {
    expect(getActiveGameReplacementCopy(makeActivity('TWO_TRUTHS'))?.confirmLabel).toBe(
      'Replace round',
    );
    expect(getActiveGameReplacementCopy(makeActivity('TWO_TRUTHS', { oddIndex: 0 }))).toBeNull();
  });

  it('confirms story replacement only when an unfinished story has lines', () => {
    expect(getActiveGameReplacementCopy(makeActivity('FINISH_SENTENCE'))).toBeNull();
    expect(
      getActiveGameReplacementCopy(makeActivity('FINISH_SENTENCE', { storyLines: [storyLine] }))
        ?.confirmLabel,
    ).toBe('Replace story');
    expect(
      getActiveGameReplacementCopy(
        makeActivity('FINISH_SENTENCE', {
          storyLines: [storyLine],
          storySummary: {
            lineCount: 1,
            targetBeats: 1,
            progressPercent: 100,
            goalReached: true,
            contributorCount: 1,
            totalPoints: 0,
            contributors: [],
          },
        }),
      ),
    ).toBeNull();
  });

  it('does not request confirmation for activities without replacement rules', () => {
    expect(getActiveGameReplacementCopy(makeActivity('HOT_SEAT'))).toBeNull();
  });
});
