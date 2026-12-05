import type { DiscussionMessage, RoomSystemMessageKind } from '../models/live-room.model';

export type { RoomSystemMessageKind };

export interface WordTile {
  readonly char: string;
  readonly display: string;
  readonly revealed: boolean;
  readonly isPunctuation: boolean;
}

export interface WordTileGroup {
  readonly wordIndex: number;
  readonly tiles: readonly WordTile[];
}

export type WordGuessOutcome = 'exact' | 'close' | 'miss';

export interface WordClueSolverEntry {
  readonly userId: string;
  readonly name: string;
  readonly rank: number;
  readonly points: number;
  readonly elapsedSec: number;
  readonly isYou: boolean;
}

export interface WordLeaderboardEntry {
  readonly userId: string;
  readonly name: string;
  readonly points: number;
  readonly solvedCount: number;
  readonly streak: number;
  readonly fastestSec: number | null;
  readonly isYou: boolean;
}

export interface ParsedWordHint {
  readonly pattern: string;
  readonly letterCount: number | null;
  readonly revealedCount: number;
}

export interface EvaluatedWordGuessesResult {
  readonly solvers: readonly WordClueSolverEntry[];
  readonly totalAttemptCount: number;
  readonly hasCloseGuess: boolean;
  readonly lastCloseAuthor: string | null;
  readonly myFeedback: {
    readonly messageId: string;
    readonly outcome: WordGuessOutcome;
    readonly guessText: string;
  } | null;
}

const HINT_MESSAGE_REGEX = /^\s*Word hint:\s*(.+?)(?:\s*\((\d+)\s*letters?\))?\s*$/i;
const SOLVE_ANNOUNCE_REGEX =
  /^\s*(?:🎯\s+)?(.+?)\s+solved the word!\s*\(#(\d+)\s*·\s*\+(\d+)\s*pts\s*·\s*([\d.]+)s\)\s*$/iu;
const TRUTH_EXPLANATION_REGEX = /^\s*Why #\d+ was odd:/i;
const QUIZ_RESULT_REGEX = /^\s*Quiz result:/i;
const TRUTHS_RESULT_REGEX = /^\s*Two truths result:/i;
const STORY_ROUND_RESULT_REGEX = /^\s*Story round:/i;
const HOT_SEAT_RESULT_REGEX = /^\s*Hot seat:/i;
const GUESS_PREFIX_REGEX = /^\s*Guess:\s*(.+)$/i;

const SYNC_MESSAGE_PATTERNS: readonly RegExp[] = [
  /^\s*Word hint:/i,
  SOLVE_ANNOUNCE_REGEX,
  /^\s*🎯\s+/u,
  /^\s*Story:/i,
  TRUTH_EXPLANATION_REGEX,
  QUIZ_RESULT_REGEX,
  TRUTHS_RESULT_REGEX,
  STORY_ROUND_RESULT_REGEX,
  HOT_SEAT_RESULT_REGEX,
];

export function isRevealableChar(ch: string): boolean {
  return /[\p{L}\p{N}]/u.test(ch);
}

export function getRoomSystemMessageKind(text: string): RoomSystemMessageKind | null {
  if (!text) return null;
  if (/^\s*Word hint:/i.test(text)) return 'hint';
  if (
    SOLVE_ANNOUNCE_REGEX.test(text) ||
    QUIZ_RESULT_REGEX.test(text) ||
    TRUTHS_RESULT_REGEX.test(text) ||
    STORY_ROUND_RESULT_REGEX.test(text) ||
    HOT_SEAT_RESULT_REGEX.test(text)
  ) {
    return 'result';
  }
  if (TRUTH_EXPLANATION_REGEX.test(text)) return 'explanation';
  return null;
}

export function normalizeRoomSystemMessageText(text: string): string {
  const kind = getRoomSystemMessageKind(text);
  if (!kind) return text;
  return text.replace(/^\s*(?:\p{Extended_Pictographic}[\uFE0F\u200D]*\s+)+/u, '').trim();
}

export function isRoomSystemMessageText(text: string): boolean {
  return getRoomSystemMessageKind(text) !== null;
}

export function isWordGameSyncMessage(text: string): boolean {
  return SYNC_MESSAGE_PATTERNS.some((pattern) => pattern.test(text));
}

export function normalizeWordGuess(raw: string): string {
  return raw
    .trim()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^[\p{P}\p{S}\s]+|[\p{P}\p{S}\s]+$/gu, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function formatWordGuessMessage(guess: string): string {
  const cleaned = guess.trim().replace(/\s+/g, ' ').slice(0, 64);
  return cleaned ? `Guess: ${cleaned}` : '';
}

export function extractCandidateGuess(rawText: string): string | null {
  const trimmed = rawText.trim();
  if (!trimmed || isWordGameSyncMessage(trimmed)) return null;
  const prefixed = trimmed.match(GUESS_PREFIX_REGEX);
  const candidate = (prefixed?.[1] ?? trimmed).trim();
  if (!candidate) return null;
  if (!prefixed && candidate.length > 72) return null;
  return candidate;
}

export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  if (Math.abs(m - n) > 4) return Math.abs(m - n);

  const prev = new Array<number>(n + 1);
  const curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    const chA = a.charAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = chA === b.charAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j]! + 1, curr[j - 1]! + 1, prev[j - 1]! + cost);
    }
    for (let j = 0; j <= n; j++) prev[j] = curr[j]!;
  }
  return prev[n]!;
}

