import type { CorrectionDiffPart } from '../models/live-room.model';

export type { CorrectionDiffPart };

export interface CorrectionDiffResult {
  readonly originalParts: readonly CorrectionDiffPart[];
  readonly correctedParts: readonly CorrectionDiffPart[];
}

function mergeAdjacentParts(tokens: readonly CorrectionDiffPart[]): readonly CorrectionDiffPart[] {
  const merged: CorrectionDiffPart[] = [];
  for (const token of tokens) {
    const prev = merged.at(-1);
    if (prev && prev.changed === token.changed) {
      merged[merged.length - 1] = { text: `${prev.text} ${token.text}`, changed: prev.changed };
    } else {
      merged.push(token);
    }
  }
  return merged;
}

/**
 * Computes a word-level LCS diff between the original message and its corrected form,
 * grouping contiguous changed words into single highlight spans.
 */
export function computeCorrectionDiff(original: string, corrected: string): CorrectionDiffResult {
  const origWords = original.trim().split(/\s+/).filter(Boolean);
  const corrWords = corrected.trim().split(/\s+/).filter(Boolean);
  const m = origWords.length;
  const n = corrWords.length;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    const row = dp[i];
    if (!row) continue;
    for (let j = n - 1; j >= 0; j--) {
      row[j] =
        origWords[i] === corrWords[j]
          ? (dp[i + 1]?.[j + 1] ?? 0) + 1
          : Math.max(dp[i + 1]?.[j] ?? 0, row[j + 1] ?? 0);
    }
  }

  const origTokens: CorrectionDiffPart[] = [];
  const corrTokens: CorrectionDiffPart[] = [];
  let i = 0;
  let j = 0;

  while (i < m && j < n) {
    const origWord = origWords[i];
    const corrWord = corrWords[j];
    if (origWord === undefined || corrWord === undefined) break;
    if (origWord === corrWord) {
      origTokens.push({ text: origWord, changed: false });
      corrTokens.push({ text: corrWord, changed: false });
      i++;
      j++;
    } else if ((dp[i + 1]?.[j] ?? 0) >= (dp[i]?.[j + 1] ?? 0)) {
      origTokens.push({ text: origWord, changed: true });
      i++;
    } else {
      corrTokens.push({ text: corrWord, changed: true });
      j++;
    }
  }
  while (i < m) {
    const word = origWords[i++];
    if (word !== undefined) origTokens.push({ text: word, changed: true });
  }
  while (j < n) {
    const word = corrWords[j++];
    if (word !== undefined) corrTokens.push({ text: word, changed: true });
  }

  return {
    originalParts: mergeAdjacentParts(origTokens),
    correctedParts: mergeAdjacentParts(corrTokens),
  };
}
