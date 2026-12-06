import type { RoomSystemMessageKind } from '../models/live-room.model';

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

const SOLVE_ANNOUNCE_REGEX =
  /^\s*(?:🎯\s+)?(.+?)\s+solved the word!\s*\(#(\d+)\s*·\s*\+(\d+)\s*pts\s*·\s*([\d.]+)s\)\s*$/iu;
const TRUTH_EXPLANATION_REGEX = /^\s*Why #\d+ was odd:/i;
const QUIZ_RESULT_REGEX = /^\s*Quiz result:/i;
const TRUTHS_RESULT_REGEX = /^\s*Two truths result:/i;
const STORY_ROUND_RESULT_REGEX = /^\s*Story round:/i;
const HOT_SEAT_RESULT_REGEX = /^\s*Hot seat:/i;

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

export function formatWordGuessMessage(guess: string): string {
  const cleaned = guess.trim().replace(/\s+/g, ' ').slice(0, 64);
  return cleaned ? `Guess: ${cleaned}` : '';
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
