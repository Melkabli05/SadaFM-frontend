import type { BackendReaction, RoomActivity } from '../../../shared/models/voice-room.model';
import { STORY_TWIST_STARTERS } from './room-engagement-suggestions';

export const STORY_CHAIN_TARGET_LINES = 5;

export interface ChoiceRoundStats {
  readonly totalVotes: number;
  readonly correctCount: number;
  readonly wrongCount: number;
  readonly accuracyPercent: number;
}

export interface QuizRoundOutcome {
  readonly answerIndex: number;
  readonly answerText: string;
  readonly stats: ChoiceRoundStats;
  readonly myGuess: number | null;
  readonly isCorrect: boolean | null;
  readonly elapsedSec: number | null;
  readonly basePoints: number;
  readonly streakBonus: number;
  readonly points: number;
}

export interface TwoTruthsOutcome {
  readonly role: 'author' | 'guesser';
  readonly oddIndex: number;
  readonly oddStatement: string;
  readonly totalVotes: number;
  readonly spottedCount: number;
  readonly fooledCount: number;
  readonly accuracyPercent: number;
  readonly bluffWin: boolean;
  readonly isCorrect: boolean | null;
  readonly elapsedSec: number | null;
  readonly points: number;
}

export interface StoryContributionScore {
  readonly points: number;
  readonly usedTwist: boolean;
  readonly wordCount: number;
}

export interface StoryContributorTally {
  readonly key: string;
  readonly author: string;
  readonly lineCount: number;
  readonly twistCount: number;
  readonly points: number;
  readonly isYou: boolean;
}

export interface StoryChainGamificationSummary {
  readonly lineCount: number;
  readonly targetBeats: number;
  readonly progressPercent: number;
  readonly goalReached: boolean;
  readonly contributorCount: number;
  readonly totalPoints: number;
  readonly contributors: readonly StoryContributorTally[];
}

export interface HotSeatPropOption {
  readonly reaction: BackendReaction;
  readonly label: string;
  readonly icon: string;
}

export const HOT_SEAT_QUICK_PROPS: readonly HotSeatPropOption[] = [
  { reaction: 'CLAP', label: 'Applause', icon: 'front_hand' },
  { reaction: 'FIRE', label: 'Sharp point', icon: 'local_fire_department' },
  { reaction: 'THANKS', label: 'Thanks', icon: 'volunteer_activism' },
];

export interface PersonalGameHudState {
  readonly quizPoints: number;
  readonly quizStreak: number;
  readonly quizBestStreak: number;
  readonly quizAnsweredCount: number;
  readonly quizCorrectCount: number;
  readonly truthsPoints: number;
  readonly truthsStreak: number;
  readonly truthsSpottedCount: number;
  readonly truthsBluffWinsCount: number;
  readonly scoredActivityIds: ReadonlySet<string>;
}

export function createEmptyPersonalGameHudState(): PersonalGameHudState {
  return {
    quizPoints: 0,
    quizStreak: 0,
    quizBestStreak: 0,
    quizAnsweredCount: 0,
    quizCorrectCount: 0,
    truthsPoints: 0,
    truthsStreak: 0,
    truthsSpottedCount: 0,
    truthsBluffWinsCount: 0,
    scoredActivityIds: new Set<string>(),
  };
}

export function computeElapsedSec(
  startedAtMs: number,
  pickedAtMs: number | null | undefined,
): number | null {
  if (pickedAtMs == null || !Number.isFinite(pickedAtMs) || !Number.isFinite(startedAtMs)) {
    return null;
  }
  return Math.max(0.5, Number(((pickedAtMs - startedAtMs) / 1000).toFixed(1)));
}

export function scoreForQuizAnswer(elapsedSec: number | null): number {
  if (elapsedSec == null || !Number.isFinite(elapsedSec)) return 75;
  const speedBonus = Math.max(0, Math.min(40, Math.round(40 - Math.max(0, elapsedSec) * 2.5)));
  return 60 + speedBonus;
}

export function scoreForQuizStreakBonus(previousStreak: number): number {
  if (!Number.isFinite(previousStreak) || previousStreak <= 0) return 0;
  return Math.min(30, Math.floor(previousStreak) * 10);
}

