export interface CorrectionDiffPart {
  readonly text: string;
  readonly changed: boolean;
}

export interface CorrectionDiffResult {
  readonly originalParts: readonly CorrectionDiffPart[];
  readonly correctedParts: readonly CorrectionDiffPart[];
}

function mergeAdjacentParts(tokens: readonly CorrectionDiffPart[]): readonly CorrectionDiffPart[] {
  const merged: CorrectionDiffPart[] = [];
  for (const token of tokens) {
    const prev = merged.at(-1);
    if (prev && prev.changed === token.changed) {
      merged[merged.length - 1] = { text: `${prev.text}${token.text}`, changed: prev.changed };
    } else {
      merged.push(token);
    }
  }
  return merged;
}

const wordSegmenter = new Intl.Segmenter(undefined, { granularity: 'word' });
const graphemeSegmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

export function computeCorrectionDiff(
  original: string,
  corrected: string,
  granularity: 'word' | 'grapheme' = 'word',
): CorrectionDiffResult {
  const correctionSegmenter = granularity === 'grapheme' ? graphemeSegmenter : wordSegmenter;
  const originalSegments = [...correctionSegmenter.segment(original)].map(({ segment }) => segment);
  const correctedSegments = [...correctionSegmenter.segment(corrected)].map(
    ({ segment }) => segment,
  );
  const m = originalSegments.length;
  const n = correctedSegments.length;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    const row = dp[i];
    if (!row) continue;
    for (let j = n - 1; j >= 0; j--) {
      row[j] =
        originalSegments[i] === correctedSegments[j]
          ? (dp[i + 1]?.[j + 1] ?? 0) + 1
          : Math.max(dp[i + 1]?.[j] ?? 0, row[j + 1] ?? 0);
    }
  }

  const origTokens: CorrectionDiffPart[] = [];
  const corrTokens: CorrectionDiffPart[] = [];
  let i = 0;
  let j = 0;

  while (i < m && j < n) {
    const originalSegment = originalSegments[i];
    const correctedSegment = correctedSegments[j];
    if (originalSegment === undefined || correctedSegment === undefined) break;
    if (originalSegment === correctedSegment) {
      origTokens.push({ text: originalSegment, changed: false });
      corrTokens.push({ text: correctedSegment, changed: false });
      i++;
      j++;
    } else if ((dp[i + 1]?.[j] ?? 0) >= (dp[i]?.[j + 1] ?? 0)) {
      origTokens.push({ text: originalSegment, changed: true });
      i++;
    } else {
      corrTokens.push({ text: correctedSegment, changed: true });
      j++;
    }
  }
  while (i < m) {
    const segment = originalSegments[i++];
    if (segment !== undefined) origTokens.push({ text: segment, changed: true });
  }
  while (j < n) {
    const segment = correctedSegments[j++];
    if (segment !== undefined) corrTokens.push({ text: segment, changed: true });
  }

  return {
    originalParts: mergeAdjacentParts(origTokens),
    correctedParts: mergeAdjacentParts(corrTokens),
  };
}
