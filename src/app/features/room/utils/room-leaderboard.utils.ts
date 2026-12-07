import type {
  EngagementGamification,
  EngagementMode,
  EngagementPlayerStats,
} from '../../../shared/models/voice-room.model';

export type LeaderboardModeId = 'overall' | 'quiz' | 'word' | 'truths' | 'story';

export interface LeaderboardModeMeta {
  readonly id: LeaderboardModeId;
  readonly label: string;
  readonly emptyMessage: string;
  readonly icon: string;
}

export const DEFAULT_LEADERBOARD_MODE: LeaderboardModeMeta = {
  id: 'overall',
  label: 'Overall',
  emptyMessage: 'No points earned yet. Play any room game to get on the board.',
  icon: 'emoji_events',
};

export const LEADERBOARD_MODES: readonly LeaderboardModeMeta[] = [
  DEFAULT_LEADERBOARD_MODE,
  {
    id: 'quiz',
    label: 'Quiz',
    emptyMessage: 'No quiz points yet. Start a Quick quiz round to compete.',
    icon: 'quiz',
  },
  {
    id: 'word',
    label: 'Word',
    emptyMessage: 'No word clues solved yet. Crack a Word clue to rank here.',
    icon: 'lightbulb',
  },
  {
    id: 'truths',
    label: 'Truths',
    emptyMessage: 'No Two truths points yet. Spot a bluff or fool the room.',
    icon: 'psychology',
  },
  {
    id: 'story',
    label: 'Story',
    emptyMessage: 'No story points yet. Add lines or twists in Story chain.',
    icon: 'edit_note',
  },
];

export interface LeaderboardParticipantRef {
  readonly id: string;
  readonly name: string;
  readonly initial?: string;
  readonly avatarUrl?: string | null;
}

export interface RankedLeaderboardRow {
  readonly userId: string;
  readonly rank: number;
  readonly isTied: boolean;
  readonly tiedCount: number;
  readonly points: number;
  readonly name: string;
  readonly initial: string;
  readonly avatarUrl: string | null;
  readonly subtitle: string | null;
  readonly isYou: boolean;
  readonly separatorBefore: boolean;
}

export function formatRankDisplay(rank: number, isTied: boolean): string {
  return isTied ? `=${rank}` : `#${rank}`;
}

export interface PodiumSlotRow extends RankedLeaderboardRow {
  readonly visualSlot: 'left' | 'center' | 'right';
}

export interface LeaderboardAward {
  readonly id: 'speed-solver' | 'bluff-master' | 'storyteller' | 'hot-streak';
  readonly title: string;
  readonly winnerName: string;
  readonly isYou: boolean;
  readonly detail: string;
  readonly icon: string;
}

export interface LeaderboardModeView {
  readonly mode: LeaderboardModeId;
  readonly totalPlayers: number;
  readonly personalRow: RankedLeaderboardRow | null;
  readonly podiumSlots: readonly PodiumSlotRow[];
  readonly listRows: readonly RankedLeaderboardRow[];
  readonly allRankedRows: readonly RankedLeaderboardRow[];
}

export function defaultLeaderboardModeForActivity(
  mode: EngagementMode | null | undefined,
  presentation?: 'QUIZ_RESULTS' | 'GAME_RESULTS' | 'LIVE',
): LeaderboardModeId {
  if (presentation === 'QUIZ_RESULTS' || mode === 'QUIZ_ROUND') return 'quiz';
  if (mode === 'WORD_CHALLENGE') return 'word';
  if (mode === 'TWO_TRUTHS') return 'truths';
  if (mode === 'FINISH_SENTENCE') return 'story';
  return 'overall';
}

function participantMap(
  participants: readonly LeaderboardParticipantRef[],
): ReadonlyMap<string, LeaderboardParticipantRef> {
  return new Map(participants.map((p) => [p.id, p]));
}

function resolveDisplay(
  userId: string,
  map: ReadonlyMap<string, LeaderboardParticipantRef>,
  currentUserId: string,
): {
  readonly name: string;
  readonly initial: string;
  readonly avatarUrl: string | null;
  readonly isYou: boolean;
} {
  const isYou = Boolean(currentUserId && userId === currentUserId);
  const found = map.get(userId);
  const name = found?.name?.trim() || (isYou ? 'You' : 'Player');
  const initial = found?.initial?.trim() || name.charAt(0).toUpperCase() || 'P';
  return { name, initial, avatarUrl: found?.avatarUrl ?? null, isYou };
}