export function scoreForTruthsSpot(elapsedSec: number | null): number {
  if (elapsedSec == null || !Number.isFinite(elapsedSec)) return 80;
  const speedBonus = Math.max(0, Math.min(35, Math.round(35 - Math.max(0, elapsedSec) * 2)));
  return 65 + speedBonus;
}

export function scoreForTruthsBluff(fooledCount: number, totalVotes: number): number {
  if (totalVotes <= 0 || fooledCount <= 0) return 0;
  return Math.min(120, 40 + fooledCount * 25);
}

export function summarizeChoiceRoundStats(
  counts: readonly number[] | null | undefined,
  correctIndex: number | null | undefined,
): ChoiceRoundStats {
  const safeCounts = (counts ?? []).map((n) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0));
  const totalVotes = safeCounts.reduce((sum, n) => sum + n, 0);
  const validIdx =
    correctIndex != null && correctIndex >= 0 && correctIndex < safeCounts.length
      ? correctIndex
      : -1;
  const correctCount = validIdx >= 0 ? (safeCounts[validIdx] ?? 0) : 0;
  const wrongCount = Math.max(0, totalVotes - correctCount);
  const accuracyPercent = totalVotes > 0 ? Math.round((correctCount / totalVotes) * 100) : 0;
  return {
    totalVotes,
    correctCount,
    wrongCount,
    accuracyPercent,
  };
}

export function evaluateQuizRoundOutcome(params: {
  readonly activity: RoomActivity;
  readonly myGuess: number | null | undefined;
  readonly pickedAtMs?: number | null;
  readonly previousStreak?: number;
}): QuizRoundOutcome | null {
  const { activity, myGuess, pickedAtMs, previousStreak = 0 } = params;
  if (activity.type !== 'QUIZ_ROUND' || activity.answerIndex == null) return null;

  const answerIndex = activity.answerIndex;
  const answerText = activity.options?.[answerIndex] ?? '';
  const stats = summarizeChoiceRoundStats(activity.counts, answerIndex);
  const guessValue = myGuess ?? null;
  const isCorrect = guessValue !== null ? guessValue === answerIndex : null;
  const elapsedSec = guessValue !== null ? computeElapsedSec(activity.startedAt, pickedAtMs) : null;
  const basePoints = isCorrect ? scoreForQuizAnswer(elapsedSec) : 0;
  const streakBonus = isCorrect ? scoreForQuizStreakBonus(previousStreak) : 0;
  const points = basePoints + streakBonus;

  return {
    answerIndex,
    answerText,
    stats,
    myGuess: guessValue,
    isCorrect,
    elapsedSec,
    basePoints,
    streakBonus,
    points,
  };
}

export function evaluateTwoTruthsOutcome(params: {
  readonly activity: RoomActivity;
  readonly myGuess: number | null | undefined;
  readonly currentUserId?: string;
  readonly pickedAtMs?: number | null;
}): TwoTruthsOutcome | null {
  const { activity, myGuess, currentUserId = '', pickedAtMs } = params;
  if (activity.type !== 'TWO_TRUTHS' || activity.oddIndex == null) return null;

  const oddIndex = activity.oddIndex;
  const oddStatement = activity.statements?.[oddIndex]?.trim() ?? '';
  const stats = summarizeChoiceRoundStats(activity.counts, oddIndex);
  const isAuthor = Boolean(currentUserId && activity.authorId === currentUserId);

  if (isAuthor) {
    const bluffWin = stats.totalVotes > 0 && stats.wrongCount > 0;
    return {
      role: 'author',
      oddIndex,
      oddStatement,
      totalVotes: stats.totalVotes,
      spottedCount: stats.correctCount,
      fooledCount: stats.wrongCount,
      accuracyPercent: stats.accuracyPercent,
      bluffWin,
      isCorrect: null,
      elapsedSec: null,
      points: scoreForTruthsBluff(stats.wrongCount, stats.totalVotes),
    };
  }

  const guessValue = myGuess ?? null;
  const isCorrect = guessValue !== null ? guessValue === oddIndex : null;
  const elapsedSec = guessValue !== null ? computeElapsedSec(activity.startedAt, pickedAtMs) : null;
  return {
    role: 'guesser',
    oddIndex,
    oddStatement,
    totalVotes: stats.totalVotes,
    spottedCount: stats.correctCount,
    fooledCount: stats.wrongCount,
    accuracyPercent: stats.accuracyPercent,
    bluffWin: false,
    isCorrect,
    elapsedSec,
    points: isCorrect ? scoreForTruthsSpot(elapsedSec) : 0,
  };
}

