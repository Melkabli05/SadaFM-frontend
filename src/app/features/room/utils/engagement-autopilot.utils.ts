export const CLOSED_POLL_AUTO_DISMISS_MS = 15_000;
export const HOT_SEAT_SPEAKING_GRACE_MS = 4_000;
export const STAGGER_MODERATOR_MS = 1_500;

export function moderatorStaggerMs(isHost: boolean): number {
  return isHost ? 0 : STAGGER_MODERATOR_MS;
}

export function computePollCloseDelayMs(params: {
  readonly peopleCount: number;
  readonly totalVotes: number;
  readonly observedAtMs: number;
  readonly nowMs: number;
  readonly pollAutoCloseMs: number;
  readonly isHost: boolean;
  /** Server deadline; when set it replaces the fixed auto-close pacing. */
  readonly endsAtMs?: number | null;
  readonly serverOffsetMs?: number;
}): number {
  const { peopleCount, totalVotes, observedAtMs, nowMs, pollAutoCloseMs, isHost } = params;
  // With hidden results totalVotes is masked to zero, so allVoted simply
  // never triggers and the deadline/pacing below decides.
  const allVoted = peopleCount >= 2 && totalVotes >= peopleCount;
  const elapsed = Math.max(0, nowMs - observedAtMs);
  const pacingDelay = Math.max(1_000, pollAutoCloseMs - elapsed);
  const deadlineDelay =
    params.endsAtMs != null
      ? Math.max(1_000, params.endsAtMs - (nowMs + (params.serverOffsetMs ?? 0)))
      : null;
  const baseDelay = allVoted ? 1_500 : (deadlineDelay ?? pacingDelay);
  return baseDelay + moderatorStaggerMs(isHost);
}

/**
 * Computes Hot Seat turn handoff delay.
 * When the active speaker is actively speaking, grants a smooth grace buffer so they are not cut off mid-sentence.
 */
export function computeHotSeatRotationDelayMs(params: {
  readonly endsAtMs: number;
  readonly serverOffsetMs: number;
  readonly nowMs: number;
  readonly isSpeaking: boolean;
  readonly isHost: boolean;
  readonly speakingGraceMs?: number;
}): number {
  const {
    endsAtMs,
    serverOffsetMs,
    nowMs,
    isSpeaking,
    isHost,
    speakingGraceMs = HOT_SEAT_SPEAKING_GRACE_MS,
  } = params;
  const targetClientMs = endsAtMs - serverOffsetMs + 1_500;
  const baseRemaining = Math.max(400, targetClientMs - nowMs);
  const voiceAdjusted = isSpeaking ? Math.max(baseRemaining, speakingGraceMs) : baseRemaining;
  return voiceAdjusted + moderatorStaggerMs(isHost);
}

export function computeStoryAdvanceDelayMs(params: {
  readonly endsAtMs: number | null | undefined;
  readonly serverOffsetMs: number;
  readonly nowMs: number;
  readonly fallbackMs: number;
  readonly isHost: boolean;
}): number {
  const { endsAtMs, serverOffsetMs, nowMs, fallbackMs, isHost } = params;
  const base =
    endsAtMs != null
      ? Math.max(1_500, endsAtMs - serverOffsetMs + 1_500 - nowMs)
      : Math.max(1_000, fallbackMs);
  return base + moderatorStaggerMs(isHost);
}

export function computeChoiceRevealDelayMs(params: {
  readonly peopleCount: number;
  readonly totalVotes: number;
  readonly authorId?: string | null;
  readonly isQuiz: boolean;
  readonly endsAtMs: number | null | undefined;
  readonly startedAtMs: number;
  readonly serverOffsetMs: number;
  readonly nowMs: number;
  readonly fallbackMs: number;
  readonly isHost: boolean;
}): number {
  const {
    peopleCount,
    totalVotes,
    authorId,
    isQuiz,
    endsAtMs,
    startedAtMs,
    serverOffsetMs,
    nowMs,
    fallbackMs,
    isHost,
  } = params;
  const expectedVoters = isQuiz ? peopleCount : Math.max(0, peopleCount - (authorId ? 1 : 0));
  const allVoted = peopleCount >= 2 && expectedVoters >= 1 && totalVotes >= expectedVoters;
  const deadlineMs =
    endsAtMs != null ? endsAtMs - serverOffsetMs + 1_000 : startedAtMs - serverOffsetMs + fallbackMs;
  const base = allVoted ? 1_500 : Math.max(1_000, deadlineMs - nowMs);
  return base + (isQuiz ? 0 : moderatorStaggerMs(isHost));
}

export function computeWordStepDelayMs(params: {
  readonly observedAtMs: number;
  readonly nowMs: number;
  readonly baseDelayMs: number;
  readonly isHost: boolean;
}): number {
  const { observedAtMs, nowMs, baseDelayMs, isHost } = params;
  const elapsed = Math.max(0, nowMs - observedAtMs);
  return Math.max(500, baseDelayMs - elapsed) + moderatorStaggerMs(isHost);
}

export function computeQuizChainReviewSeconds(params: {
  readonly startedAtServerMs: number;
  readonly advanceDelayMs: number;
  readonly serverOffsetMs: number;
  readonly nowMs: number;
}): number {
  const deadline = params.startedAtServerMs + params.advanceDelayMs;
  return Math.max(0, Math.ceil((deadline - (params.nowMs + params.serverOffsetMs)) / 1000));
}
