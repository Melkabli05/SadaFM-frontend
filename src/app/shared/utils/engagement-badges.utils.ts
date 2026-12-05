export type EngagementBadgeCategory = 'word_clues' | 'consistency';

export interface EngagementBadgeDefinition {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly category: EngagementBadgeCategory;
  readonly categoryLabel: string;
  readonly icon: string;
  readonly target: number;
}

export interface EvaluatedEngagementBadge {
  readonly definition: EngagementBadgeDefinition;
  readonly unlocked: boolean;
  readonly unlockedAt: string | null;
  readonly current: number;
  readonly target: number;
  readonly progressPercent: number;
  readonly progressLabel: string;
}

export interface EngagementProgressState {
  readonly version: 1;
  readonly wordSolvesCount: number;
  readonly wordFirstSolvesCount: number;
  readonly wordCurrentStreak: number;
  readonly wordBestStreak: number;
  readonly wordPointsTotal: number;
  readonly wordFastestSolveSec: number | null;
  readonly quizCorrectCount: number;
  readonly quizCurrentStreak: number;
  readonly quizBestStreak: number;
  readonly truthsSpottedCount: number;
  readonly truthsBluffWinsCount: number;
  readonly hotSeatTurnsCount: number;
  readonly activitiesParticipatedCount: number;
  readonly pollsVotedCount: number;
  readonly storyLinesCount: number;
  readonly activeDaysCount: number;
  readonly currentDayStreak: number;
  readonly longestDayStreak: number;
  readonly activeDayKeys: readonly string[];
  readonly solvedWordActivityIds: readonly string[];
  readonly solvedQuizActivityIds: readonly string[];
  readonly wonTruthsActivityIds: readonly string[];
  readonly participatedActivityIds: readonly string[];
  readonly votedPollIds: readonly string[];
  readonly unlockedAtByBadgeId: Readonly<Record<string, string>>;
}

export interface EngagementBadgeUpdateResult {
  readonly state: EngagementProgressState;
  readonly newlyUnlocked: readonly EngagementBadgeDefinition[];
}

export interface EngagementSummaryMetrics {
  readonly unlockedCount: number;
  readonly totalCount: number;
  readonly wordSolvesCount: number;
  readonly wordBestStreak: number;
  readonly wordCurrentStreak: number;
  readonly wordPointsTotal: number;
  readonly quizCorrectCount: number;
  readonly quizBestStreak: number;
  readonly truthsSpottedCount: number;
  readonly hotSeatTurnsCount: number;
  readonly activeDaysCount: number;
  readonly currentDayStreak: number;
  readonly totalActionsCount: number;
}

const MAX_TRACKED_IDS = 150;
const MAX_TRACKED_DAY_KEYS = 180;

export const ENGAGEMENT_BADGE_CATALOG: readonly EngagementBadgeDefinition[] = [
  {
    id: 'first_word_solve',
    title: 'First word',
    description: 'Solve 1 word clue.',
    category: 'word_clues',
    categoryLabel: 'Words',
    icon: 'spellcheck',
    target: 1,
  },
  {
    id: 'speed_solver',
    title: 'First to solve',
    description: 'Finish first in a word round.',
    category: 'word_clues',
    categoryLabel: 'Words',
    icon: 'bolt',
    target: 1,
  },
  {
    id: 'word_streak_3',
    title: '3 in a row',
    description: 'Solve 3 word clues in a row.',
    category: 'word_clues',
    categoryLabel: 'Words',
    icon: 'trending_up',
    target: 3,
  },
  {
    id: 'lexicon_regular',
    title: '10 words solved',
    description: 'Solve 10 word clues.',
    category: 'word_clues',
    categoryLabel: 'Words',
    icon: 'menu_book',
    target: 10,
  },
  {
    id: 'quiz_streak_3',
    title: 'Quiz streak',
    description: 'Answer 3 quiz rounds right in a row.',
    category: 'consistency',
    categoryLabel: 'Room',
    icon: 'quiz',
    target: 3,
  },
  {
    id: 'truth_spotter_3',
    title: 'Lie detector',
    description: 'Spot 3 lies in Two Truths.',
    category: 'consistency',
    categoryLabel: 'Room',
    icon: 'psychology',
    target: 3,
  },
  {
    id: 'active_participant',
    title: 'Room regular',
    description: 'Join 3 room activities.',
    category: 'consistency',
    categoryLabel: 'Room',
    icon: 'forum',
    target: 3,
  },
  {
    id: 'poll_contributor',
    title: 'Poll voter',
    description: 'Vote in 5 room polls.',
    category: 'consistency',
    categoryLabel: 'Room',
    icon: 'how_to_vote',
    target: 5,
  },
  {
    id: 'story_builder',
    title: 'Story contributor',
    description: 'Add 5 lines to room stories.',
    category: 'consistency',
    categoryLabel: 'Room',
    icon: 'edit_note',
    target: 5,
  },
  {
    id: 'consistent_days_3',
    title: '3 active days',
    description: 'Participate on 3 different days.',
    category: 'consistency',
    categoryLabel: 'Room',
    icon: 'calendar_month',
    target: 3,
  },
];