export function applyQuizOutcomeToHud(
  previous: PersonalGameHudState,
  activityId: string,
  outcome: QuizRoundOutcome,
): PersonalGameHudState {
  if (previous.scoredActivityIds.has(activityId) || outcome.isCorrect === null) {
    return previous;
  }
  const nextIds = new Set(previous.scoredActivityIds);
  nextIds.add(activityId);
  const nextStreak = outcome.isCorrect ? previous.quizStreak + 1 : 0;
  return {
    ...previous,
    quizPoints: previous.quizPoints + outcome.points,
    quizStreak: nextStreak,
    quizBestStreak: Math.max(previous.quizBestStreak, nextStreak),
    quizAnsweredCount: previous.quizAnsweredCount + 1,
    quizCorrectCount: previous.quizCorrectCount + (outcome.isCorrect ? 1 : 0),
    scoredActivityIds: nextIds,
  };
}

export function applyTwoTruthsOutcomeToHud(
  previous: PersonalGameHudState,
  activityId: string,
  outcome: TwoTruthsOutcome,
): PersonalGameHudState {
  if (previous.scoredActivityIds.has(activityId)) {
    return previous;
  }
  if (outcome.role === 'guesser' && outcome.isCorrect === null) {
    return previous;
  }

  const nextIds = new Set(previous.scoredActivityIds);
  nextIds.add(activityId);

  if (outcome.role === 'author') {
    return {
      ...previous,
      truthsPoints: previous.truthsPoints + outcome.points,
      truthsBluffWinsCount: previous.truthsBluffWinsCount + (outcome.bluffWin ? 1 : 0),
      scoredActivityIds: nextIds,
    };
  }

  const nextStreak = outcome.isCorrect ? previous.truthsStreak + 1 : 0;
  return {
    ...previous,
    truthsPoints: previous.truthsPoints + outcome.points,
    truthsStreak: nextStreak,
    truthsSpottedCount: previous.truthsSpottedCount + (outcome.isCorrect ? 1 : 0),
    scoredActivityIds: nextIds,
  };
}

const STORY_CONNECTOR_REGEX =
  /\b(plot twist|out of nowhere|before i could react|turns out|suddenly|meanwhile|instead|unfortunately|fortunately)\b/i;

export function usesStoryTwistStarter(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (STORY_TWIST_STARTERS.some((starter) => lower.startsWith(starter.toLowerCase()))) {
    return true;
  }
  return STORY_CONNECTOR_REGEX.test(trimmed);
}

export function scoreStoryContribution(text: string): StoryContributionScore {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const usedTwist = usesStoryTwistStarter(text);
  if (wordCount === 0) {
    return { points: 0, usedTwist: false, wordCount: 0 };
  }
  if (wordCount < 2) {
    return { points: 10, usedTwist, wordCount };
  }
  const lengthBonus = wordCount >= 7 ? 10 : 0;
  const twistBonus = usedTwist ? 15 : 0;
  return {
    points: 20 + lengthBonus + twistBonus,
    usedTwist,
    wordCount,
  };
}

export function evaluateStoryChainSummary(
  entries: readonly {
    readonly id: string;
    readonly authorId?: string;
    readonly author: string;
    readonly text: string;
    readonly isYou?: boolean;
  }[],
  targetBeats = STORY_CHAIN_TARGET_LINES,
): StoryChainGamificationSummary {
  const safeTarget = Math.max(1, targetBeats);
  const byContributor = new Map<string, StoryContributorTally>();
  let totalPoints = 0;

  for (const entry of entries) {
    const score = scoreStoryContribution(entry.text);
    totalPoints += score.points;
    const key = (entry.authorId || entry.author || 'speaker').trim().toLowerCase();
    const prev = byContributor.get(key);
    if (prev) {
      byContributor.set(key, {
        ...prev,
        lineCount: prev.lineCount + 1,
        twistCount: prev.twistCount + (score.usedTwist ? 1 : 0),
        points: prev.points + score.points,
        isYou: prev.isYou || Boolean(entry.isYou),
      });
    } else {
      byContributor.set(key, {
        key,
        author: entry.author.trim() || 'Speaker',
        lineCount: 1,
        twistCount: score.usedTwist ? 1 : 0,
        points: score.points,
        isYou: Boolean(entry.isYou),
      });
    }
  }

  const contributors = [...byContributor.values()].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.lineCount !== a.lineCount) return b.lineCount - a.lineCount;
    return a.author.localeCompare(b.author);
  });

  const lineCount = entries.length;
  return {
    lineCount,
    targetBeats: safeTarget,
    progressPercent: Math.min(100, Math.round((lineCount / safeTarget) * 100)),
    goalReached: lineCount >= safeTarget,
    contributorCount: contributors.length,
    totalPoints,
    contributors,
  };
}