function formatOverallSubtitle(player: EngagementPlayerStats): string | null {
  const parts: string[] = [];
  if (player.quizCorrectCount > 0) {
    parts.push(`${player.quizCorrectCount} quiz`);
  }
  if (player.wordSolvesCount > 0) {
    parts.push(`${player.wordSolvesCount} word`);
  }
  const truthsWins = player.truthsSpottedCount + player.truthsBluffWinsCount;
  if (truthsWins > 0) {
    parts.push(`${truthsWins} ${truthsWins === 1 ? 'truth' : 'truths'}`);
  }
  if (player.storyLinesCount > 0) {
    parts.push(`${player.storyLinesCount} ${player.storyLinesCount === 1 ? 'line' : 'lines'}`);
  }
  if (parts.length === 0 && player.hotSeatTurnsCount > 0) {
    parts.push(`${player.hotSeatTurnsCount} ${player.hotSeatTurnsCount === 1 ? 'turn' : 'turns'}`);
  }
  if (parts.length === 0 && player.pollsVotedCount > 0) {
    parts.push(`${player.pollsVotedCount} ${player.pollsVotedCount === 1 ? 'poll' : 'polls'}`);
  }
  return parts.length > 0 ? parts.slice(0, 2).join(' · ') : null;
}

function formatModeSubtitle(
  player: EngagementPlayerStats | null,
  mode: LeaderboardModeId,
): string | null {
  if (!player) return null;
  switch (mode) {
    case 'overall':
      return formatOverallSubtitle(player);
    case 'quiz': {
      const parts: string[] = [];
      if (player.quizCorrectCount > 0) parts.push(`${player.quizCorrectCount} right`);
      if (player.quizBestStreak > 1) parts.push(`${player.quizBestStreak} streak`);
      return parts.length > 0 ? parts.join(' · ') : 'Played · 0 right';
    }
    case 'word': {
      const parts: string[] = [];
      if (player.wordSolvesCount > 0) parts.push(`${player.wordSolvesCount} solved`);
      if (player.wordFastestSolveSec != null && player.wordFastestSolveSec > 0) {
        parts.push(`${Number(player.wordFastestSolveSec.toFixed(1))}s best`);
      } else if (player.wordBestStreak > 1) {
        parts.push(`${player.wordBestStreak} streak`);
      }
      return parts.length > 0 ? parts.join(' · ') : 'Played · 0 solved';
    }
    case 'truths': {
      const parts: string[] = [];
      if (player.truthsSpottedCount > 0) parts.push(`${player.truthsSpottedCount} spotted`);
      if (player.truthsBluffWinsCount > 0) {
        parts.push(
          `${player.truthsBluffWinsCount} ${player.truthsBluffWinsCount === 1 ? 'bluff' : 'bluffs'}`,
        );
      }
      return parts.length > 0 ? parts.join(' · ') : 'Played';
    }
    case 'story': {
      if (player.storyLinesCount <= 0) return 'Played';
      return `${player.storyLinesCount} ${player.storyLinesCount === 1 ? 'line' : 'lines'}`;
    }
  }
}

interface RawModeCandidate {
  readonly userId: string;
  readonly points: number;
  readonly rank?: number | null;
  readonly secondarySort: number;
  readonly tertiarySort: number;
  readonly player: EngagementPlayerStats | null;
}

function candidatesForMode(
  gamification: EngagementGamification | null | undefined,
  mode: LeaderboardModeId,
): readonly RawModeCandidate[] {
  if (!gamification) return [];
  const players = gamification.players ?? [];

  if (mode === 'overall') {
    const playerById = new Map(players.map((p) => [p.userId, p]));
    const leaderboardEntries = gamification.leaderboard ?? [];

    if (leaderboardEntries.length > 0) {
      return leaderboardEntries.map((entry) => ({
        userId: entry.userId,
        points: entry.points,
        rank: entry.rank,
        secondarySort: 0,
        tertiarySort: 0,
        player: playerById.get(entry.userId) ?? null,
      }));
    }

    if (players.length > 0) {
      return players
        .filter(
          (p) =>
            p.points > 0 ||
            (p.quizRoundsPlayed ?? 0) > 0 ||
            (p.truthsRoundsPlayed ?? 0) > 0 ||
            (p.wordChallengesPlayed ?? 0) > 0 ||
            p.storyLinesCount > 0 ||
            p.hotSeatTurnsCount > 0 ||
            p.pollsVotedCount > 0,
        )
        .map((p) => ({
          userId: p.userId,
          points: p.points,
          secondarySort:
            p.quizCorrectCount + p.wordSolvesCount + p.truthsSpottedCount + p.storyLinesCount,
          tertiarySort: Math.max(p.quizBestStreak, p.wordBestStreak, p.truthsStreak),
          player: p,
        }));
    }

    return [];
  }

  return players
    .map((p): RawModeCandidate | null => {
      switch (mode) {
        case 'quiz':
          return p.quizPoints > 0 || (p.quizRoundsPlayed ?? 0) > 0
            ? {
                userId: p.userId,
                points: p.quizPoints,
                secondarySort: p.quizCorrectCount,
                tertiarySort: p.quizBestStreak,
                player: p,
              }
            : null;
        case 'word':
          return p.wordPoints > 0 || (p.wordChallengesPlayed ?? 0) > 0
            ? {
                userId: p.userId,
                points: p.wordPoints,
                secondarySort: p.wordSolvesCount,
                tertiarySort: p.wordFastestSolveSec ? -p.wordFastestSolveSec : 0,
                player: p,
              }
            : null;
        case 'truths':
          return p.truthsPoints > 0 || (p.truthsRoundsPlayed ?? 0) > 0
            ? {
                userId: p.userId,
                points: p.truthsPoints,
                secondarySort: p.truthsSpottedCount + p.truthsBluffWinsCount,
                tertiarySort: p.truthsStreak,
                player: p,
              }
            : null;
        case 'story':
          return p.storyPoints > 0 || p.storyLinesCount > 0
            ? {
                userId: p.userId,
                points: p.storyPoints,
                secondarySort: p.storyLinesCount,
                tertiarySort: 0,
                player: p,
              }
            : null;
      }
    })
    .filter((item): item is RawModeCandidate => item !== null);
}