export function createEmptyEngagementProgress(): EngagementProgressState {
  return {
    version: 1,
    wordSolvesCount: 0,
    wordFirstSolvesCount: 0,
    wordCurrentStreak: 0,
    wordBestStreak: 0,
    wordPointsTotal: 0,
    wordFastestSolveSec: null,
    quizCorrectCount: 0,
    quizCurrentStreak: 0,
    quizBestStreak: 0,
    truthsSpottedCount: 0,
    truthsBluffWinsCount: 0,
    hotSeatTurnsCount: 0,
    activitiesParticipatedCount: 0,
    pollsVotedCount: 0,
    storyLinesCount: 0,
    activeDaysCount: 0,
    currentDayStreak: 0,
    longestDayStreak: 0,
    activeDayKeys: [],
    solvedWordActivityIds: [],
    solvedQuizActivityIds: [],
    wonTruthsActivityIds: [],
    participatedActivityIds: [],
    votedPollIds: [],
    unlockedAtByBadgeId: {},
  };
}

export function formatLocalDayKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function normalizeEngagementProgress(raw: unknown): EngagementProgressState {
  if (!raw || typeof raw !== 'object') {
    return createEmptyEngagementProgress();
  }
  const obj = raw as Record<string, unknown>;
  const empty = createEmptyEngagementProgress();

  const nonNegInt = (val: unknown, fallback = 0): number =>
    typeof val === 'number' && Number.isFinite(val) && val >= 0 ? Math.floor(val) : fallback;

  const stringList = (val: unknown, limit: number): readonly string[] => {
    if (!Array.isArray(val)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of val) {
      if (typeof item === 'string' && item.trim() && !seen.has(item)) {
        seen.add(item);
        out.push(item);
      }
    }
    return out.slice(-limit);
  };

  const activeDayKeys = stringList(obj['activeDayKeys'], MAX_TRACKED_DAY_KEYS)
    .filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k))
    .sort();
  const streaks = computeDayStreaks(activeDayKeys);

  const unlockedRaw = obj['unlockedAtByBadgeId'];
  const unlockedAtByBadgeId: Record<string, string> = {};
  if (unlockedRaw && typeof unlockedRaw === 'object') {
    for (const [k, v] of Object.entries(unlockedRaw as Record<string, unknown>)) {
      if (typeof v === 'string' && v.trim()) {
        unlockedAtByBadgeId[k] = v;
      }
    }
  }

  const wordCurrentStreak = nonNegInt(obj['wordCurrentStreak']);
  const wordBestStreak = Math.max(wordCurrentStreak, nonNegInt(obj['wordBestStreak']));
  const quizCurrentStreak = nonNegInt(obj['quizCurrentStreak']);
  const quizBestStreak = Math.max(quizCurrentStreak, nonNegInt(obj['quizBestStreak']));
  const fastestRaw = obj['wordFastestSolveSec'];
  const wordFastestSolveSec =
    typeof fastestRaw === 'number' && Number.isFinite(fastestRaw) && fastestRaw > 0
      ? Number(fastestRaw.toFixed(1))
      : null;

  return {
    ...empty,
    wordSolvesCount: nonNegInt(obj['wordSolvesCount']),
    wordFirstSolvesCount: nonNegInt(obj['wordFirstSolvesCount']),
    wordCurrentStreak,
    wordBestStreak,
    wordPointsTotal: nonNegInt(obj['wordPointsTotal']),
    wordFastestSolveSec,
    quizCorrectCount: nonNegInt(obj['quizCorrectCount']),
    quizCurrentStreak,
    quizBestStreak,
    truthsSpottedCount: nonNegInt(obj['truthsSpottedCount']),
    truthsBluffWinsCount: nonNegInt(obj['truthsBluffWinsCount']),
    hotSeatTurnsCount: nonNegInt(obj['hotSeatTurnsCount']),
    activitiesParticipatedCount: nonNegInt(obj['activitiesParticipatedCount']),
    pollsVotedCount: nonNegInt(obj['pollsVotedCount']),
    storyLinesCount: nonNegInt(obj['storyLinesCount']),
    activeDaysCount: Math.max(nonNegInt(obj['activeDaysCount']), activeDayKeys.length),
    currentDayStreak: streaks.current,
    longestDayStreak: Math.max(nonNegInt(obj['longestDayStreak']), streaks.longest),
    activeDayKeys,
    solvedWordActivityIds: stringList(obj['solvedWordActivityIds'], MAX_TRACKED_IDS),
    solvedQuizActivityIds: stringList(obj['solvedQuizActivityIds'], MAX_TRACKED_IDS),
    wonTruthsActivityIds: stringList(obj['wonTruthsActivityIds'], MAX_TRACKED_IDS),
    participatedActivityIds: stringList(obj['participatedActivityIds'], MAX_TRACKED_IDS),
    votedPollIds: stringList(obj['votedPollIds'], MAX_TRACKED_IDS),
    unlockedAtByBadgeId,
  };
}