export function evaluateWordGuess(rawGuess: string, answerText: string): WordGuessOutcome {
  const cleanGuess = normalizeWordGuess(rawGuess);
  const cleanAnswer = normalizeWordGuess(answerText);
  if (!cleanGuess || !cleanAnswer) return 'miss';
  if (cleanGuess === cleanAnswer) return 'exact';

  const maxCloseDist = cleanAnswer.length >= 7 ? 2 : 1;
  if (cleanAnswer.length >= 4 && levenshteinDistance(cleanGuess, cleanAnswer) <= maxCloseDist) {
    return 'close';
  }

  const answerWords = cleanAnswer.split(' ').filter((w) => w.length >= 4);
  if (answerWords.length > 1 && answerWords.includes(cleanGuess)) {
    return 'close';
  }

  return 'miss';
}

export function countRevealableLetters(answerText: string): number {
  let count = 0;
  for (const ch of answerText.trim()) {
    if (isRevealableChar(ch)) count++;
  }
  return count;
}

export function buildWordHintPattern(
  answerText: string,
  revealedIndices: ReadonlySet<number>,
  revealAll = false,
): string {
  const words = answerText.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';

  let offset = 0;
  const formattedWords = words.map((word) => {
    const chars: string[] = [];
    for (const ch of word) {
      const idx = offset++;
      const show = revealAll || revealedIndices.has(idx) || !isRevealableChar(ch);
      chars.push(show ? ch : '_');
    }
    offset++; // account for single space separator between words
    return chars.join(' ');
  });

  return formattedWords.join('  /  ');
}

export function buildWordTileGroups(options: {
  readonly answerText?: string | null;
  readonly hintPattern?: string | null;
  readonly revealedIndices?: ReadonlySet<number>;
  readonly revealAll?: boolean;
}): readonly WordTileGroup[] {
  const revealAll = Boolean(options.revealAll);
  const answer = options.answerText?.trim();
  const revealed = options.revealedIndices ?? new Set<number>();

  if (answer && (revealAll || revealed.size > 0 || !options.hintPattern)) {
    const words = answer.split(/\s+/).filter(Boolean);
    let offset = 0;
    return words.map((word, wordIndex) => {
      const tiles: WordTile[] = [];
      for (const ch of word) {
        const idx = offset++;
        const punctuation = !isRevealableChar(ch);
        const isShown = revealAll || punctuation || revealed.has(idx);
        tiles.push({
          char: ch,
          display: isShown ? ch : '',
          revealed: isShown,
          isPunctuation: punctuation,
        });
      }
      offset++;
      return { wordIndex, tiles };
    });
  }

  const pattern = options.hintPattern?.trim();
  if (!pattern) return [];

  const wordSegments = pattern.split(/\s*\/\s*/).filter(Boolean);
  return wordSegments.map((segment, wordIndex) => {
    const tokens = segment.trim().split(/\s+/).filter(Boolean);
    const tiles: WordTile[] = tokens.map((token) => {
      const blank = token === '_';
      const punctuation = !blank && !isRevealableChar(token);
      return {
        char: blank ? '' : token,
        display: blank ? '' : token,
        revealed: !blank,
        isPunctuation: punctuation,
      };
    });
    return { wordIndex, tiles };
  });
}