function serverRank(player: EngagementPlayerStats | null, mode: LeaderboardModeId): number | null {
  if (!player) return null;
  switch (mode) {
    case 'quiz':
      return player.quizRank ?? null;
    case 'word':
      return player.wordRank ?? null;
    case 'truths':
      return player.truthsRank ?? null;
    case 'story':
      return player.storyRank ?? null;
    case 'overall':
      return null;
  }
}

function candidateRank(candidate: RawModeCandidate, mode: LeaderboardModeId): number | null {
  return mode === 'overall' ? (candidate.rank ?? null) : serverRank(candidate.player, mode);
}

/**
 * Assigns standard competition ranking (1, 1, 3) when primary scores match,
 * and orders podium slots explicitly (`left`, `center`, `right`) so ties never overlap in CSS grid.
 */
export function buildLeaderboardModeView(params: {
  readonly gamification: EngagementGamification | null | undefined;
  readonly mode: LeaderboardModeId;
  readonly participants: readonly LeaderboardParticipantRef[];
  readonly currentUserId: string;
}): LeaderboardModeView {
  const { gamification, mode, participants, currentUserId } = params;
  const map = participantMap(participants);
  const candidates = [...candidatesForMode(gamification, mode)];
  const hasServerRanks = candidates.some((item) => candidateRank(item, mode) !== null);
  const sorted = candidates.sort((a, b) => {
    if (hasServerRanks) {
      const rankDifference =
        (candidateRank(a, mode) ?? Number.MAX_SAFE_INTEGER) -
        (candidateRank(b, mode) ?? Number.MAX_SAFE_INTEGER);
      return rankDifference || a.userId.localeCompare(b.userId);
    }
    if (b.points !== a.points) return b.points - a.points;
    if (b.secondarySort !== a.secondarySort) return b.secondarySort - a.secondarySort;
    if (b.tertiarySort !== a.tertiarySort) return b.tertiarySort - a.tertiarySort;
    const nameA = resolveDisplay(a.userId, map, currentUserId).name;
    const nameB = resolveDisplay(b.userId, map, currentUserId).name;
    return nameA.localeCompare(nameB) || a.userId.localeCompare(b.userId);
  });

  // Standard competition ranking (1, 1, 3) based on primary mode points
  let currentRank = 1;
  const rawRanked = sorted.map((item, idx) => {
    const previous = sorted[idx - 1];
    if (previous && item.points < previous.points) {
      currentRank = idx + 1;
    }
    const { name, initial, avatarUrl, isYou } = resolveDisplay(item.userId, map, currentUserId);
    return {
      userId: item.userId,
      rank: (hasServerRanks ? candidateRank(item, mode) : null) ?? currentRank,
      points: item.points,
      name,
      initial,
      avatarUrl,
      subtitle: formatModeSubtitle(item.player, mode),
      isYou,
      separatorBefore: false,
    };
  });

  const rankCounts = new Map<number, number>();
  for (const row of rawRanked) {
    rankCounts.set(row.rank, (rankCounts.get(row.rank) ?? 0) + 1);
  }
  const allRankedRows: RankedLeaderboardRow[] = rawRanked.map((row) => {
    const tiedCount = rankCounts.get(row.rank) ?? 1;
    return {
      ...row,
      isTied: tiedCount > 1,
      tiedCount,
    };
  });

  const personalRow = allRankedRows.find((r) => r.isYou) ?? null;

  // Always pick up to 3 top finishers for podium cleanly using unique visual slots (never overlapping)
  const podiumSource = allRankedRows.slice(0, 3);
  const podiumSlots = assignPodiumSlots(podiumSource);
  const podiumIds = new Set(podiumSource.map((r) => r.userId));

  const topOther = allRankedRows.filter((r) => !podiumIds.has(r.userId)).slice(0, 7);
  const personalInShown =
    personalRow !== null &&
    (podiumIds.has(personalRow.userId) || topOther.some((r) => r.userId === personalRow.userId));

  const listRows: RankedLeaderboardRow[] =
    personalRow && !personalInShown
      ? [...topOther, { ...personalRow, separatorBefore: true }]
      : topOther;

  return {
    mode,
    totalPlayers: allRankedRows.length,
    personalRow,
    podiumSlots,
    listRows,
    allRankedRows,
  };
}