export function applyWordSolveProgress(
  previous: EngagementProgressState,
  params: {
    readonly activityId: string;
    readonly rank: number;
    readonly points: number;
    readonly elapsedSec: number;
    readonly timestampIso?: string;
    readonly dayKey?: string;
  },
): EngagementBadgeUpdateResult {
  const activityId = params.activityId.trim();
  if (!activityId || previous.solvedWordActivityIds.includes(activityId)) {
    return { state: previous, newlyUnlocked: [] };
  }

  const nowIso = params.timestampIso ?? new Date().toISOString();
  const dayState = appendActiveDayKey(previous, params.dayKey ?? formatLocalDayKey());
  const nextStreak = previous.wordCurrentStreak + 1;
  const nextBestStreak = Math.max(previous.wordBestStreak, nextStreak);
  const nextParticipated = appendUniqueId(
    previous.participatedActivityIds,
    activityId,
    MAX_TRACKED_IDS,
  );
  const participatedIncrement =
    nextParticipated.length > previous.participatedActivityIds.length ? 1 : 0;
  const elapsed = Math.max(0.1, Number(params.elapsedSec.toFixed(1)));
  const nextFastest =
    previous.wordFastestSolveSec === null
      ? elapsed
      : Math.min(previous.wordFastestSolveSec, elapsed);

  const candidate: EngagementProgressState = {
    ...dayState,
    wordSolvesCount: previous.wordSolvesCount + 1,
    wordFirstSolvesCount: previous.wordFirstSolvesCount + (params.rank === 1 ? 1 : 0),
    wordCurrentStreak: nextStreak,
    wordBestStreak: nextBestStreak,
    wordPointsTotal: previous.wordPointsTotal + Math.max(0, Math.round(params.points)),
    wordFastestSolveSec: nextFastest,
    activitiesParticipatedCount: previous.activitiesParticipatedCount + participatedIncrement,
    solvedWordActivityIds: appendUniqueId(
      previous.solvedWordActivityIds,
      activityId,
      MAX_TRACKED_IDS,
    ),
    participatedActivityIds: nextParticipated,
  };

  return finalizeBadgeUnlocks(previous, candidate, nowIso);
}

export function applyWordRoundMissed(
  previous: EngagementProgressState,
  activityId: string,
): EngagementProgressState {
  const cleanId = activityId.trim();
  if (
    !cleanId ||
    previous.wordCurrentStreak === 0 ||
    previous.solvedWordActivityIds.includes(cleanId) ||
    !previous.participatedActivityIds.includes(cleanId)
  ) {
    return previous;
  }
  return {
    ...previous,
    wordCurrentStreak: 0,
  };
}