export function pickNextWordHintIndex(
  answerText: string,
  alreadyRevealed: ReadonlySet<number>,
  maxRevealCount?: number,
): number | null {
  const words = answerText.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;

  const revealable: { readonly index: number; readonly isStart: boolean; readonly isVowel: boolean }[] = [];
  let offset = 0;
  for (const word of words) {
    let charPosInWord = 0;
    for (const ch of word) {
      const idx = offset++;
      if (isRevealableChar(ch)) {
        const lower = ch.toLowerCase();
        revealable.push({
          index: idx,
          isStart: charPosInWord === 0,
          isVowel: 'aeiou'.includes(lower),
        });
      }
      charPosInWord++;
    }
    offset++;
  }

  if (revealable.length === 0) return null;
  const cap = maxRevealCount ?? Math.max(1, revealable.length - 1);
  if (alreadyRevealed.size >= cap) return null;

  const unrevealed = revealable.filter((item) => !alreadyRevealed.has(item.index));
  if (unrevealed.length === 0) return null;

  const firstUnrevealedStart = unrevealed.find((item) => item.isStart);
  if (firstUnrevealedStart) return firstUnrevealedStart.index;

  const unrevealedConsonants = unrevealed.filter((item) => !item.isVowel);
  if (unrevealedConsonants.length > 0) {
    const midIdx = Math.floor(unrevealedConsonants.length / 2);
    return unrevealedConsonants[midIdx]!.index;
  }

  return unrevealed[0]!.index;
}

export function formatWordHintMessage(pattern: string, letterCount: number): string {
  return `Word hint: ${pattern.trim()} (${letterCount} letters)`;
}

export function extractLatestWordHint(
  messages: readonly DiscussionMessage[],
  minTimestampMs = 0,
  observedPreRoundIds?: ReadonlySet<string>,
): ParsedWordHint | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (!msg || msg.gifUrl || !msg.text) continue;
    if (!isMessageInRound(msg, minTimestampMs, observedPreRoundIds)) continue;
    const match = msg.text.match(HINT_MESSAGE_REGEX);
    if (!match?.[1]) continue;

    const pattern = match[1].trim();
    const letterCount = match[2] ? Number.parseInt(match[2], 10) : null;
    const revealedCount = pattern
      .split(/\s+/)
      .filter((tok) => tok !== '_' && tok !== '/' && tok.length > 0 && isRevealableChar(tok)).length;

    return {
      pattern,
      letterCount: Number.isFinite(letterCount) ? letterCount : null,
      revealedCount,
    };
  }
  return null;
}

export function scoreForWordSolve(rankIndex: number, hintsUsed: number): number {
  const baseByRank = rankIndex === 0 ? 100 : rankIndex === 1 ? 75 : rankIndex === 2 ? 55 : 40;
  const penalty = Math.min(35, Math.max(0, hintsUsed) * 10);
  return Math.max(20, baseByRank - penalty);
}

export function formatWordSolveAnnouncement(params: {
  readonly authorName: string;
  readonly rank: number;
  readonly points: number;
  readonly elapsedSec: number;
}): string {
  const safeName = params.authorName.trim() || 'Player';
  const secs = Math.max(0.1, Number(params.elapsedSec.toFixed(1)));
  return `${safeName} solved the word! (#${params.rank} · +${params.points} pts · ${secs}s)`;
}

export function extractWordSolveAnnouncements(
  messages: readonly DiscussionMessage[],
  options: {
    readonly minTimestampMs?: number;
    readonly observedPreRoundIds?: ReadonlySet<string>;
    readonly resolveParticipant?: (name: string) => { readonly userId: string; readonly isYou: boolean } | null;
  } = {},
): readonly WordClueSolverEntry[] {
  const minTimestampMs = options.minTimestampMs ?? 0;
  const solvers: WordClueSolverEntry[] = [];
  const seenNames = new Set<string>();

  for (const msg of messages) {
    if (!msg || msg.gifUrl || !msg.text) continue;
    if (!isMessageInRound(msg, minTimestampMs, options.observedPreRoundIds)) continue;
    const match = msg.text.match(SOLVE_ANNOUNCE_REGEX);
    if (!match) continue;

    const name = match[1]?.trim() ?? '';
    const rank = Number.parseInt(match[2] ?? '', 10);
    const points = Number.parseInt(match[3] ?? '', 10);
    const elapsedSec = Number.parseFloat(match[4] ?? '');
    if (!name || !Number.isFinite(rank) || !Number.isFinite(points) || !Number.isFinite(elapsedSec)) {
      continue;
    }

    const nameKey = name.toLowerCase();
    if (seenNames.has(nameKey)) continue;
    seenNames.add(nameKey);

    const matched = options.resolveParticipant?.(name);
    solvers.push({
      userId: matched?.userId ?? `name:${nameKey}`,
      name,
      rank,
      points,
      elapsedSec,
      isYou: matched?.isYou ?? false,
    });
  }

  return solvers.sort((a, b) => a.rank - b.rank);
}

