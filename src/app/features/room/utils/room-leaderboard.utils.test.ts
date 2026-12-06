import assert from 'node:assert/strict';
import test from 'node:test';
import type { EngagementGamification } from '../../../shared/models/voice-room.model';
import {
  assignPodiumSlots,
  buildLeaderboardModeView,
  defaultLeaderboardModeForActivity,
  deriveRoomAwards,
  formatRankDisplay,
  LEADERBOARD_MODES,
  type LeaderboardParticipantRef,
} from './room-leaderboard.utils';

const PARTICIPANTS: readonly LeaderboardParticipantRef[] = [
  { id: 'u-1', name: 'Nadia' },
  { id: 'u-2', name: 'Tariq' },
  { id: 'u-3', name: 'Maya' },
  { id: 'u-4', name: 'Omar' },
];

const SAMPLE_GAMIFICATION: EngagementGamification = {
  players: [
    {
      userId: 'u-1',
      points: 240,
      quizPoints: 180,
      quizCorrectCount: 2,
      quizStreak: 2,
      quizBestStreak: 2,
      truthsPoints: 60,
      truthsSpottedCount: 1,
      truthsStreak: 1,
      truthsBluffWinsCount: 0,
      pollsVotedCount: 1,
      storyPoints: 0,
      storyLinesCount: 0,
      hotSeatTurnsCount: 1,
      wordPoints: 0,
      wordSolvesCount: 0,
      wordStreak: 0,
      wordBestStreak: 0,
      wordFastestSolveSec: null,
    },
    {
      userId: 'u-2',
      points: 240,
      quizPoints: 90,
      quizCorrectCount: 1,
      quizStreak: 1,
      quizBestStreak: 1,
      truthsPoints: 0,
      truthsSpottedCount: 0,
      truthsStreak: 0,
      truthsBluffWinsCount: 0,
      pollsVotedCount: 1,
      storyPoints: 60,
      storyLinesCount: 3,
      hotSeatTurnsCount: 0,
      wordPoints: 90,
      wordSolvesCount: 1,
      wordStreak: 1,
      wordBestStreak: 1,
      wordFastestSolveSec: 2.3,
    },
    {
      userId: 'u-3',
      points: 150,
      quizPoints: 0,
      quizCorrectCount: 0,
      quizStreak: 0,
      quizBestStreak: 0,
      truthsPoints: 110,
      truthsSpottedCount: 1,
      truthsStreak: 1,
      truthsBluffWinsCount: 2,
      pollsVotedCount: 0,
      storyPoints: 40,
      storyLinesCount: 2,
      hotSeatTurnsCount: 0,
      wordPoints: 0,
      wordSolvesCount: 0,
      wordStreak: 0,
      wordBestStreak: 0,
      wordFastestSolveSec: null,
    },
    {
      userId: 'u-4',
      points: 80,
      quizPoints: 80,
      quizCorrectCount: 1,
      quizStreak: 1,
      quizBestStreak: 1,
      truthsPoints: 0,
      truthsSpottedCount: 0,
      truthsStreak: 0,
      truthsBluffWinsCount: 0,
      pollsVotedCount: 0,
      storyPoints: 0,
      storyLinesCount: 0,
      hotSeatTurnsCount: 0,
      wordPoints: 0,
      wordSolvesCount: 0,
      wordStreak: 0,
      wordBestStreak: 0,
      wordFastestSolveSec: null,
    },
  ],
};

test('buildLeaderboardModeView applies standard competition ranking (1, 1, 3) and assigns non-overlapping podium slots', () => {
  assert.equal(LEADERBOARD_MODES.length, 5);

  const view = buildLeaderboardModeView({
    gamification: SAMPLE_GAMIFICATION,
    mode: 'overall',
    participants: PARTICIPANTS,
    currentUserId: 'u-3',
  });

  assert.equal(view.totalPlayers, 4);
  assert.deepEqual(
    view.allRankedRows.map((r) => [r.name, r.rank, r.isTied, r.tiedCount, r.points]),
    [
      ['Tariq', 1, true, 2, 240],
      ['Nadia', 1, true, 2, 240],
      ['Maya', 3, false, 1, 150],
      ['Omar', 4, false, 1, 80],
    ],
  );
  assert.equal(formatRankDisplay(1, true), '=1');
  assert.equal(formatRankDisplay(3, false), '#3');
  assert.equal(view.personalRow?.rank, 3);
  assert.equal(view.personalRow?.isYou, true);

  // Podium slots are strictly unique left / center / right even when rank 1 is tied
  assert.deepEqual(
    view.podiumSlots.map((slot) => [slot.name, slot.rank, slot.isTied, slot.visualSlot]),
    [
      ['Nadia', 1, true, 'left'],
      ['Tariq', 1, true, 'center'],
      ['Maya', 3, false, 'right'],
    ],
  );
  assert.equal(view.listRows.length, 1);
  assert.equal(view.listRows[0]?.name, 'Omar');
});