export function applyActivityParticipationProgress(
  previous: EngagementProgressState,
  params: {
    readonly activityId: string;
    readonly timestampIso?: string;
    readonly dayKey?: string;
  },
): EngagementBadgeUpdateResult {
  const activityId = params.activityId.trim();
  if (!activityId || previous.participatedActivityIds.includes(activityId)) {
    return { state: previous, newlyUnlocked: [] };
  }

  const nowIso = params.timestampIso ?? new Date().toISOString();
  const dayState = appendActiveDayKey(previous, params.dayKey ?? formatLocalDayKey());
  const candidate: EngagementProgressState = {
    ...dayState,
    activitiesParticipatedCount: previous.activitiesParticipatedCount + 1,
    participatedActivityIds: appendUniqueId(
      previous.participatedActivityIds,
      activityId,
      MAX_TRACKED_IDS,
    ),
  };

  return finalizeBadgeUnlocks(previous, candidate, nowIso);
}

export function applyPollVoteProgress(
  previous: EngagementProgressState,
  params: {
    readonly pollId: string;
    readonly timestampIso?: string;
    readonly dayKey?: string;
  },
): EngagementBadgeUpdateResult {
  const pollId = params.pollId.trim();
  if (!pollId || previous.votedPollIds.includes(pollId)) {
    return { state: previous, newlyUnlocked: [] };
  }

  const nowIso = params.timestampIso ?? new Date().toISOString();
  const dayState = appendActiveDayKey(previous, params.dayKey ?? formatLocalDayKey());
  const candidate: EngagementProgressState = {
    ...dayState,
    pollsVotedCount: previous.pollsVotedCount + 1,
    votedPollIds: appendUniqueId(previous.votedPollIds, pollId, MAX_TRACKED_IDS),
  };

  return finalizeBadgeUnlocks(previous, candidate, nowIso);
}

export function applyStoryLineProgress(
  previous: EngagementProgressState,
  params: {
    readonly timestampIso?: string;
    readonly dayKey?: string;
  } = {},
): EngagementBadgeUpdateResult {
  const nowIso = params.timestampIso ?? new Date().toISOString();
  const dayState = appendActiveDayKey(previous, params.dayKey ?? formatLocalDayKey());
  const candidate: EngagementProgressState = {
    ...dayState,
    storyLinesCount: previous.storyLinesCount + 1,
  };

  return finalizeBadgeUnlocks(previous, candidate, nowIso);
}

export function applyQuizOutcomeProgress(
  previous: EngagementProgressState,
  params: {
    readonly activityId: string;
    readonly isCorrect: boolean;
    readonly timestampIso?: string;
    readonly dayKey?: string;
  },
): EngagementBadgeUpdateResult {
  const activityId = params.activityId.trim();
  if (!activityId) {
    return { state: previous, newlyUnlocked: [] };
  }

  if (params.isCorrect && previous.solvedQuizActivityIds.includes(activityId)) {
    return { state: previous, newlyUnlocked: [] };
  }

  const nowIso = params.timestampIso ?? new Date().toISOString();
  const dayState = appendActiveDayKey(previous, params.dayKey ?? formatLocalDayKey());
  const nextParticipated = appendUniqueId(
    previous.participatedActivityIds,
    activityId,
    MAX_TRACKED_IDS,
  );
  const participatedIncrement =
    nextParticipated.length > previous.participatedActivityIds.length ? 1 : 0;

  if (!params.isCorrect) {
    const candidate: EngagementProgressState = {
      ...dayState,
      quizCurrentStreak: 0,
      activitiesParticipatedCount: previous.activitiesParticipatedCount + participatedIncrement,
      participatedActivityIds: nextParticipated,
    };
    return finalizeBadgeUnlocks(previous, candidate, nowIso);
  }

  const nextStreak = previous.quizCurrentStreak + 1;
  const candidate: EngagementProgressState = {
    ...dayState,
    quizCorrectCount: previous.quizCorrectCount + 1,
    quizCurrentStreak: nextStreak,
    quizBestStreak: Math.max(previous.quizBestStreak, nextStreak),
    activitiesParticipatedCount: previous.activitiesParticipatedCount + participatedIncrement,
    solvedQuizActivityIds: appendUniqueId(
      previous.solvedQuizActivityIds,
      activityId,
      MAX_TRACKED_IDS,
    ),
    participatedActivityIds: nextParticipated,
  };

  return finalizeBadgeUnlocks(previous, candidate, nowIso);
}