export function evaluateRoomWordGuesses(params: {
  readonly messages: readonly DiscussionMessage[];
  readonly answerText: string;
  readonly startedAtMs: number;
  readonly observedPreRoundIds?: ReadonlySet<string>;
  readonly currentUserId?: string;
  readonly hintsUsed: number;
  readonly authorIdToExclude?: string | null;
}): EvaluatedWordGuessesResult {
  const {
    messages,
    answerText,
    startedAtMs,
    observedPreRoundIds,
    currentUserId = '',
    hintsUsed,
    authorIdToExclude = null,
  } = params;

  const solvers: WordClueSolverEntry[] = [];
  const solverKeys = new Set<string>();
  let totalAttemptCount = 0;
  let hasCloseGuess = false;
  let lastCloseAuthor: string | null = null;
  let myFeedback: EvaluatedWordGuessesResult['myFeedback'] = null;

  for (const msg of messages) {
    if (!msg || msg.gifUrl || !msg.text) continue;
    if (!isMessageInRound(msg, startedAtMs, observedPreRoundIds)) continue;

    const candidate = extractCandidateGuess(msg.text);
    if (!candidate) continue;

    const isYou = Boolean(msg.isYou || (currentUserId && msg.authorId === currentUserId));
    if (authorIdToExclude && msg.authorId === authorIdToExclude && !isYou) {
      continue;
    }

    totalAttemptCount++;
    const outcome = evaluateWordGuess(candidate, answerText);
    const authorKey = (msg.authorId || msg.author).toLowerCase();

    if (isYou) {
      myFeedback = { messageId: msg.id, outcome, guessText: candidate };
    }

    if (outcome === 'close') {
      hasCloseGuess = true;
      lastCloseAuthor = isYou ? 'You' : msg.author;
      continue;
    }

    if (outcome === 'exact' && !solverKeys.has(authorKey)) {
      solverKeys.add(authorKey);
      const rankIndex = solvers.length;
      const msgTime = msg.createdAtMs ?? startedAtMs + 3_000;
      const elapsedSec = Math.max(0.5, Number(((msgTime - startedAtMs) / 1000).toFixed(1)));
      solvers.push({
        userId: msg.authorId || `name:${msg.author.toLowerCase()}`,
        name: msg.author,
        rank: rankIndex + 1,
        points: scoreForWordSolve(rankIndex, hintsUsed),
        elapsedSec,
        isYou,
      });
    }
  }

  return {
    solvers,
    totalAttemptCount,
    hasCloseGuess,
    lastCloseAuthor,
    myFeedback,
  };
}

export function applyRoundSolversToLeaderboard(
  previous: ReadonlyMap<string, WordLeaderboardEntry>,
  roundSolvers: readonly WordClueSolverEntry[],
): Map<string, WordLeaderboardEntry> {
  const next = new Map<string, WordLeaderboardEntry>();
  const roundSolverMap = new Map<string, WordClueSolverEntry>();
  for (const solver of roundSolvers) {
    roundSolverMap.set(solver.userId, solver);
  }

  for (const [id, entry] of previous.entries()) {
    const solvedThisRound = roundSolverMap.get(id);
    if (solvedThisRound) {
      next.set(id, {
        userId: id,
        name: solvedThisRound.name,
        points: entry.points + solvedThisRound.points,
        solvedCount: entry.solvedCount + 1,
        streak: entry.streak + 1,
        fastestSec:
          entry.fastestSec === null
            ? solvedThisRound.elapsedSec
            : Math.min(entry.fastestSec, solvedThisRound.elapsedSec),
        isYou: entry.isYou || solvedThisRound.isYou,
      });
    } else {
      next.set(id, { ...entry, streak: 0 });
    }
  }

  for (const solver of roundSolvers) {
    if (next.has(solver.userId)) continue;
    next.set(solver.userId, {
      userId: solver.userId,
      name: solver.name,
      points: solver.points,
      solvedCount: 1,
      streak: 1,
      fastestSec: solver.elapsedSec,
      isYou: solver.isYou,
    });
  }

  return next;
}

export function sortWordLeaderboard(
  entries: Iterable<WordLeaderboardEntry>,
): readonly WordLeaderboardEntry[] {
  return [...entries].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.streak !== a.streak) return b.streak - a.streak;
    if (b.solvedCount !== a.solvedCount) return b.solvedCount - a.solvedCount;
    return (a.fastestSec ?? 999) - (b.fastestSec ?? 999);
  });
}

function isMessageInRound(
  msg: DiscussionMessage,
  minTimestampMs: number,
  observedPreRoundIds?: ReadonlySet<string>,
): boolean {
  if (observedPreRoundIds?.has(msg.id)) {
    return false;
  }
  if (msg.createdAtMs !== undefined && minTimestampMs > 0) {
    // Allow 1.5s clock skew tolerance between local activity timestamp and server message timestamp
    return msg.createdAtMs >= minTimestampMs - 1_500;
  }
  return true;
}