test('buildLeaderboardModeView filters per game mode with mode-specific stat subtitles', () => {
  const wordView = buildLeaderboardModeView({
    gamification: SAMPLE_GAMIFICATION,
    mode: 'word',
    participants: PARTICIPANTS,
    currentUserId: 'u-1',
  });
  assert.equal(wordView.totalPlayers, 1);
  assert.equal(wordView.podiumSlots[0]?.name, 'Tariq');
  assert.equal(wordView.podiumSlots[0]?.subtitle, '1 solved · 2.3s best');
  assert.equal(wordView.personalRow, null);

  const truthsView = buildLeaderboardModeView({
    gamification: SAMPLE_GAMIFICATION,
    mode: 'truths',
    participants: PARTICIPANTS,
    currentUserId: 'u-3',
  });
  assert.equal(truthsView.totalPlayers, 2);
  assert.equal(truthsView.podiumSlots[0]?.name, 'Maya');
  assert.equal(truthsView.podiumSlots[0]?.subtitle, '1 spotted · 2 bluffs');

  const storyView = buildLeaderboardModeView({
    gamification: SAMPLE_GAMIFICATION,
    mode: 'story',
    participants: PARTICIPANTS,
    currentUserId: 'u-1',
  });
  assert.equal(storyView.totalPlayers, 2);
  assert.equal(storyView.podiumSlots[0]?.subtitle, '3 lines');
});

test('buildLeaderboardModeView keeps sticky personal row with separator when ranked outside top 10', () => {
  const manyPlayers = Array.from({ length: 12 }, (_, idx) => ({
    userId: `p-${idx + 1}`,
    points: (12 - idx) * 10,
    quizPoints: (12 - idx) * 10,
    quizCorrectCount: 1,
    quizStreak: 1,
    quizBestStreak: 1,
    truthsPoints: 0,
    truthsSpottedCount: 0,
    truthsStreak: 0,
    truthsBluffWinsCount: 0,
    pollsVotedCount: 0,
    storyPoints: 0,
    storyLinesCount: 0,
    hotSeatTurnsCount: 0,
    wordPoints: 0,
    wordSolvesCount: 0,
    wordStreak: 0,
    wordBestStreak: 0,
    wordFastestSolveSec: null,
  }));

  const view = buildLeaderboardModeView({
    gamification: { players: manyPlayers },
    mode: 'overall',
    participants: manyPlayers.map((p) => ({ id: p.userId, name: `Player ${p.userId}` })),
    currentUserId: 'p-12',
  });

  const lastRow = view.listRows[view.listRows.length - 1];
  assert.equal(lastRow?.userId, 'p-12');
  assert.equal(lastRow?.rank, 12);
  assert.equal(lastRow?.separatorBefore, true);
  assert.equal(assignPodiumSlots([]).length, 0);
});

test('deriveRoomAwards and defaultLeaderboardModeForActivity produce accurate highlights', () => {
  const awards = deriveRoomAwards({
    gamification: SAMPLE_GAMIFICATION,
    participants: PARTICIPANTS,
    currentUserId: 'u-3',
  });

  assert.equal(awards.length, 3);
  assert.deepEqual(
    awards.map((a) => [a.id, a.winnerName, a.detail]),
    [
      ['speed-solver', 'Tariq', '2.3s'],
      ['bluff-master', 'Maya', '2 bluffs'],
      ['hot-streak', 'Nadia', '2 in a row'],
    ],
  );
  assert.equal(defaultLeaderboardModeForActivity('QUIZ_ROUND'), 'quiz');
  assert.equal(defaultLeaderboardModeForActivity('WORD_CHALLENGE'), 'word');
  assert.equal(defaultLeaderboardModeForActivity('TWO_TRUTHS'), 'truths');
  assert.equal(defaultLeaderboardModeForActivity('FINISH_SENTENCE'), 'story');
  assert.equal(defaultLeaderboardModeForActivity('HOT_SEAT', 'QUIZ_RESULTS'), 'quiz');
  assert.equal(defaultLeaderboardModeForActivity(null, 'GAME_RESULTS'), 'overall');
});