export function applyTwoTruthsOutcomeProgress(
  previous: EngagementProgressState,
  params: {
    readonly activityId: string;
    readonly isCorrect: boolean;
    readonly bluffWin?: boolean;
    readonly timestampIso?: string;
    readonly dayKey?: string;
  },
): EngagementBadgeUpdateResult {
  const activityId = params.activityId.trim();
  if (!activityId || previous.wonTruthsActivityIds.includes(activityId)) {
    return { state: previous, newlyUnlocked: [] };
  }

  const nowIso = params.timestampIso ?? new Date().toISOString();
  const dayState = appendActiveDayKey(previous, params.dayKey ?? formatLocalDayKey());
  const nextParticipated = appendUniqueId(
    previous.participatedActivityIds,
    activityId,
    MAX_TRACKED_IDS,
  );
  const participatedIncrement =
    nextParticipated.length > previous.participatedActivityIds.length ? 1 : 0;
  const didWin = params.isCorrect || Boolean(params.bluffWin);

  const candidate: EngagementProgressState = {
    ...dayState,
    truthsSpottedCount: previous.truthsSpottedCount + (params.isCorrect ? 1 : 0),
    truthsBluffWinsCount: previous.truthsBluffWinsCount + (params.bluffWin ? 1 : 0),
    activitiesParticipatedCount: previous.activitiesParticipatedCount + participatedIncrement,
    wonTruthsActivityIds: didWin
      ? appendUniqueId(previous.wonTruthsActivityIds, activityId, MAX_TRACKED_IDS)
      : previous.wonTruthsActivityIds,
    participatedActivityIds: nextParticipated,
  };

  return finalizeBadgeUnlocks(previous, candidate, nowIso);
}

export function applyHotSeatTurnProgress(
  previous: EngagementProgressState,
  params: {
    readonly activityId?: string;
    readonly timestampIso?: string;
    readonly dayKey?: string;
  } = {},
): EngagementBadgeUpdateResult {
  const nowIso = params.timestampIso ?? new Date().toISOString();
  const dayState = appendActiveDayKey(previous, params.dayKey ?? formatLocalDayKey());
  const cleanId = params.activityId?.trim() ?? '';
  const nextParticipated = cleanId
    ? appendUniqueId(previous.participatedActivityIds, cleanId, MAX_TRACKED_IDS)
    : previous.participatedActivityIds;
  const participatedIncrement =
    nextParticipated.length > previous.participatedActivityIds.length ? 1 : 0;

  const candidate: EngagementProgressState = {
    ...dayState,
    hotSeatTurnsCount: previous.hotSeatTurnsCount + 1,
    activitiesParticipatedCount: previous.activitiesParticipatedCount + participatedIncrement,
    participatedActivityIds: nextParticipated,
  };

  return finalizeBadgeUnlocks(previous, candidate, nowIso);
}

export function evaluateEngagementBadges(
  state: EngagementProgressState,
): readonly EvaluatedEngagementBadge[] {
  return ENGAGEMENT_BADGE_CATALOG.map((definition) => {
    const rawValue = metricValueForBadge(state, definition.id);
    const unlockedAt = state.unlockedAtByBadgeId[definition.id] ?? null;
    const unlocked = Boolean(unlockedAt) || rawValue >= definition.target;
    const current = unlocked
      ? definition.target
      : Math.min(definition.target, Math.max(0, rawValue));
    const progressPercent = Math.min(100, Math.round((current / definition.target) * 100));
    const progressLabel = unlocked ? 'Earned' : `${current}/${definition.target}`;

    return {
      definition,
      unlocked,
      unlockedAt,
      current,
      target: definition.target,
      progressPercent,
      progressLabel,
    };
  });
}