export function formatQuizResultMessage(params: {
  readonly answerText: string;
  readonly correctCount: number;
  readonly totalVotes: number;
  readonly accuracyPercent: number;
}): string {
  const cleanAnswer = params.answerText.trim() || 'Revealed';
  if (params.totalVotes <= 0) {
    return `Quiz result: ${cleanAnswer}`;
  }
  return `Quiz result: ${cleanAnswer} — ${params.correctCount} of ${params.totalVotes} answered right (${params.accuracyPercent}%)`;
}

export function formatQuizChainSummaryMessage(params: {
  readonly totalRounds: number;
  readonly categoryLabel?: string | null;
}): string {
  const rounds = Math.max(2, Math.round(params.totalRounds));
  const category = params.categoryLabel?.trim();
  if (rounds === 5) {
    if (category && category.toLowerCase() !== 'all topics' && category.toLowerCase() !== 'mixed topics') {
      return `Sprint complete: 5 questions (${category})`;
    }
    return 'Sprint complete: 5 questions';
  }
  if (category && category.toLowerCase() !== 'all topics' && category.toLowerCase() !== 'mixed topics') {
    return `Quiz chain complete: ${rounds} rounds (${category})`;
  }
  return `Quiz chain complete: ${rounds} rounds wrapped`;
}

export function formatTwoTruthsResultMessage(params: {
  readonly oddIndex: number;
  readonly oddStatement: string;
  readonly fooledCount: number;
  readonly totalVotes: number;
}): string {
  const num = params.oddIndex + 1;
  const cleanStatement = params.oddStatement.trim().replace(/\s+/g, ' ');
  const snippet =
    cleanStatement.length > 72 ? `${cleanStatement.slice(0, 69).trimEnd()}…` : cleanStatement;
  const base = snippet
    ? `Two truths result: Lie was #${num} (${snippet})`
    : `Two truths result: Lie was #${num}`;
  if (params.totalVotes <= 0) return base;
  return `${base} — fooled ${params.fooledCount} of ${params.totalVotes}`;
}

export function formatStoryRoundSummaryMessage(params: {
  readonly lineCount: number;
  readonly contributorCount: number;
  readonly topAuthor?: string | null;
}): string {
  const linesLabel = params.lineCount === 1 ? '1 line' : `${params.lineCount} lines`;
  const speakersLabel =
    params.contributorCount === 1 ? '1 speaker' : `${params.contributorCount} speakers`;
  const base = `Story round: ${linesLabel} added by ${speakersLabel}`;
  const leader = params.topAuthor?.trim();
  return leader ? `${base} · Lead: ${leader}` : base;
}

export function formatHotSeatTurnResultMessage(params: {
  readonly speakerName: string;
  readonly propsCount: number;
}): string {
  const name = params.speakerName.trim() || 'Speaker';
  if (params.propsCount <= 0) {
    return `Hot seat: ${name} finished their turn`;
  }
  const propsLabel = params.propsCount === 1 ? '1 prop' : `${params.propsCount} props`;
  return `Hot seat: ${name} finished their turn (${propsLabel})`;
}

export function formatStoryChatLine(rawText: string): string {
  const trimmed = rawText.trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';
  if (/^\s*story:/i.test(trimmed)) {
    return trimmed.replace(/^\s*story:\s*/i, 'Story: ');
  }
  return `Story: ${trimmed}`;
}