export function assignPodiumSlots(rows: readonly RankedLeaderboardRow[]): readonly PodiumSlotRow[] {
  const [first, second, third] = rows;
  if (!first) return [];
  if (!second) return [{ ...first, visualSlot: 'center' }];
  if (!third) {
    return [
      { ...first, visualSlot: 'center' },
      { ...second, visualSlot: 'right' },
    ];
  }
  return [
    { ...second, visualSlot: 'left' },
    { ...first, visualSlot: 'center' },
    { ...third, visualSlot: 'right' },
  ];
}

export function deriveRoomAwards(params: {
  readonly gamification: EngagementGamification | null | undefined;
  readonly participants: readonly LeaderboardParticipantRef[];
  readonly currentUserId: string;
}): readonly LeaderboardAward[] {
  const players = params.gamification?.players ?? [];
  if (players.length === 0) return [];
  const map = participantMap(params.participants);
  const awards: LeaderboardAward[] = [];

  // 1. Speed solver (Word clue)
  const speedCandidates = players
    .filter(
      (p) =>
        p.wordSolvesCount > 0 &&
        p.wordFastestSolveSec != null &&
        Number.isFinite(p.wordFastestSolveSec) &&
        p.wordFastestSolveSec > 0,
    )
    .sort((a, b) => (a.wordFastestSolveSec ?? 999) - (b.wordFastestSolveSec ?? 999));
  const fastest = speedCandidates[0];
  if (fastest && fastest.wordFastestSolveSec != null) {
    const info = resolveDisplay(fastest.userId, map, params.currentUserId);
    awards.push({
      id: 'speed-solver',
      title: 'Fastest solve',
      winnerName: info.name,
      isYou: info.isYou,
      detail: `${Number(fastest.wordFastestSolveSec.toFixed(1))}s`,
      icon: 'bolt',
    });
  }

  // 2. Bluff master (Two truths)
  const bluffer = [...players]
    .filter((p) => p.truthsBluffWinsCount > 0)
    .sort(
      (a, b) => b.truthsBluffWinsCount - a.truthsBluffWinsCount || b.truthsPoints - a.truthsPoints,
    )[0];
  if (bluffer) {
    const info = resolveDisplay(bluffer.userId, map, params.currentUserId);
    awards.push({
      id: 'bluff-master',
      title: 'Best bluffer',
      winnerName: info.name,
      isYou: info.isYou,
      detail: `${bluffer.truthsBluffWinsCount} ${bluffer.truthsBluffWinsCount === 1 ? 'bluff' : 'bluffs'}`,
      icon: 'psychology',
    });
  }

  // 3. Hot streak (>= 2 across quiz/word/truths)
  const streakLeader = [...players]
    .map((p) => ({
      player: p,
      best: Math.max(p.quizBestStreak, p.wordBestStreak, p.truthsStreak),
    }))
    .filter((item) => item.best >= 2)
    .sort((a, b) => b.best - a.best || b.player.points - a.player.points)[0];
  if (streakLeader) {
    const info = resolveDisplay(streakLeader.player.userId, map, params.currentUserId);
    awards.push({
      id: 'hot-streak',
      title: 'Hot streak',
      winnerName: info.name,
      isYou: info.isYou,
      detail: `${streakLeader.best} in a row`,
      icon: 'local_fire_department',
    });
  }

  // 4. Storyteller (>= 2 lines) if under 3 awards
  if (awards.length < 3) {
    const teller = [...players]
      .filter((p) => p.storyLinesCount >= 2)
      .sort((a, b) => b.storyLinesCount - a.storyLinesCount || b.storyPoints - a.storyPoints)[0];
    if (teller) {
      const info = resolveDisplay(teller.userId, map, params.currentUserId);
      awards.push({
        id: 'storyteller',
        title: 'Storyteller',
        winnerName: info.name,
        isYou: info.isYou,
        detail: `${teller.storyLinesCount} lines`,
        icon: 'edit_note',
      });
    }
  }

  return awards.slice(0, 3);
}