export function summarizeEngagementProgress(
  state: EngagementProgressState,
  badges: readonly EvaluatedEngagementBadge[] = evaluateEngagementBadges(state),
): EngagementSummaryMetrics {
  return {
    unlockedCount: badges.filter((b) => b.unlocked).length,
    totalCount: badges.length,
    wordSolvesCount: state.wordSolvesCount,
    wordBestStreak: state.wordBestStreak,
    wordCurrentStreak: state.wordCurrentStreak,
    wordPointsTotal: state.wordPointsTotal,
    quizCorrectCount: state.quizCorrectCount,
    quizBestStreak: state.quizBestStreak,
    truthsSpottedCount: state.truthsSpottedCount,
    hotSeatTurnsCount: state.hotSeatTurnsCount,
    activeDaysCount: state.activeDaysCount,
    currentDayStreak: state.currentDayStreak,
    totalActionsCount:
      state.activitiesParticipatedCount +
      state.pollsVotedCount +
      state.storyLinesCount +
      state.hotSeatTurnsCount,
  };
}

function metricValueForBadge(state: EngagementProgressState, badgeId: string): number {
  switch (badgeId) {
    case 'first_word_solve':
    case 'lexicon_regular':
      return state.wordSolvesCount;
    case 'speed_solver':
      return state.wordFirstSolvesCount;
    case 'word_streak_3':
      return state.wordBestStreak;
    case 'quiz_streak_3':
      return state.quizBestStreak;
    case 'truth_spotter_3':
      return state.truthsSpottedCount;
    case 'active_participant':
      return state.activitiesParticipatedCount;
    case 'poll_contributor':
      return state.pollsVotedCount;
    case 'story_builder':
      return state.storyLinesCount;
    case 'consistent_days_3':
      return state.activeDaysCount;
    default:
      return 0;
  }
}

function finalizeBadgeUnlocks(
  previous: EngagementProgressState,
  candidate: EngagementProgressState,
  timestampIso: string,
): EngagementBadgeUpdateResult {
  const nextUnlocked: Record<string, string> = { ...previous.unlockedAtByBadgeId };
  const newlyUnlocked: EngagementBadgeDefinition[] = [];

  for (const badge of ENGAGEMENT_BADGE_CATALOG) {
    if (nextUnlocked[badge.id]) continue;
    if (metricValueForBadge(candidate, badge.id) >= badge.target) {
      nextUnlocked[badge.id] = timestampIso;
      newlyUnlocked.push(badge);
    }
  }

  return {
    state: {
      ...candidate,
      unlockedAtByBadgeId: nextUnlocked,
    },
    newlyUnlocked,
  };
}

function appendUniqueId(list: readonly string[], id: string, maxLen: number): readonly string[] {
  if (list.includes(id)) return list;
  const next = [...list, id];
  return next.length > maxLen ? next.slice(next.length - maxLen) : next;
}

function appendActiveDayKey(
  state: EngagementProgressState,
  dayKey: string,
): EngagementProgressState {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dayKey)) return state;
  if (state.activeDayKeys.includes(dayKey)) return state;
  const merged = [...state.activeDayKeys, dayKey].sort();
  const capped =
    merged.length > MAX_TRACKED_DAY_KEYS
      ? merged.slice(merged.length - MAX_TRACKED_DAY_KEYS)
      : merged;
  const streaks = computeDayStreaks(capped);
  return {
    ...state,
    activeDayKeys: capped,
    activeDaysCount: state.activeDaysCount + 1,
    currentDayStreak: streaks.current,
    longestDayStreak: Math.max(state.longestDayStreak, streaks.longest),
  };
}

function computeDayStreaks(sortedKeys: readonly string[]): {
  readonly current: number;
  readonly longest: number;
} {
  if (sortedKeys.length === 0) return { current: 0, longest: 0 };
  const toUtcDayNumber = (key: string): number => {
    const [y, m, d] = key.split('-').map((n) => Number.parseInt(n, 10));
    return Math.floor(Date.UTC(y!, m! - 1, d!) / 86_400_000);
  };

  let longest = 1;
  let run = 1;
  for (let i = 1; i < sortedKeys.length; i++) {
    const prev = toUtcDayNumber(sortedKeys[i - 1]!);
    const curr = toUtcDayNumber(sortedKeys[i]!);
    if (curr === prev + 1) {
      run++;
      if (run > longest) longest = run;
    } else if (curr > prev + 1) {
      run = 1;
    }
  }

  return { current: run, longest };
}
